import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeApplication} from '../server.mjs';
import {connectSqlite} from '../scripts/sqlite.mjs';

test('first-run setup, live login and repeat setup refusal',async t=>{
  const DB=connectSqlite();
  t.after(()=>DB.close());
  DB.exec(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));
  const env={DB,SETUP_CODE:'test-only-secret'};
  const app=makeApplication({});
  const origin='https://workforce.test';
  const post=(path,body)=>app.fetch(new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),env);
  const owner={email:'owner@example.test',name:'Example Owner',password:'example-pass-12345'};
  assert.equal((await post('/api/setup',owner)).status,403);
  assert.equal((await post('/api/setup',{...owner,code:env.SETUP_CODE})).status,201);
  assert.equal((await post('/api/setup',{...owner,code:env.SETUP_CODE})).status,409);
  const login=await post('/api/login',owner);
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const state=await app.fetch(new Request(origin+'/api/state',{headers:{cookie}}),env);
  assert.equal((await state.json()).me.role,'ceo');
});
