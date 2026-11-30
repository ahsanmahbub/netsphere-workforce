import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';
import {connectSqlite} from '../scripts/sqlite.mjs';
import {makeApplication} from '../server.mjs';

const appSource=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
for (const status of [401,503]) {
  test('signed-out UI uses company authentication for HTTP '+status,async()=>{
    const nodes=new Map();
    const document={
      addEventListener(){},body:{classList:{add(){}}},
      querySelector(selector){
        if(!nodes.has(selector)) nodes.set(selector,{addEventListener(){},replaceChildren(){},close(){}});
        return nodes.get(selector);
      }
    };
    await runInNewContext(appSource,{
      document,window:{addEventListener(){}},
      fetch:async path=>{
        assert.equal(path,'/api/state');
        return Response.json({error:'Unavailable'},{status});
      }
    });
    const html=nodes.get('#main').innerHTML;
    assert.match(html,/data-kind="login"/);
    assert.match(html,/autocomplete="current-password"/);
    assert.doesNotMatch(html,/demo portal|salary sheet|Leave approvals/i);
    assert.equal(html.includes('Could not reach'),status===503);
  });
}
test('readiness reports database availability without disclosing employee data',async()=>{
  const DB=connectSqlite();
  try{
    const url=new Request('https://work.example/health');
    const app=makeApplication({});
    assert.equal((await app.fetch(url,{DB})).status,503);
    DB.exec('CREATE TABLE employees(id TEXT PRIMARY KEY)');
    const response=await app.fetch(url,{DB});
    assert.deepEqual(await response.json(),{status:'ready'});
  }finally{DB.close();}
});
