// Amounts are stored as integer poisha and exposed as BDT. Office dates use Asia/Dhaka.
const encoder = new TextEncoder();
const profile = 'id,name,email,role,department,title,quota,active';
const cookie = '__Host-workforce';
const dayMs = 86400000;
const uid = () => crypto.randomUUID();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
export async function credential(password, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256);
  return {salt,hash:hex(bits)};
}
function matches(a,b) {
  if(a.length !== b.length) return false;
  let diff=0;
  for(let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i);
  return diff === 0;
}
class Input extends Error {
  constructor(message,status=400){super(message);this.status=status;}
}
function requireThat(condition,message,status){if(!condition) throw new Input(message,status);}
function field(value,label,max=140){
  requireThat(typeof value==='string' && value.trim().length>0 && value.trim().length<=max, 'Enter a valid '+label+'.');
  return value.trim();
}
function password(value){
  requireThat(typeof value==='string' && value.length>=12 && value.length<=128, 'Use a password of 12–128 characters.');
  return value;
}
function email(value){
  const v=field(value,'email address',254).toLowerCase();
  requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),'Enter a valid email address.');
  return v;
}
function choice(v,options){requireThat(options.includes(v),'Invalid selection.');return v;}
function date(v){
  requireThat(typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v,'Enter a valid date.');
  return v;
}
function clockTime(v){requireThat(typeof v==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v),'Enter a valid time.');return v;}
function number(v,label){
  requireThat((typeof v==='number' || (typeof v==='string' && v.trim()!=='')) && Number.isFinite(Number(v)), 'Enter a valid '+label+'.');
  return Number(v);
}
function money(v){
  const n=number(v,'amount'), p=Math.round(n*100);
  requireThat(n>=0 && n<=1e10 && n===Number(n.toFixed(2)),'Enter a nonnegative amount with up to two decimal places.');
  return p;
}
const officeDay = () => new Date(Date.now()+6*3600000).toISOString().slice(0,10);
export async function readJson(request) {
  const limit=24000;
  requireThat(Number(request.headers.get('content-length') || 0)<=limit,'Request too large.',413);
  const reader=request.body?.getReader();
  requireThat(reader,'JSON body required.');
  const decoder=new TextDecoder();
  let size=0,raw='';
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();throw new Input('Request too large.',413);}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
  }finally{reader.releaseLock();}
  let value;
  try{value=JSON.parse(raw);}catch{throw new Input('Invalid JSON.');}
  requireThat(value && typeof value==='object' && !Array.isArray(value),'Expected an object.');
  return value;
}
const reply=(v,status=200,headers={})=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...headers}});
const useCookie=(token,seconds)=>({'set-cookie':cookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds});
async function dashboard(db,me){
  const own=me.role!=='ceo';
  const team='(managerId=? OR EXISTS(SELECT 1 FROM json_each(projects.members) WHERE value=?))';
  const relevant='SELECT id FROM projects WHERE '+team;
  const st=(sql,args=[])=>db.prepare(sql).bind(...args);
  const scoped=(table,order)=>st('SELECT * FROM '+table+(own?' WHERE employeeId=?':'')+' ORDER BY '+order,own?[me.id]:[]);
  const employees=own?st('SELECT id,name,role,department,title,active FROM employees WHERE id=? OR id IN(SELECT managerId FROM projects WHERE '+team+') OR id IN(SELECT m.value FROM projects,json_each(projects.members) m WHERE '+team+')',[me.id,me.id,me.id,me.id,me.id]):st('SELECT '+profile+' FROM employees ORDER BY name');
  const rows=await db.batch([employees,scoped('attendance','date DESC'),scoped('leaves','start DESC'),scoped('shifts','date,start'),
    st('SELECT * FROM projects'+(own?' WHERE '+team:''),own?[me.id,me.id]:[]),
    st('SELECT * FROM tasks'+(own?' WHERE projectId IN('+relevant+')':'')+' ORDER BY due',own?[me.id,me.id]:[]),scoped('payroll','month DESC')]);
  const [people,attendance,leaves,shifts,projects,tasks,payroll]=rows.map(r=>r.results);
  return {me,today:officeDay(),employees:people.map(p=>p.id===me.id?me:{...p,active:Boolean(p.active)}),attendance,leaves,shifts,projects:projects.map(p=>({...p,members:JSON.parse(p.members)})),tasks,payroll:payroll.map(p=>({...p,base:p.base/100,allowance:p.allowance/100,deduction:p.deduction/100,net:p.net/100}))};
}
async function handle(req,env){
  const url=new URL(req.url), route=url.pathname;
  const db=env.DB;
  const st=(sql,...args)=>db.prepare(sql).bind(...args);
  const first=(sql,...args)=>st(sql,...args).first();
  const run=(sql,...args)=>st(sql,...args).run();
  const changed=async(sql,args,msg)=>{const r=await run(sql,...args);requireThat(r.meta.changes>0,msg,409);};
  let body={};
  if(req.method==='POST'){
    const origin=req.headers.get('origin');
    requireThat(!origin || origin===url.origin,'Origin mismatch.',403);
    requireThat(req.headers.get('content-type')?.split(';')[0].trim()==='application/json','JSON body required.',415);
    body=await readJson(req);
  }else requireThat(req.method==='GET' && route==='/api/state','Unsupported request.',405);
  const now=Date.now();
  if(route==='/api/login'){
    const addr=email(body.email);field(body.password,'password',128);
    const ip=req.headers.get('CF-Connecting-IP') || 'local';
    const keys=await Promise.all(['ip:'+ip,'email:'+addr].map(sha));
    const buckets=await db.batch([st('DELETE FROM attempts WHERE expires<=?',now),...keys.map(k=>st('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count',k,now+15*60000))]);
    requireThat(buckets[1].results[0].count<=120 && buckets[2].results[0].count<=12,'Too many login attempts. Try again in 15 minutes.',429);
    const user=await first('SELECT id,salt,hash FROM employees WHERE email=? AND active=1',addr);
    // Equalize password hashing work for unknown accounts.
    const computed=await credential(body.password,user?.salt ?? '00000000000000000000000000000000');
    requireThat(user && matches(computed.hash,user.hash),'Email or password is incorrect.',401);
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const issued=await db.batch([st('DELETE FROM sessions WHERE expires<=?',now),st('INSERT INTO sessions(token,employeeId,expires) SELECT ?,id,? FROM employees WHERE id=? AND active=1 AND hash=?',await sha(token),now+12*3600000,user.id,user.hash),st('DELETE FROM attempts WHERE key=?',keys[1])]);
    requireThat(issued[1].meta.changes===1,'Account changed. Sign in again.',401);
    return reply({ok:true},200,useCookie(token,43200));
  }
  const token=(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
  requireThat(token && /^[a-f0-9]{64}$/.test(token),'Sign in to continue.',401);
  const digest=await sha(token);
  const me=await first('SELECT '+profile+' FROM employees WHERE active=1 AND id=(SELECT employeeId FROM sessions WHERE token=? AND expires>?)',digest,now);
  requireThat(me,'Your session has expired. Sign in again.',401);
  me.active=Boolean(me.active);
  if(req.method==='GET') return reply(await dashboard(db,me));
  if(route==='/api/logout'){await run('DELETE FROM sessions WHERE token=?',digest);return reply({ok:true},200,useCookie('',0));}
  const ceo=()=>requireThat(me.role==='ceo','CEO access required.',403);
  const employee=async (id,includeInactive=false)=>{
    id=field(id,'employee');
    requireThat(await first('SELECT id FROM employees WHERE id=? AND (active=1 OR ?=1)',id,Number(includeInactive)),'Employee unavailable.',404);
    return id;
  };
  const b=body, today=officeDay(), stamp=new Date(now).toISOString();
  switch(route){
    case '/api/password':{
      const old=await first('SELECT salt,hash FROM employees WHERE id=?',me.id);
      requireThat(typeof b.currentPassword==='string' && b.currentPassword.length<=128 && matches((await credential(b.currentPassword,old.salt)).hash,old.hash),'Incorrect current password.',403);
      const c=await credential(password(b.newPassword));
      const updated=await db.batch([st('UPDATE employees SET salt=?,hash=? WHERE id=? AND hash=? AND active=1',c.salt,c.hash,me.id,old.hash),st('DELETE FROM sessions WHERE employeeId=? AND EXISTS(SELECT 1 FROM employees WHERE id=? AND hash=?)',me.id,me.id,c.hash)]);
      requireThat(updated[0].meta.changes===1,'Account changed. Sign in again.',409);
      return reply({ok:true},200,useCookie('',0));
    }
    case '/api/employee':{
      ceo();
      const name=field(b.name,'name'),addr=email(b.email),dept=field(b.department,'department'),title=field(b.title,'job title');
      const quota=number(b.quota,'annual leave allowance');
      requireThat(Number.isInteger(quota) && quota>=0 && quota<=366,'Annual allowance must be 0–366 days.');
      const c=await credential(password(b.password));
      await changed("INSERT INTO employees(id,name,email,role,department,title,quota,salt,hash) VALUES(?,?,?,'employee',?,?,?,?,?) ON CONFLICT(email) DO NOTHING",[uid(),name,addr,dept,title,quota,c.salt,c.hash],'This email already has an account.');
      break;
    }
    case '/api/employee-access':
    case '/api/employee-password':{
      ceo();const id=field(b.id,'employee');
      let change;
      if(route==='/api/employee-access'){
        requireThat(typeof b.active==='boolean','Choose an account status.');
        change=st("UPDATE employees SET active=? WHERE id=? AND role='employee'",Number(b.active),id);
      }else{
        const c=await credential(password(b.password));
        change=st("UPDATE employees SET salt=?,hash=? WHERE id=? AND role='employee'",c.salt,c.hash,id);
      }
      const updated=await db.batch([change,st("DELETE FROM sessions WHERE employeeId=? AND EXISTS(SELECT 1 FROM employees WHERE id=? AND role='employee')",id,id)]);
      requireThat(updated[0].meta.changes===1,'Employee account unavailable.',404);
      break;
    }
    case '/api/clock':{
      const direction=choice(b.direction,['in','out']);
      if(direction==='in') await changed('INSERT INTO attendance(id,employeeId,date,clockIn) VALUES (?,?,?,?) ON CONFLICT DO NOTHING',[uid(),me.id,today,stamp],'Already clocked in or a previous shift is still open.');
      else await changed('UPDATE attendance SET clockOut=? WHERE employeeId=? AND clockOut IS NULL',[stamp,me.id],'No open attendance record.');
      break;
    }
    case '/api/leave':{
      const start=date(b.start),end=date(b.end),type=field(b.type,'leave type',50),reason=field(b.reason,'reason',1500);
      requireThat(start>=today && end>=start && start.slice(0,4)===end.slice(0,4),'Select a current or future range within one calendar year.');
      const days=(Date.parse(end)-Date.parse(start))/dayMs+1;
      await changed(`INSERT INTO leaves(id,employeeId,type,start,end,days,reason) SELECT ?,?,?,?,?,?,? WHERE
       NOT EXISTS(SELECT 1 FROM leaves WHERE employeeId=? AND status!='rejected' AND start<=? AND end>=?)
       AND ?+(SELECT COALESCE(sum(days),0) FROM leaves WHERE employeeId=? AND substr(start,1,4)=? AND status!='rejected') <= ?`,
       [uid(),me.id,type,start,end,days,reason,me.id,end,start,days,me.id,start.slice(0,4),me.quota],'Leave overlaps an existing request or exceeds the available allowance.');
      break;
    }
    case '/api/review':{
      ceo();const status=choice(b.status,['approved','rejected']);
      await changed("UPDATE leaves SET status=? WHERE id=? AND status='pending'",[status,field(b.id,'request')],'Request is no longer pending.');
      break;
    }
    case '/api/shift':{
      ceo();const id=await employee(b.employeeId),d=date(b.date),start=clockTime(b.start),end=clockTime(b.end),location=field(b.location,'location');
      requireThat(end>start,'Shift end must follow its start on the same day.');
      await changed(`INSERT INTO shifts(id,employeeId,date,start,end,location) SELECT ?,?,?,?,?,? WHERE NOT EXISTS
       (SELECT 1 FROM leaves WHERE employeeId=? AND status='approved' AND start<=? AND end>=?)
       ON CONFLICT(employeeId,date) DO UPDATE SET start=excluded.start,end=excluded.end,location=excluded.location`,[uid(),id,d,start,end,location,id,d,d],'Employee has approved leave on this date.');
      break;
    }
    case '/api/project':{
      ceo();const manager=await employee(b.managerId);
      requireThat(Array.isArray(b.members) && b.members.length<=200,'Select up to 200 team members.');
      const members=Array.from(new Set([manager,...b.members.map(v=>field(v,'team member'))]));
      const count=await first('SELECT COUNT(*) AS n FROM employees WHERE active=1 AND id IN (SELECT value FROM json_each(?))',JSON.stringify(members));
      requireThat(count.n===members.length,'Unknown team member.');
      await run('INSERT INTO projects(id,name,type,managerId,members) VALUES(?,?,?,?,?)',uid(),field(b.name,'project name'),field(b.type,'project type'),manager,JSON.stringify(members));
      break;
    }
    case '/api/project-status':{
      ceo();await changed('UPDATE projects SET status=? WHERE id=?',[choice(b.status,['active','completed']),field(b.id,'project')],'Project not found.');break;
    }
    case '/api/task':{
      const project=await first('SELECT * FROM projects WHERE id=?',field(b.projectId,'project'));
      requireThat(project && (me.role==='ceo' || project.managerId===me.id),'Project manager or CEO access required.',403);
      const assignee=await employee(b.employeeId);
      requireThat(JSON.parse(project.members).includes(assignee),'Select a project team member.');
      await changed("INSERT INTO tasks(id,projectId,employeeId,title,due) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM projects WHERE id=? AND status='active')",[uid(),project.id,assignee,field(b.title,'task title'),date(b.due),project.id],'Project has been completed.');break;
    }
    case '/api/task-status':{
      await changed(`UPDATE tasks SET status=? WHERE id=? AND (employeeId=? OR ?='ceo' OR projectId IN(SELECT id FROM projects WHERE managerId=?))`,
        [choice(b.status,['todo','doing','done']),field(b.id,'task'),me.id,me.role,me.id],'Task unavailable.');break;
    }
    case '/api/pay':{
      ceo();const id=await employee(b.employeeId,true),month=field(b.month,'salary month',7);
      date(month+'-01');const base=money(b.base),allowance=money(b.allowance),deduction=money(b.deduction),net=base+allowance-deduction;
      requireThat(net>=0,'Deduction exceeds gross pay.');
      await changed('INSERT INTO payroll(id,employeeId,month,base,allowance,deduction,net,payDate) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(employeeId,month) DO NOTHING',[uid(),id,month,base,allowance,deduction,net,date(b.payDate)],'A salary sheet already exists for this employee and month.');break;
    }
    case '/api/pay-status':{
      ceo();choice(b.status,['paid']);await changed("UPDATE payroll SET status='paid',paidAt=? WHERE id=? AND status='scheduled'",[stamp,field(b.id,'salary sheet')],'Salary sheet unavailable or already paid.');break;
    }
    default:throw new Input('Unknown action.',404);
  }
  return reply({ok:true});
}
export default {async fetch(req,env){
  try{return await handle(req,env);}catch(e){
    if(e instanceof Input)return reply({error:e.message},e.status);
    console.error('Workforce API error',e.name,e.message);
    return reply({error:'Service unavailable. Check the database configuration.'},500);
  }
}};
export async function provisionOwner(db,{email:address,name,password:secret}) {
  const addr=email(address), display=field(name,'name'), c=await credential(password(secret));
  const result=await db.prepare(`INSERT INTO employees(id,name,email,role,department,title,quota,salt,hash)
    VALUES(?,?,?,'ceo','Executive','Chief Executive Officer',0,?,?) ON CONFLICT DO NOTHING`)
    .bind(uid(),display,addr,c.salt,c.hash).run();
  requireThat(result.meta.changes===1,'Owner account already exists or email is in use.',409);
  return {ok:true};
}
