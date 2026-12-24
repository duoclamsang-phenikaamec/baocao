import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
export async function postgresTestPool(){
 const db=new PGlite();await db.exec('create role anon; create role authenticated;');
 const dir=new URL('../../supabase/migrations/',import.meta.url);
 for(const name of (await fs.readdir(dir)).filter(n=>n.endsWith('.sql')).sort())await db.exec(await fs.readFile(new URL(name,dir),'utf8'));
 let queue=Promise.resolve();
 const acquire=async()=>{let release;const prev=queue;queue=new Promise(r=>release=r);await prev;return release;};
 return {
  query:async(...p)=>{const release=await acquire();try{return await db.query(...p);}finally{release();}},
  connect:async()=>({query:(...p)=>db.query(...p),release:await acquire()}),
  end:()=>db.close()
 };
}
