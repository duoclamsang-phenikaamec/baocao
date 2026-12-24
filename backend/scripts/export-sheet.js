import {GoogleAuth} from 'google-auth-library';
import {randomUUID} from 'node:crypto';
import {openPostgres} from '../src/db/postgres-connection.js';
import {PostgresStore} from '../src/db/postgres-store.js';
const env=process.env;
if(!env.GOOGLE_EXPORT_SHEET_ID||!env.GOOGLE_APPLICATION_CREDENTIALS)throw Error('GOOGLE_EXPORT_SHEET_ID and GOOGLE_APPLICATION_CREDENTIALS are required');
if(env.GOOGLE_EXPORT_SHEET_ID===env.GOOGLE_SHEET_ID||env.GOOGLE_EXPORT_SHEET_ID===env.LEGACY_OUTPATIENT_SHEET_ID)throw Error('Export target must be a different spreadsheet from the legacy data source');
if(!process.argv.includes('--apply'))throw Error('Explicit --apply is required to export');
const names={records:'DLS_SQL_RECORDS',attendance:'DLS_SQL_ATTENDANCE',metrics:'DLS_SQL_METRICS',catalog:'DLS_SQL_CATALOG',assignments:'DLS_SQL_ASSIGNMENTS',criteria:'DLS_SQL_CRITERIA'};
const columns={
 records:['id','kind','date','month','participants','data','version','deleted','createdAt','updatedAt','createdBy','updatedBy'],
 attendance:['id','pharmacist','date','morningStatus','afternoonStatus','value','version','updatedBy','updatedAt'],
 metrics:['id','kind','month','code','value','version','updatedBy','updatedAt'],
 catalog:['id','type','code','label','active','version'],
 assignments:['id','type','pharmacist','code','active','version'],
 criteria:['id','code','title','group','hint','note','allowNA','star','active','version']
};
const cell=v=>v==null?'':typeof v==='object'?JSON.stringify(v):v;
const pool=openPostgres(),store=new PostgresStore(pool),id=randomUUID();
const auth=new GoogleAuth({keyFile:env.GOOGLE_APPLICATION_CREDENTIALS,scopes:['https://www.googleapis.com/auth/spreadsheets']});
const target='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(env.GOOGLE_EXPORT_SHEET_ID);
let logged=false;
try{
 await store.init();const {state,revision}=await store.snapshot();const payload=Object.keys(names).map(k=>({range:"'"+names[k]+"'!A1",values:[columns[k],...Object.values(state[k]).sort((a,b)=>a.id.localeCompare(b.id)).map(r=>columns[k].map(c=>cell(r[c])))]}));
 if(payload.some(x=>x.values.some(r=>r.some(v=>typeof v==='string'&&v.length>45000))))throw Error('A value exceeds the safe spreadsheet cell limit');
 await pool.query('insert into dls_private.sheet_exports(id,source_revision,status) values($1,$2,$3)',[id,revision,'running']);logged=true;
 const client=await auth.getClient();
 await client.request({url:target+'/values:batchUpdate',method:'POST',data:{valueInputOption:'RAW',data:payload},timeout:30000});
 await pool.query('update dls_private.sheet_exports set status=$1,finished_at=now() where id=$2',['succeeded',id]);console.log(JSON.stringify({revision,tabs:Object.keys(names).length,rows:payload.map(x=>x.values.length-1)}));
}catch(e){if(logged)await pool.query('update dls_private.sheet_exports set status=$1,finished_at=now(),error_code=$2 where id=$3',['failed',String(e.code||e.name).slice(0,80),id]);throw e;}
finally{await pool.end();}
