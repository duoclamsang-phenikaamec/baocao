import path from 'node:path';
import {randomUUID} from 'node:crypto';
import readline from 'node:readline';
import {Writable} from 'node:stream';
import {openPostgres} from '../src/db/postgres-connection.js';
import {PostgresStore} from '../src/db/postgres-store.js';
import {postgresAuth,openAuth} from '../src/db/auth-db.js';
import {makeUser} from '../src/auth/session.js';
import {GoogleJournal,FileJournal,Store} from '../src/db/store.js';
import {interventions,excludedActivity} from '../src/modules/domain.js';
const mode=process.env.DATA_PROVIDER||'postgres',dir=process.env.DATA_DIR||path.resolve('data');
const username=process.env.ADMIN_USERNAME||'admin',name=process.env.ADMIN_NAME||'Quản trị viên';
let password=process.env.ADMIN_PASSWORD;
if(!password&&process.stdin.isTTY){let muted=false;const output=new Writable({write(chunk,encoding,callback){if(!muted)process.stdout.write(chunk,encoding);callback();}});const rl=readline.createInterface({input:process.stdin,output,terminal:true});password=await new Promise(resolve=>{rl.question('Admin password: ',answer=>{rl.close();muted=false;process.stdout.write('\n');resolve(answer);});muted=true;});}
if(!password||password.length<12)throw Error('ADMIN_PASSWORD is required (12+ characters)');
const pool=mode==='postgres'?openPostgres():null;
const journal=mode==='google'?new GoogleJournal({sheetId:process.env.GOOGLE_SHEET_ID,credentials:process.env.GOOGLE_APPLICATION_CREDENTIALS,tab:process.env.GOOGLE_EVENT_TAB||'DLS_EVENTS'}):mode==='demo'?new FileJournal(path.join(dir,'demo.jsonl')):null;
if(!pool&&!journal)throw Error('Invalid DATA_PROVIDER');
if(mode==='google'){
  const meta=await journal.request('?fields=sheets.properties.title');if(!meta.sheets.some(s=>s.properties.title===journal.tab)){
    await journal.request(':batchUpdate','POST',{requests:[{addSheet:{properties:{title:journal.tab,gridProperties:{rowCount:1000,columnCount:6}}}}]});
    await journal.request('/values/'+journal.range+'?valueInputOption=RAW','PUT',{values:[['event_id','timestamp','actor','part','parts','payload']]});
  }
}
const store=pool?new PostgresStore(pool):new Store(journal);await store.init();
const items=[...interventions,...excludedActivity,'Huỷ thuốc'];
await store.transact('setup',s=>({ops:items.filter(code=>!Object.values(s.catalog).some(c=>c.type==='workType'&&c.code===code)).map(code=>{const id=randomUUID();return {collection:'catalog',id,value:{id,type:'workType',code,label:code,active:true,version:1}};}),result:null}));
const db=pool?postgresAuth(pool):openAuth(path.join(dir,'accounts.sqlite'));try{if(!await db.bootstrap(makeUser({username,name,role:'admin',password})))throw Error('Accounts already initialized');console.log('Setup complete');}finally{await db.close();if(pool)await pool.end();}
