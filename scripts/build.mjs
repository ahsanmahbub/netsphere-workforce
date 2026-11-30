import {readdir,readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const files = {};
const mime = {html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml'};
for (const name of await readdir('web')) {
  const type = mime[name.split('.').pop()];
  if (!type) throw Error('Unsupported web asset '+name);
  files[name]=[type,await readFile('web/'+name,'utf8')];
}
await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
// Emit a single ES module so standalone Worker hosts need no module resolver.
const apiSource=(await readFile('worker.mjs','utf8')).replace('export default {async fetch','const api = {async fetch');
const routerSource=(await readFile('server.mjs','utf8')).split('\n').slice(1).join('\n');
await writeFile('dist/server/index.js',apiSource+'\n'+routerSource+'\nexport default makeApplication('+JSON.stringify(files)+');\n');
await mkdir('drizzle/meta',{recursive:true});
const schema=(await readFile('schema.sql','utf8')).replace(/^PRAGMA foreign_keys=ON;\s*/, '').trim();
await writeFile('drizzle/0000_workforce.sql',schema.replace(/;\n(?=CREATE)/g,';\n--> statement-breakpoint\n')+'\n');
await writeFile('drizzle/meta/_journal.json',JSON.stringify({version:'7',dialect:'sqlite',entries:[{idx:0,version:'6',when:1795996800000,tag:'0000_workforce',breakpoints:true}]},null,2)+'\n');
