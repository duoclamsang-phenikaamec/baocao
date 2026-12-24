import path from 'node:path';
import {GoogleJournal,FileJournal,Store} from '../src/db/store.js';
import {openPostgres} from '../src/db/postgres-connection.js';
import {PostgresStore} from '../src/db/postgres-store.js';
export async function importTarget({mode,dir,file}){
  if(mode==='postgres'){
    if(!file||file.startsWith('--'))throw Error('Provide a validated XLSX backup; live Google Sheets import into PostgreSQL is disabled');
    const pool=openPostgres(),sql=new PostgresStore(pool);
    await sql.init();const {state}=await sql.snapshot();
    return {journal:null,store:{state,transact:async(actor,fn)=>{const result=await sql.transact(actor,s=>fn(s));return result;}},close:()=>pool.end()};
  }
  if(!['demo','google'].includes(mode))throw Error('Invalid data provider');
  const journal=mode==='google'?new GoogleJournal({sheetId:process.env.GOOGLE_SHEET_ID,credentials:process.env.GOOGLE_APPLICATION_CREDENTIALS,tab:process.env.GOOGLE_EVENT_TAB||'DLS_EVENTS'}):new FileJournal(path.join(dir,'demo.jsonl'));
  const store=new Store(journal);await store.init();
  return {journal,store,close:async()=>{}};
}
