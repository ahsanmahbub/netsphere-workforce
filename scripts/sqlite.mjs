// Local compatibility layer for the subset of Cloudflare D1 used by this application.
import { DatabaseSync } from 'node:sqlite';

export function connectSqlite(path=':memory:') {
  const database=new DatabaseSync(path);
  database.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  if(path!==':memory:')database.exec('PRAGMA journal_mode=WAL;');
  function statement(sql,args=[]) {
    function execute(){
      const stmt=database.prepare(sql);
      const results=stmt.all(...args);
      const {n}=database.prepare('SELECT changes() AS n').get();
      return {results,meta:{changes:n}};
    }
    return {
      bind(...values){return statement(sql,values);},
      execute,
      async run(){return execute();},
      async all(){return execute();},
      async first(){return database.prepare(sql).get(...args) ?? null;}
    };
  }
  return {
    prepare:statement,
    async batch(statements){
      database.exec('BEGIN IMMEDIATE');
      try {
        const rows=statements.map(s=>s.execute());
        database.exec('COMMIT');
        return rows;
      }catch(error){database.exec('ROLLBACK');throw error;}
    },
    exec(sql){database.exec(sql);},
    close(){database.close();}
  };
}
