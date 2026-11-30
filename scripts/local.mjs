import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import './build.mjs';
import {connectSqlite} from './sqlite.mjs';
const {default:application} = await import('../dist/server/index.js');
const dir = resolve(process.env.DATA_DIR || 'data');
await mkdir(dir,{recursive:true,mode:0o700});
const db=connectSqlite(dir+'/workforce.sqlite');
const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='employees'").first();
if (!exists) db.exec(await readFile('schema.sql','utf8'));
const args=process.argv.slice(2);
const flag=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
const port=Number(flag('--port') || process.env.PORT || 3000);
const host=flag('--host') || process.env.HOST || '127.0.0.1';
const setupCode=process.env.SETUP_CODE || randomBytes(20).toString('hex');
const server=createServer(async (incoming,out)=>{
  try {
    const chunks=[]; let size=0;
    for await (const chunk of incoming) {
      size+=chunk.length;
      if(size>65536){out.writeHead(413);out.end();return;}
      chunks.push(chunk);
    }
    const url=(process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://'+incoming.headers.host)+incoming.url;
    const request=new Request(url,{method:incoming.method,headers:{...incoming.headers,'cf-connecting-ip':incoming.socket.remoteAddress || 'local'},body:chunks.length?Buffer.concat(chunks):undefined});
    const response=await application.fetch(request,{DB:db,SETUP_CODE:setupCode});
    out.writeHead(response.status,Object.fromEntries(response.headers));
    out.end(Buffer.from(await response.arrayBuffer()));
  } catch {out.writeHead(500);out.end('Service unavailable');}
});
server.listen(port,host,()=>console.log('Workforce dashboard at http://'+host+':'+port));
if (!process.env.SETUP_CODE && !(await db.prepare("SELECT 1 FROM employees WHERE role='ceo'").first())) console.log('First launch: open /setup and enter this one-time code:',setupCode);
