import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function localDatabase(file=':memory:'){
  const db=new DatabaseSync(file);
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='photo_likes'").get())db.exec(readFileSync(new URL('../drizzle/0001_photo_likes.sql',import.meta.url),'utf8'));
  return {
    prepare(sql){return {run:()=>db.prepare(sql).run(),bind(...values){return {all:()=>({results:db.prepare(sql).all(...values)}),run:()=>db.prepare(sql).run(...values),sql};}};},
    batch(statements){
      db.exec('BEGIN');
      try{
        const result=statements.map(s=>s.sql.startsWith('SELECT')?s.all():s.run());
        db.exec('COMMIT');return result;
      }catch(error){db.exec('ROLLBACK');throw error;}
    }
  };
}
