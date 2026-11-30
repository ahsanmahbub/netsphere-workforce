import api, {provisionOwner,readJson} from './worker.mjs';

const json = (message,status) => Response.json(message,{status,headers:{'Cache-Control':'no-store'}});
async function setup(request, env) {
  if (request.method !== 'POST') return json({error:'Use the setup form.'},405);
  if (request.headers.get('origin') !== new URL(request.url).origin || !request.headers.get('content-type')?.startsWith('application/json')) return json({error:'Open setup on this site.'},403);
  let input;
  try {input=await readJson(request);} catch(error){return json({error:error.message},error.status || 400);}
  if (!env.SETUP_CODE || typeof input?.code !== 'string' || input.code !== env.SETUP_CODE) return json({error:'Invalid setup code.'},403);
  try {
    await provisionOwner(env.DB,input);
    return json({ok:true},201);
  } catch (error) {
    return json({error:error.status ? error.message : 'Could not create the CEO account.'},error.status || 500);
  }
}

export function makeApplication(files) {
  return {async fetch(request,env) {
    const path = new URL(request.url).pathname;
    if (path === '/health' && request.method === 'GET') {
      try {
        await env.DB.prepare('SELECT id FROM employees LIMIT 1').first();
        return json({status:'ready'},200);
      } catch {return json({status:'unavailable'},503);}
    }
    if (path === '/api/setup') return setup(request,env);
    if (path.startsWith('/api/')) return api.fetch(request,env);
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    const filename = path==='/' ? 'index.html' : path==='/setup' ? 'setup.html' : path.slice(1);
    if (!Object.hasOwn(files,filename)) return new Response('Page not found',{status:404});
    const [mime,content]=files[filename];
    return new Response(request.method==='HEAD'?null:content,{headers:{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; object-src 'none'"}});
  }};
}
