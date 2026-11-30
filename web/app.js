'use strict';
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
 overview:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 people:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.87"/><circle cx="10" cy="7" r="4"/><path d="M16 3.5a4 4 0 0 1 0 7.5"/>',
 attendance:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 leave:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2.4 2.4 4.6-4.8"/>',
 schedules:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m3 0h3"/>',
 projects:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12c5 4 13 4 18 0m-9 1v3"/>',
 payroll:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
 down:'<path d="m7 10 5 5 5-5"/>',next:'<path d="m9 6 6 6-6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',login:'<path d="M13 4h6v16h-6m-9-8h10m-4-4 4 4-4 4"/>',download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',home:'<path d="m3 11 9-8 9 8m-16 0v9h14v-9"/>',check:'<path d="m4 13 5 5L20 7"/>'
};
const icon = name => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name] || '')+'</svg>';
let data, page = 'overview', filter = '', selectedProject = '', busy = false, flash;
const sections = {overview:'Overview',people:'People',attendance:'Attendance',leave:'Leave',schedules:'Schedules',projects:'Projects',payroll:'Payroll'};
const isCEO = () => data.me.role === 'ceo';
const asMe = r => String(r.employeeId) === String(data.me.id);
const byId = id => data.employees.find(e=>String(e.id)===String(id)) || (String(id)===String(data.me.id)?data.me:{name:'Unassigned'});
const initial = s => String(s || '?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const avatar = e => '<span class="avatar av'+(Array.from(String(e.id||e.name)).reduce((n,c)=>n+c.charCodeAt(0),0)%5)+'">'+esc(initial(e.name))+'</span>';
const person = id => {const e=byId(id);return '<div class="person">'+avatar(e)+'<strong>'+esc(e.name)+'</strong></div>';};
const fmt = (value, opts={month:'short',day:'numeric'}) => value ? new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'UTC'}).format(new Date(String(value).slice(0,10)+'T12:00:00Z')):'—';
const dayAt = offset => {const d=new Date(data.today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
const clockTime = s => !s?'—':/^\d\d:\d\d/.test(s)?String(s).slice(0,5):new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'}).format(new Date(s));
const money = n => '৳'+Number(n||0).toLocaleString('en-BD',{maximumFractionDigits:2});
const badge = s => '<span class="badge '+(/pending|scheduled|doing|upcoming/i.test(s)?'pending':/rejected/i.test(s)?'rejected':/todo|away|off|no shift/i.test(s)?'neutral':'')+'">'+esc(({todo:'To do',doing:'In progress',done:'Done'})[s]||String(s).replace(/^./,c=>c.toUpperCase()))+'</span>';
const empty = msg => '<div class="empty">'+esc(msg)+'</div>';
const action = (text,key,id='',style='btn2',ico='') => '<button type="button" class="'+style+'" data-action="'+esc(key)+'" data-id="'+esc(id)+'">'+(ico?icon(ico):'')+esc(text)+'</button>';
const href = (name,text) => '<a class="actionlink" href="#'+name+'">'+esc(text)+' '+icon('next')+'</a>';
const table=(headers,rows,none)=>rows.length?'<div class="scroller"><table class="records"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty(none);
const panel=(title,body,end='',sub='')=>'<section class="panel"><div class="ptitle"><div><h2>'+esc(title)+'</h2>'+(sub?'<p class="meta">'+esc(sub)+'</p>':'')+'</div>'+end+'</div>'+body+'</section>';
const card=(title,num,meta,ic,color)=>'<div class="kpi"><div class="kpihead"><span class="iconbox '+color+'">'+icon(ic)+'</span>'+esc(title)+'</div><div class="kpinum">'+num+'</div><div class="meta">'+esc(meta)+'</div></div>';
const formatRange = r=>fmt(r.start)+(r.end===r.start?'':' – '+fmt(r.end));
const sorted = (records, key, descending=false)=>[...records].sort((a,b)=>String(a[key]).localeCompare(String(b[key]))*(descending?-1:1));
function nowAttendance(){return data.attendance.filter(a=>a.date===data.today);}
function openClock(){return data.attendance.find(a=>asMe(a)&&!a.clockOut);}
function punchAction(){const clock=openClock();if(!clock&&nowAttendance().some(asMe))return badge('Shift completed');return action(clock?'Clock out':'Clock in','clock',clock?'out':'in','btn','attendance');}
function balance(){const mine=data.leaves.filter(r=>asMe(r)&&r.start.slice(0,4)===data.today.slice(0,4));return Number(data.me.quota||0)-mine.filter(r=>r.status!=='rejected').reduce((n,r)=>n+r.days,0);}
async function request(path, body){
 const opt=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
 const r=await fetch('/api/'+path,{...opt,credentials:'same-origin',cache:'no-store'});
 const result=await r.json().catch(()=>({error:'The server returned an invalid response.'}));
 if(!r.ok){const err=new Error(result.error || 'Request failed.');err.status=r.status;throw err;}return result;
}
async function refresh(){data=await request('state');render();}
function toast(msg){clearTimeout(flash);$('#toast').textContent=msg;flash=setTimeout(()=>$('#toast').textContent='',3200);}
function nav(){const options=isCEO()?Object.keys(sections):Object.keys(sections).filter(k=>k!=='people');
 page=location.hash.slice(1).split('/')[0]||'overview';if(!options.includes(page))page='overview';
 $('#nav').innerHTML=options.map(k=>'<a href="#'+k+'" '+(k===page?'aria-current="page"':'')+'>'+icon(k)+sections[k]+'</a>').join('');
 $('#session').textContent='Sign out';
 $('#identity').innerHTML='<span class="avatar">'+esc(initial(data.me.name))+'</span><span class="idtext"><strong>'+esc(data.me.name)+'</strong><small>'+(isCEO()?'CEO portal':'Employee portal')+'</small></span>'+icon('down');
 $('#identity').setAttribute('aria-label','Account and workspace options');
}
function heading(title, description, actions=''){
 return '<div class="crumb">'+icon('home')+'<span>'+(isCEO()?'CEO portal':'Employee portal')+'</span>'+icon('next')+'<b>'+sections[page]+'</b>'+'</div><div class="head"><div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div><div class="heroactions">'+actions+'</div></div>';
}
function chart(){
 const points=Array.from({length:7},(_,i)=>{const date=dayAt(i-6);return {date,checked:new Set(data.attendance.filter(r=>r.date===date).map(r=>r.employeeId)).size,scheduled:new Set(data.shifts.filter(r=>r.date===date).map(r=>r.employeeId)).size};});
 const max=Math.max(4,Math.ceil(Math.max(...points.map(r=>Math.max(r.checked,r.scheduled)))/4)*4);
 const axis=[max,max*.75,max*.5,max*.25,0].map(n=>'<span>'+n+'</span>').join('');
 return '<div class="chart" role="img" aria-label="'+esc(points.map(p=>fmt(p.date)+', '+p.checked+' checked in, '+p.scheduled+' scheduled').join('. '))+'"><div class="axis">'+axis+'</div><div class="plot"><div class="gridlines"><i></i><i></i><i></i><i></i><i></i></div>'+points.map(p=>'<div class="barcol" title="'+esc(fmt(p.date)+': '+p.checked+' checked in, '+p.scheduled+' scheduled')+'"><div class="bars"><div class="bar" style="height:'+100*p.checked/max+'%"></div><div class="bar alt" style="height:'+100*p.scheduled/max+'%"></div></div><span class="axisdate">'+fmt(p.date,{weekday:'short'})+'</span></div>').join('')+'</div></div>';
}
function feed(records){
 return records.slice(0,3).map(r=>{const e=byId(r.employeeId);return '<div class="feedrow">'+avatar(e)+'<div><strong>'+esc(e.name)+'</strong><span class="meta">'+esc(r.type)+' · '+esc(formatRange(r))+'</span></div>'+action('Review','review',r.id,'actionlink')+'</div>';}).join('') || empty('No leave requests need review.');
}
function away(s){return data.leaves.some(l=>String(l.employeeId)===String(s.employeeId)&&l.status==='approved'&&l.start<=s.date&&l.end>=s.date);}
function teamToday(){
 const list=data.shifts.filter(s=>s.date===data.today);
 return table(['Employee','Shift','Location','Status'],list.slice(0,4).map(s=>[person(s.employeeId),esc(s.start+' – '+s.end),esc(s.location),badge(away(s)?'On approved leave':nowAttendance().some(a=>String(a.employeeId)===String(s.employeeId))?'Checked in':'Scheduled')]),'No shifts scheduled for today.');
}
function projectList(rows){return rows.slice(0,3).map(p=>'<div class="projectrow"><strong>'+esc(p.name)+'</strong><span class="meta">'+esc(p.type)+' · '+esc(p.members.length)+' team members</span></div>').join('')||empty('No active projects.');}
function kpis(){
 const team=data.employees.filter(e=>e.role!=='ceo'&&e.active!==false),active=data.projects.filter(r=>r.status==='active'),pending=data.leaves.filter(r=>r.status==='pending');
 if(isCEO())return card('Total employees',team.length,'Across '+new Set(team.map(e=>e.department).filter(Boolean)).size+' departments','people','blue')+card('Checked in today',new Set(nowAttendance().map(a=>a.employeeId)).size,'Attendance recorded today','attendance','')+card('Pending leave',pending.length,'Awaiting your decision','leave','rust')+card('Active projects',active.length,'Projects currently in progress','projects','gold');
 const dues=data.payroll.filter(asMe).sort((a,b)=>b.month.localeCompare(a.month))[0],today=data.shifts.find(s=>asMe(s)&&s.date===data.today);
 return card('Today’s shift',today?esc(today.start):'Off',today?(away(today)?'On approved leave':today.location):'No assigned shift','schedules','blue')+card('Leave balance',esc(balance())+' <small>days</small>','After approved and pending leave','leave','')+card('My projects',active.length,'Active assignments','projects','gold')+card('Latest net salary',dues?money(dues.net):'—',dues?dues.month+' · '+dues.status:'No published salary sheet','payroll','rust');
}
function overview(){
 const ceo=isCEO(),active=data.projects.filter(p=>p.status==='active'),pending=sorted(data.leaves.filter(r=>r.status==='pending'),'start'),clock=openClock();
 const overviewHead=heading(ceo?'Workforce overview':'My workspace',fmt(data.today,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · Dhaka, Bangladesh',ceo?action('Quick actions','quick','','btn','plus'):punchAction());
 const legend='<div class="legend"><span><i class="swatch"></i>Checked in</span><span><i class="swatch alt"></i>Scheduled</span></div>';
 return overviewHead+'<div class="kpis">'+kpis()+'</div>'+(ceo?'<div class="layout">'+panel('Attendance overview',chart(),legend,'Last seven days')+panel('Leave approvals',feed(pending)+'<div class="tilefooter">'+href('leave','View leave requests')+'</div>','<span class="countchip">'+pending.length+' pending</span>')+'</div><div class="layout">'+panel('Today’s schedule',teamToday(),href('schedules','All shifts'))+panel('Active projects',projectList(active),href('projects','All projects'))+'</div>':'<div class="layout">'+panel('My upcoming shifts',shiftTable(sorted(data.shifts.filter(r=>asMe(r)&&r.date>=data.today),'date').slice(0,4),false),href('schedules','All shifts'))+panel('My leave requests',leaveTable(sorted(data.leaves.filter(asMe),'start',true).slice(0,3),true),action('Apply','leave','','actionlink','plus'))+'</div><div class="layout">'+panel('My assignments',taskTable(data.tasks.filter(asMe).slice(0,5)),href('projects','All tasks'))+panel('My projects',projectList(active),href('projects','All projects'))+'</div>');
}
function shiftTable(rows,showPeople){return table([...(showPeople?['Employee']:[]),'Date','Working time','Location','Leave'],rows.map(s=>[...(showPeople?[person(s.employeeId)]:[]),esc(fmt(s.date,{weekday:'short',month:'short',day:'numeric'})),esc(s.start+' – '+s.end),esc(s.location),away(s)?badge('On approved leave'):'—']),'No shifts to show.');}
function leaveTable(rows,short=false){return table([...(isCEO()?['Employee']:[]),'Type','Dates',...(short?[]:['Days','Reason']),'Status',...(isCEO()?['']:[])],rows.map(r=>[...(isCEO()?[person(r.employeeId)]:[]),esc(r.type),esc(formatRange(r)),...(short?[]:[esc(r.days),esc(r.reason)]),badge(r.status),...(isCEO()?[r.status==='pending'?action('Review','review',r.id,'actionlink'):'']:[])]),'No leave requests to show.');}
function taskTable(rows){return table(['Task','Assigned to','Due','Status',''],rows.map(r=>[esc(r.title),person(r.employeeId),esc(fmt(r.due)),badge(r.status),isCEO()||asMe(r)||String(myProject(r.projectId)?.managerId)===String(data.me.id)?action('Update','task-status',r.id,'actionlink'):'']),'No tasks assigned.');}
function pageContent(){
 const ceo=isCEO(), emps=data.employees.filter(e=>e.role!=='ceo'), all=key=>ceo?data[key]:data[key].filter(asMe);
 if(page==='overview')return overview();
 if(page==='people')return heading('People','Employee directory and account management.',action('Add employee','employee','','btn','plus'))+panel('Employee directory','<label class="toolrow"><input id="peoplefilter" type="search" placeholder="Search people or departments" aria-label="Search people or departments" value="'+esc(filter)+'"></label><div id="peopletable">'+peopleTable()+'</div>','<span class="countchip">'+emps.length+' employees</span>');
 if(page==='attendance'){const rows=sorted(all('attendance'),'clockIn',true);return heading(ceo?'Attendance':'My attendance','Office check-ins and working time in Dhaka.',ceo?'':punchAction())+panel('Attendance log',table([...(ceo?['Employee']:[]),'Date','Clock in','Clock out','Status'],rows.map(a=>[...(ceo?[person(a.employeeId)]:[]),esc(fmt(a.date,{year:'numeric',month:'short',day:'numeric'})),esc(clockTime(a.clockIn)),esc(clockTime(a.clockOut)),badge(a.clockOut?'Completed':'On duty')]),'No attendance has been recorded.'));}
 if(page==='schedules')return heading(ceo?'Work schedules':'My schedule','Assigned working hours and office locations.',ceo?action('Assign shift','shift','','btn','plus'):'')+panel('Upcoming shifts',shiftTable(sorted(all('shifts').filter(s=>s.date>=data.today),'date'),ceo))+'<div style="height:16px"></div>'+panel('Past shifts',shiftTable(sorted(all('shifts').filter(s=>s.date<data.today),'date',true),ceo));
 if(page==='leave'){return heading(ceo?'Leave management':'My leave',ceo?'Review requests and track time away.':'Available balance: '+balance()+' days for '+data.today.slice(0,4)+'.',ceo?'':action('Apply for leave','leave','','btn','plus'))+panel('Leave requests',leaveTable(sorted(all('leaves'),'start',true)));}
 if(page==='projects'){const rows=data.projects;const selected=rows.find(p=>String(p.id)===selectedProject);return heading('Projects & tasks','Project managers, team members, and assigned work.',ceo?action('New project','project','','btn','plus'):'')+panel('Projects',table(['Project','Type','Project manager','Team','Status',''],rows.map(p=>[esc(p.name),esc(p.type),person(p.managerId),esc(p.members.map(id=>byId(id).name).join(', ')),badge(p.status),action('Open','open-project',p.id,'actionlink')]),'No assigned projects.'))+'<div style="height:16px"></div>'+panel(selected?selected.name+' · Tasks':'Project tasks',taskTable(data.tasks.filter(r=>!selected||String(r.projectId)===selectedProject)),'<div class="heroactions">'+(selected?action('Show all','open-project','','actionlink'):'')+(ceo&&selected?action(selected.status==='active'?'Complete project':'Reopen project','project-status',selected.id):'')+(managed().length?action('Add task','task',selected?.id||'','btn2','plus'):'')+'</div>');}
 if(page==='payroll'){const rows=sorted(all('payroll'),'month',true);return heading(ceo?'Salary sheets':'My salary sheets','Monthly salary, deductions, payment dates, and payment records.',(rows.length?action('Export CSV','export','','btn2','download'):'')+(ceo?action('Create salary sheet','pay','','btn','plus'):''))+panel('Payroll register',table([...(ceo?['Employee']:[]),'Month','Net pay','Payment date','Status',''],rows.map(p=>[...(ceo?[person(p.employeeId)]:[]),esc(p.month),money(p.net),esc(fmt(p.payDate,{year:'numeric',month:'short',day:'numeric'})),badge(p.status),action('View sheet','sheet',p.id,'actionlink')]),'No salary sheets have been issued.'));}
 return '';
}
function peopleTable(){const needle=filter.toLowerCase();return table(['Employee','Job title','Department','Email','Annual leave','Access',''],data.employees.filter(e=>e.role!=='ceo'&&[e.name,e.department,e.email,e.title].some(v=>String(v||'').toLowerCase().includes(needle))).map(e=>[person(e.id),esc(e.title),esc(e.department),esc(e.email),esc(e.quota)+' days',badge(e.active===false?'Offboarded':'Active'),action('Manage','manage',e.id,'actionlink')]),'No matching employees.');}
function render(){document.body.classList.remove('signed-out');nav();$('#main').innerHTML=pageContent();document.title=sections[page]+' · NetSphereBD Workforce';}
function openDialog(title,body){$('#dialogtitle').textContent=title;$('#dialogbody').innerHTML=body;if(!$('#dialog').open)$('#dialog').showModal();}
function closeDialog(){$('#dialog').close();}
const opt=(val,label,selected=false)=>'<option value="'+esc(val)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
const field=(label,input,help='')=>'<label class="field">'+esc(label)+input+(help?'<span class="fieldhint">'+esc(help)+'</span>':'')+'</label>';
const input=(name,type='text',attrs='')=>'<input name="'+name+'" type="'+type+'" required '+attrs+'>';
const dropdown=(name,opts,attrs='required')=>'<select name="'+name+'" '+attrs+'>'+opts+'</select>';
const empOptions=(employees=data.employees.filter(e=>e.active!==false))=>employees.map(e=>opt(e.id,e.name)).join('');
const detail=(label,value)=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';
const employeeSelect=(includeInactive=false)=>field('Employee',dropdown('employeeId',empOptions(data.employees.filter(e=>e.role!=='ceo'&&(includeInactive||e.active!==false)))));
const dayInput=(key,day,attrs='')=>input(key,'date','value="'+esc(day)+'" '+attrs);
const managed=()=>data.projects.filter(p=>p.status==='active'&&(isCEO()||String(p.managerId)===String(data.me.id)));
const myProject=id=>data.projects.find(p=>String(p.id)===String(id));
function form(title,key,fields,submit='Save',id='',intro=''){
 openDialog(title,(intro?'<p class="meta">'+esc(intro)+'</p>':'')+'<form id="editform" data-kind="'+esc(key)+'" data-id="'+esc(id)+'">'+fields+'<p class="error" role="alert"></p><div class="dactions"><button type="button" class="btn2" data-action="cancel">Cancel</button><button class="btn" type="submit">'+esc(submit)+'</button></div></form>');
}
function statusSelect(){return field('Task status',dropdown('status',['todo','doing','done'].map(s=>opt(s,{todo:'To do',doing:'In progress',done:'Done'}[s])).join('')));}
function createForm(key,id){
 const amount=(name,value)=>input(name,'number','min="0" max="100000000" step="0.01" value="'+value+'"');
 if(key==='manage'){const e=byId(id);return openDialog(e.name,'<div class="dialogmenu">'+action(e.active===false?'Reactivate account':'Disable account','employee-access',id)+action('Reset employee password','employee-password',id)+'</div>');}
 if(key==='employee-access'){const e=byId(id),activate=e.active===false;return form(activate?'Reactivate employee':'Disable employee access',key,'<input type="hidden" name="active" value="'+activate+'">','Confirm',id,(activate?'Restore access for ':'End all sessions and disable access for ')+e.name+'?');}
 if(key==='employee-password')return form('Reset employee password',key,field('New password',input('password','password','minlength="12" maxlength="128" autocomplete="new-password"')),'Reset password',id,'Existing sessions for '+byId(id).name+' will end. Share the new password privately.');
 if(key==='employee')return form('Add employee','employee',field('Full name',input('name','text','maxlength="80" autocomplete="off"'))+field('Work email',input('email','email','autocomplete="off"'))+field('Job title',input('title'))+field('Department',input('department'))+field('Annual leave allowance (days)',input('quota','number','min="0" max="366" step="1"'))+field('Initial password',input('password','password','minlength="12" maxlength="128" autocomplete="new-password"'),'Use at least 12 characters. Share privately with this employee.'),'Create account');
 if(key==='leave')return form('Apply for leave','leave',field('Leave type',dropdown('type',['Annual','Sick','Personal','Other'].map(s=>opt(s,s)).join('')))+field('First day',dayInput('start',data.today,'min="'+data.today+'"'))+field('Last day',dayInput('end',data.today,'min="'+data.today+'"'),'Every calendar day in the range counts toward your allowance.')+field('Reason','<textarea name="reason" rows="3" maxlength="1500" required></textarea>'),'Submit request','',balance()+' days available this year, after pending and approved requests.');
 if(key==='shift')return form('Assign work shift','shift',employeeSelect()+field('Shift date',dayInput('date',data.today))+field('Start time',input('start','time','value="09:00"'))+field('End time',input('end','time','value="17:00"'))+field('Location',input('location','text','placeholder="e.g. Dhaka office"')),'Save shift','','Saving a shift replaces the existing shift for that employee and day.');
 if(key==='project')return form('Create project','project',field('Project name',input('name'))+field('Project type',input('type','text','placeholder="e.g. Client delivery"'))+field('Project manager',dropdown('managerId',empOptions()))+field('Team members',dropdown('members',empOptions(),'multiple size="5"'),'Select one or more. The manager is included automatically.'),'Create project');
 if(key==='task'){const projects=managed();if(!projects.length)return toast('Create an active project first.');const project=projects.find(p=>String(p.id)===String(id))||projects[0];
 return form('Assign project task','task',field('Project',dropdown('projectId',projects.map(p=>opt(p.id,p.name,p===project)).join('')))+field('Assign to',dropdown('employeeId',project.members.filter(p=>byId(p).active!==false).map(p=>opt(p,byId(p).name)).join('')))+field('Task title',input('title'))+field('Due date',dayInput('due',data.today)),'Assign task');}
 if(key==='pay')return form('Create salary sheet','pay',employeeSelect(true)+field('Salary month',input('month','month','value="'+data.today.slice(0,7)+'"'))+field('Base salary (BDT)',amount('base',''))+field('Allowance (BDT)',amount('allowance',0))+field('Deduction (BDT)',amount('deduction',0))+field('Scheduled payment date',dayInput('payDate',data.today)),'Publish salary sheet','','The employee can view the sheet as soon as you publish it.');
 if(key==='password')return form('Change password','password',field('Current password',input('currentPassword','password','autocomplete="current-password"'))+field('New password',input('newPassword','password','minlength="12" maxlength="128" autocomplete="new-password"'),'At least 12 characters. Updating signs out all sessions.'),'Update password');

 if(key==='review'){const r=data.leaves.find(x=>String(x.id)===id);return form('Review leave request','review','<dl class="details">'+detail('Employee',byId(r.employeeId).name)+detail('Leave type',r.type)+detail('Dates',formatRange(r))+detail('Days',r.days)+detail('Reason',r.reason)+'</dl>'+field('Decision',dropdown('status',opt('','Select a decision')+opt('approved','Approve')+opt('rejected','Reject'))),'Save decision',id);}
 if(key==='task-status'){const t=data.tasks.find(x=>String(x.id)===id);form('Update task','task-status',statusSelect(),'Save status',id,t.title);$('#editform [name=status]').value=t.status;return;}
 if(key==='project-status'){const p=myProject(id),status=p.status==='active'?'completed':'active';return form('Update project','project-status','<input type="hidden" name="status" value="'+status+'">','Confirm',id,'Change '+p.name+' to '+status+'?');}
 if(key==='pay-status')return form('Record salary payment','pay-status','<input type="hidden" name="status" value="paid">','Mark paid',id,'Confirm that the employee has received this payment. This updates the salary register.');
 if(key==='sheet'){const p=data.payroll.find(x=>String(x.id)===id);return openDialog('Monthly salary sheet','<dl class="details">'+detail('Employee',byId(p.employeeId).name)+detail('Month',p.month)+detail('Base salary',money(p.base))+detail('Allowance',money(p.allowance))+detail('Deduction',money(p.deduction))+detail('Net salary',money(p.net))+detail('Scheduled payment',fmt(p.payDate,{year:'numeric',month:'short',day:'numeric'}))+detail('Status',p.status)+(p.paidAt?detail('Recorded paid',new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',dateStyle:'medium'}).format(new Date(p.paidAt))):'')+'</dl><div class="dactions">'+(isCEO()&&p.status==='scheduled'?action('Record payment','pay-status',id,'btn'):'')+action('Close','cancel')+'</div>');}
 if(key==='clock')return form(id==='out'?'Clock out':'Clock in','clock','<input type="hidden" name="direction" value="'+(id==='out'?'out':'in')+'">','Confirm',id,'Record your attendance using the current time in Dhaka.');
}
function exportCSV(){
 const records=isCEO()?data.payroll:data.payroll.filter(asMe);
 const protect=v=>{let s=String(v??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const rows=[['Employee','Month','Base (BDT)','Allowance (BDT)','Deduction (BDT)','Net (BDT)','Payment date','Status','Recorded paid'],...records.map(p=>[byId(p.employeeId).name,p.month,p.base,p.allowance,p.deduction,p.net,p.payDate,p.status,p.paidAt||''])];const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(protect).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='salary-register-'+data.today+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function showSignIn(message=''){
 data=null; selectedProject=''; filter=''; closeDialog();
 document.body.classList.add('signed-out');
 $('#identity').replaceChildren(); $('#nav').replaceChildren();
 document.title='Company sign-in · NetSphereBD Workforce';
 $('#main').innerHTML='<section class="signin"><div class="welcome"><span class="brandmark" aria-hidden="true"><i></i><i></i><i></i></span><h1>Company workspace</h1><p>Attendance, schedules, projects and payroll.</p></div><form id="editform" data-kind="login"><h2>Sign in</h2>'+field('Work email',input('email','email','autocomplete="username"'))+field('Password',input('password','password','autocomplete="current-password"'))+'<p class="error" role="alert">'+esc(message)+'</p><button class="btn" type="submit">Sign in</button><p class="meta">First-time administrator? <a href="/setup">Set up the company</a></p></form></section>';
}
function menu(){return openDialog('Account','<div class="dialogmenu">'+action('Change password','password')+action('Sign out','logout')+'</div>');}
async function eventAction(key,id){
 if(key==='cancel')return closeDialog();
 if(key==='quick')return openDialog('Quick actions','<div class="dialogmenu">'+[['Add employee','employee','people'],['Assign shift','shift','schedules'],['Create project','project','projects'],['Create salary sheet','pay','payroll']].map(([label,k,ic])=>action(label,k,'','btn2',ic)).join('')+'</div>');
 if(key==='logout'){try{await request('logout',{});}catch(error){if(error.status!==401)throw error;}showSignIn();toast('Signed out.');return;}
 if(key==='open-project'){selectedProject=id;render();if(id)document.querySelector('#main .panel:last-child')?.scrollIntoView({behavior:'smooth',block:'nearest'});return;}
 if(key==='export')return exportCSV();
 return createForm(key,id);
}
async function submitForm(event){
 const formEl=event.target;if(formEl.id!=='editform')return;event.preventDefault();if(busy)return;busy=true;
 const {kind,id}=formEl.dataset,fd=new FormData(formEl),payload=Object.fromEntries(fd.entries());if(kind==='employee-access')payload.active=payload.active==='true';if(id&&kind!=='clock')payload.id=id;if(kind==='project')payload.members=fd.getAll('members');
 const submit=formEl.querySelector('[type=submit]');submit.disabled=true;formEl.querySelector('.error').textContent='';
 try{
 await request(kind,payload);
 if(kind==='password'){showSignIn();toast('Password updated. Sign in again.');return;}
 if(kind==='login'){location.hash='overview';}
 await refresh();closeDialog();toast(kind==='login'?'Signed in successfully.':'Saved successfully.');
 }catch(error){
   if(kind!=='login' && error.status===401){showSignIn('Your session expired. Please sign in again.');}
   else{formEl.querySelector('.error').textContent=error.message;}
 }
 finally{busy=false;submit.disabled=false;}
}
$('#session').addEventListener('click',()=>eventAction('logout','').catch(e=>toast(e.message)));
$('#identity').addEventListener('click',menu);$('#close').addEventListener('click',closeDialog);
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(b&&!busy)eventAction(b.dataset.action,b.dataset.id||'').catch(err=>toast(err.message));});
document.addEventListener('submit',submitForm);
document.addEventListener('input',e=>{if(e.target.id==='peoplefilter'){filter=e.target.value;$('#peopletable').innerHTML=peopleTable();}});
document.addEventListener('change',e=>{const el=e.target;if(el.name==='projectId'&&el.closest('#editform')?.dataset.kind==='task'){const project=myProject(el.value);$('#editform [name=employeeId]').innerHTML=project.members.filter(id=>byId(id).active!==false).map(id=>opt(id,byId(id).name)).join('');}
 if(el.name==='start'&&el.closest('#editform')?.dataset.kind==='leave'){const end=$('#editform [name=end]');end.min=el.value;if(end.value<el.value)end.value=el.value;}
});
window.addEventListener('hashchange',()=>{if(data){render();window.scrollTo(0,0);}});
async function loadWorkspace(){
 try{await refresh();}catch(error){showSignIn(error.status===401?'':'Could not reach the company service. Try signing in again.');}
}
window.addEventListener('pageshow',event=>{if(event.persisted){showSignIn();loadWorkspace();}});
loadWorkspace();
