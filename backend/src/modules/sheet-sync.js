import {createHash} from 'node:crypto';
import {googleSheetSink} from './sheet-sink.js';
import {projectJob,supportedCollections} from './sheet-projection.js';

const skipActors=new Set(['legacy-migration','legacy-import','setup','bootstrap-staff']);
const codeOf=e=>String(e?.response?.status||e?.code||e?.name||'SHEET_SYNC_ERROR').replace(/[^A-Za-z0-9_]/g,'_').slice(0,80);
const configError=code=>Object.assign(Error(code),{code});
const lockId=237823015;
const legacyMainId='1VSEtSGog0VTBZ_1ywukNQnCSFAhuDtA2-FqCwhqMTeU';
const legacyOutpatientId='1J48CKXeitKqM-O-UIQ9O2s6IPnM3mqZGRz9tKnRQ_Js';
export function sheetSyncConfig(env=process.env){
 const mainId=env.GOOGLE_EXPORT_SHEET_ID||legacyMainId,credentials=!!(env.GOOGLE_SERVICE_ACCOUNT_JSON||env.GOOGLE_APPLICATION_CREDENTIALS),enabled=env.GOOGLE_SHEET_SYNC_ENABLED==='true'||(!env.GOOGLE_SHEET_SYNC_ENABLED&&env.NODE_ENV==='production');
 const valid=id=>typeof id==='string'&&/^[\w-]{20,200}$/.test(id);
 if(!enabled)return {enabled:false,reason:'DISABLED'};
 if(!valid(mainId)||!credentials)return {enabled:false,reason:'CONFIG_REQUIRED'};
 const outpatientId=env.GOOGLE_OUTPATIENT_SHEET_ID||(mainId===legacyMainId?legacyOutpatientId:null);
 if(outpatientId&&(!valid(outpatientId)||outpatientId===mainId))return {enabled:false,reason:'OUTPATIENT_CONFIG_INVALID'};
 return {enabled:true,mainId,outpatientId,targetKey:createHash('sha256').update(mainId+'|'+(outpatientId||'')).digest('hex')};
}
export async function ingestSheetEvents(client,targetKey){
 await client.query('begin');
 try{
  await client.query('insert into dls_private.sheet_sync_checkpoint(target_key) values($1) on conflict do nothing',[targetKey]);
  const cur=(await client.query('select revision from dls_private.sheet_sync_checkpoint where target_key=$1 for update',[targetKey])).rows[0].revision;
  const list=(await client.query('select revision,actor,operations from dls_private.events where revision>$1 order by revision limit 100',[cur])).rows,latest=new Map();
  for(const event of list)if(!skipActors.has(event.actor))for(const op of event.operations)if(supportedCollections.has(op.collection))latest.set(JSON.stringify([op.collection,op.id]),{...op,revision:event.revision});
  for(const op of latest.values())await client.query("insert into dls_private.sheet_sync_jobs(target_key,collection,entity_id,revision,payload) values($1,$2,$3,$4,$5::jsonb) on conflict(target_key,collection,entity_id) do update set revision=excluded.revision,payload=excluded.payload,status='pending',attempts=0,next_attempt_at=now(),last_error=null where dls_private.sheet_sync_jobs.revision<excluded.revision",[targetKey,op.collection,op.id,op.revision,JSON.stringify(op.value)]);
  if(list.length)await client.query('update dls_private.sheet_sync_checkpoint set revision=$2,updated_at=now() where target_key=$1',[targetKey,list.at(-1).revision]);
  await client.query('commit');return list.length;
 }catch(e){await client.query('rollback').catch(()=>{});throw e;}
}
async function archived(client,jobs){
 const exists=(await client.query("select to_regclass('dls_private.legacy_import_rows') as name")).rows[0].name;if(!exists)return new Map();
 const ids=jobs.map(j=>j.entity_id),rows=(await client.query("select sheet_name,payload,target_collection,target_id from dls_private.legacy_import_rows where target_id=any($1::text[]) and status in ('imported','existing','target_conflict') order by case status when 'imported' then 0 when 'existing' then 1 else 2 end,row_number",[ids])).rows,map=new Map();
 for(const r of rows){const k=JSON.stringify([r.target_collection,r.target_id]);if(!map.has(k))map.set(k,r);}return map;
}
export async function runSheetSync(pool,config,sink){
 if(!config.enabled)return {processed:0};
 const client=await pool.connect();let acquired=false;
 try{
  acquired=!!(await client.query('select pg_try_advisory_lock($1) as locked',[lockId])).rows[0].locked;if(!acquired)return {processed:0};
  let ingested=0;for(let i=0;i<5;i++){const n=await ingestSheetEvents(client,config.targetKey);ingested+=n;if(n<100)break;}
  const jobs=(await client.query("select * from dls_private.sheet_sync_jobs where target_key=$1 and status='pending' and next_attempt_at<=now() order by revision,collection,entity_id limit 40",[config.targetKey])).rows;if(!jobs.length)return {processed:0,ingested};
  const archive=await archived(client,jobs),pharmacists=Object.fromEntries((await client.query("select code,label from dls_private.catalog where category='pharmacist'")).rows.map(r=>[r.code,r.label])),projected=[],outcomes=new Map();
  for(const job of jobs){
   try{const p=projectJob(job,{archive:archive.get(JSON.stringify([job.collection,job.entity_id])),pharmacists,mainId:config.mainId,outpatientId:config.outpatientId});
    if(p.commands.some(c=>!c.spreadsheetId))throw configError('OUTPATIENT_SHEET_ID_REQUIRED');projected.push({job,...p});
   }catch(e){outcomes.set(job,codeOf(e));}
  }
  const batch=async entries=>{
   const groups=new Map();
   for(const [item,cmd] of entries){if(!groups.has(cmd.spreadsheetId))groups.set(cmd.spreadsheetId,new Map());const g=groups.get(cmd.spreadsheetId);if(!g.has(item))g.set(item,[]);g.get(item).push(cmd);}
   for(const [id,items] of groups){
    try{await sink.apply(id,[...items.values()].flat());}
    catch(e){
     const code=codeOf(e),retryIndividually=/^(HEADER_|DUPLICATE_|EMPTY_KEY_|TAB_MISSING_|CELL_TOO_LONG_|UNMANAGED_COLUMN_)/.test(code);
     if(retryIndividually&&items.size>1){for(const [item,commands] of items)try{await sink.apply(id,commands);}catch(err){outcomes.set(item.job,codeOf(err));}}
     else for(const item of items.keys())outcomes.set(item.job,code);
    }
   }
  };
  await batch(projected.flatMap(item=>item.commands.filter(c=>c.spreadsheetId===item.destination.spreadsheetId).map(c=>[item,c])));
  await batch(projected.filter(item=>!outcomes.has(item.job)).flatMap(item=>item.commands.filter(c=>c.spreadsheetId!==item.destination.spreadsheetId).map(c=>[item,c])));
  let synced=0;for(const job of jobs){
   const e=outcomes.get(job),item=projected.find(x=>x.job===job);
   if(!e&&item){await client.query("update dls_private.sheet_sync_jobs set status='succeeded',synced_at=now(),last_error=null,last_destination=$5::jsonb where target_key=$1 and collection=$2 and entity_id=$3 and revision=$4",[config.targetKey,job.collection,job.entity_id,job.revision,JSON.stringify(item.destination)]);synced++;}
   else{const delay=Math.min(900,Math.max(5,5*2**Math.min(8,job.attempts)));await client.query("update dls_private.sheet_sync_jobs set attempts=attempts+1,last_error=$5,next_attempt_at=now()+($6::integer * interval '1 second') where target_key=$1 and collection=$2 and entity_id=$3 and revision=$4",[config.targetKey,job.collection,job.entity_id,job.revision,e||'SHEET_SYNC_ERROR',delay]);}
  }
  return {processed:jobs.length,synced,ingested};
 }finally{if(acquired)await client.query('select pg_advisory_unlock($1)',[lockId]).catch(()=>{});client.release();}
}
export function startSheetSync(pool,store,env=process.env,{sink:injectedSink}={}){
 let config=sheetSyncConfig(env),sink=null,timer=null,interval=null,running=null,stopped=false,lastError=null;
 if(pool&&config.enabled){try{sink=injectedSink||googleSheetSink(env);}catch(e){config={enabled:false,reason:codeOf(e)};}}
 else if(!pool)config={enabled:false,reason:'POSTGRES_REQUIRED'};
 const kick=(delay=1200)=>{if(stopped||!sink||timer||running)return;timer=setTimeout(()=>{timer=null;running=runSheetSync(pool,config,sink).then(result=>{lastError=null;return result;}).catch(e=>{lastError=codeOf(e);console.error('Sheet sync failed:',lastError);}).finally(()=>{running=null;});},delay);timer.unref?.();};
 if(sink){store.listeners.add(kickOnChange);interval=setInterval(()=>kick(0),15000);interval.unref?.();kick();}
 function kickOnChange(e){if(e?.type==='changed')kick();}
 return {async status(){
  if(!config.enabled||!sink)return {enabled:false,reason:config.reason||'CONFIG_REQUIRED'};
  const result=await pool.query("select count(*) filter(where status='pending')::int as pending,count(*) filter(where status='succeeded')::int as succeeded,max(synced_at) as last_sync,count(*) filter(where status='pending' and last_error is not null)::int as failed from dls_private.sheet_sync_jobs where target_key=$1",[config.targetKey]);
  const errors=await pool.query("select last_error as code,count(*)::int as count from dls_private.sheet_sync_jobs where target_key=$1 and status='pending' and last_error is not null group by last_error",[config.targetKey]);
  const checkpoint=(await pool.query('select revision from dls_private.sheet_sync_checkpoint where target_key=$1',[config.targetKey])).rows[0]?.revision||'0';
  const current=(await pool.query('select coalesce(max(revision),0) as revision from dls_private.events')).rows[0].revision;
  return {enabled:true,...result.rows[0],errors:errors.rows,lastError,checkpoint,current};
 },async stop(){stopped=true;store?.listeners.delete(kickOnChange);clearTimeout(timer);clearInterval(interval);await running;},kick};
}
