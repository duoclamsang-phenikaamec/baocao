import fs from 'node:fs/promises';
import {openPostgres} from '../src/db/postgres-connection.js';
const pool=openPostgres();
try{
 const c=await pool.connect();
 try{
  await c.query('select pg_advisory_lock(237823013)');
  const dir=new URL('../../supabase/migrations/',import.meta.url);
  for(const name of (await fs.readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await c.query(await fs.readFile(new URL(name,dir),'utf8'));
  console.log('DLS domain migration complete');
 }finally{await c.query('select pg_advisory_unlock(237823013)').catch(()=>{});c.release();}
}finally{await pool.end();}
