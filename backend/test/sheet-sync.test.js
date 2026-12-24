import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {layouts,projectJob} from '../src/modules/sheet-projection.js';
import {planTable} from '../src/modules/sheet-sink.js';
import {runSheetSync,sheetSyncConfig} from '../src/modules/sheet-sync.js';
import {postgresTestPool} from './pg-test-pool.js';

const mainId='main-spreadsheet-test-123456',outpatientId='outpatient-spreadsheet-test-123';
const settings={mainId,outpatientId};
const job=(collection,payload)=>({collection,entity_id:payload.id,payload});
const apply=(tab,rows,commands)=>{const next=rows.map(r=>[...r]);for(const p of planTable(tab,rows,commands).patches){if(!next[p.row])next[p.row]=[];next[p.row][p.col]=p.value;}return next;};

test('attendance updates legacy natural key, preserves unrelated rows and retains both shifts',()=>{
 const r=[layouts.CHAMCONG.headers,['2026-12-24','DS1','Cả ngày'],['24/12/2026','DS1','Nửa ngày'],['2026-12-24','DS2','Cả ngày']];
 const j=job('attendance',{id:'ds1day',date:'2026-12-24',pharmacist:'DS1',morningStatus:'consultation',afternoonStatus:'work'});
 const c=projectJob(j,settings).commands;
 const updated=apply('CHAMCONG',r,c);assert.deepEqual(updated[0],['Ngay','MaNS','TrangThai','CaSang','CaChieu']);
 assert.deepEqual(updated[1].slice(0,3),['','','']);assert.deepEqual(updated[2].slice(0,5),['2026-12-24','DS1','Nửa ngày','Tư vấn','Làm việc']);assert.deepEqual(updated[3],r[3]);
 assert.equal(planTable('CHAMCONG',updated,c).patches.length,0);
 const off=projectJob(job('attendance',{...j.payload,morningStatus:'off',afternoonStatus:'off'}),settings).commands;
 const deleted=apply('CHAMCONG',updated,off);assert.equal(deleted[2][1],'');assert.deepEqual(deleted[3],r[3]);
});

test('record update matches archived ID without replacing original extra columns, retry does not duplicate',()=>{
 const header=[...layouts.RADON_NGOAITRU.headers,'Formula'],old=['old-legacy','2026-12','2026-12-04','DS1','Nội','Dr','Patient','Old','DRP','Drug','old','ref','=1+1'];
 const j=job('records',{id:'sql-record',kind:'prescription',month:'2026-12',participants:['DS1'],data:{specialty:'Nội',doctor:'Dr',patientName:'Patient',patientCode:'New',drp:'DRP',drug:'Drug',detail:'updated',reference:'ref'}});
 const c=projectJob(j,{...settings,archive:{sheet_name:'RADON_NGOAITRU',payload:['old-legacy']}}).commands;
 const r=apply('RADON_NGOAITRU',[header,old],c);assert.equal(r.length,2);assert.equal(r[1][0],'old-legacy');assert.equal(r[1][2],'2026-12-04');assert.equal(r[1][7],'New');assert.equal(r[1][12],'=1+1');assert.equal(planTable('RADON_NGOAITRU',r,c).patches.length,0);
 const wrong=[['Wrong'],old];assert.throws(()=>planTable('RADON_NGOAITRU',wrong,c),{code:'HEADER_MISMATCH_RADON_NGOAITRU'});
 const deleted=projectJob({...j,payload:{...j.payload,deleted:true}},{...settings,archive:{sheet_name:'RADON_NGOAITRU',payload:['old-legacy']}}).commands;assert.equal(apply('RADON_NGOAITRU',r,deleted)[1][0],'');
});

test('outpatient routes to its configured file, checklist detail rows replace by id',()=>{
 const move=projectJob({collection:'records',payload:{id:'id',kind:'intervention',participants:['DS1'],date:'2026-12-24',data:{workType:'Thông tin thuốc ngoại trú'}},last_destination:{tab:'CANTHIEP_DSLS',spreadsheetId:mainId}},settings);
 assert.equal(move.destination.spreadsheetId,outpatientId);assert.equal(move.commands[1].remove,true);
 const r=projectJob(job('records',{id:'check',kind:'checklist',date:'2026-12-24',month:'2026-12',participants:['DS1'],data:{results:[{code:'1',status:'ĐẠT',note:'',images:[]}]}}),settings);
 const existing=[layouts.TUTRUC_CHITIET.headers,['check','1','KHÔNG ĐẠT','old','drive-id'],['check','2','ĐẠT','',''],['other','2','ĐẠT','','']];
 const result=apply('TUTRUC_CHITIET',existing,[r.commands[1]]);assert.equal(result[1][2],'ĐẠT');assert.equal(result[1][4],'drive-id');assert.equal(result[2][0],'');assert.equal(result[3][0],'other');
});

test('durable checkpoint coalesces writes, catches up after failure and retries idempotently',async()=>{
 const pool=await postgresTestPool(),config={enabled:true,mainId,outpatientId,targetKey:'test'};
 const tables=new Map(),sink={async apply(id,commands){for(const tab of new Set(commands.map(c=>c.tab))){const key=id+'|'+tab,rows=tables.get(key)||[layouts[tab].headers];tables.set(key,apply(tab,rows,commands.filter(c=>c.tab===tab)));}if(fail)throw Object.assign(Error('temporary'),{code:503});}};
 let fail=true;
 const append=async(actor,ops)=>pool.query('insert into dls_private.events(id,actor,operations) values($1,$2,$3::jsonb)',[randomUUID(),actor,JSON.stringify(ops)]);
 const event=value=>({collection:'attendance',id:'ds1day',value:{id:'ds1day',pharmacist:'DS1',date:'2026-12-24',morningStatus:'work',afternoonStatus:value}});
 try{
  await append('legacy-migration',[event('consultation')]);await append('account',[event('off')]);await append('account',[event('work')]);
  const first=await runSheetSync(pool,config,sink);assert.equal(first.processed,1);assert.equal(first.synced,0);
  const status=(await pool.query('select status,attempts,last_error from dls_private.sheet_sync_jobs')).rows[0];assert.equal(status.status,'pending');assert.equal(status.attempts,1);
  fail=false;await pool.query('update dls_private.sheet_sync_jobs set next_attempt_at=now()');
  const second=await runSheetSync(pool,config,sink);assert.equal(second.synced,1);
  const rows=tables.get(mainId+'|CHAMCONG');assert.equal(rows.length,2);assert.equal(rows[1][2],'Cả ngày');
  assert.equal((await runSheetSync(pool,config,sink)).processed,0);
  await append('account',[event('consultation')]);assert.equal((await runSheetSync(pool,config,sink)).synced,1);
  assert.equal(tables.get(mainId+'|CHAMCONG')[1][2],'Nửa ngày');assert.equal(tables.get(mainId+'|CHAMCONG').length,2);
  assert.equal(sheetSyncConfig({GOOGLE_SHEET_SYNC_ENABLED:'true'}).enabled,false);
 }finally{await pool.end();}
});

test('production uses the existing legacy sheet destinations without fallback to the main file',()=>{
 const config=sheetSyncConfig({NODE_ENV:'production',GOOGLE_SERVICE_ACCOUNT_JSON:'{}'});
 assert.equal(config.enabled,true);
 assert.equal(config.mainId,'1VSEtSGog0VTBZ_1ywukNQnCSFAhuDtA2-FqCwhqMTeU');
 assert.equal(config.outpatientId,'1J48CKXeitKqM-O-UIQ9O2s6IPnM3mqZGRz9tKnRQ_Js');
 assert.equal(sheetSyncConfig({NODE_ENV:'production'}).enabled,false);
 assert.equal(sheetSyncConfig({NODE_ENV:'production',GOOGLE_SERVICE_ACCOUNT_JSON:'{}',GOOGLE_SHEET_SYNC_ENABLED:'false'}).enabled,false);
 const custom=sheetSyncConfig({GOOGLE_SHEET_SYNC_ENABLED:'true',GOOGLE_SERVICE_ACCOUNT_JSON:'{}',GOOGLE_EXPORT_SHEET_ID:mainId});
 assert.equal(custom.outpatientId,null);
 assert.equal(sheetSyncConfig({GOOGLE_SHEET_SYNC_ENABLED:'true',GOOGLE_SERVICE_ACCOUNT_JSON:'{}',GOOGLE_EXPORT_SHEET_ID:mainId,GOOGLE_OUTPATIENT_SHEET_ID:mainId}).enabled,false);
 const p=projectJob(job('records',{id:'x',kind:'intervention',data:{workType:'Thông tin thuốc ngoại trú'}}),{mainId});
 assert.equal(p.destination.spreadsheetId,null);
});

test('all legacy record destinations preserve the tab names and cross-review weekly format',()=>{
 const common={id:'record',date:'2027-01-01',month:'2027-01',participants:['DS1'],createdAt:'2027-01-01T00:00:00Z'};
 for(const [kind,data,tab] of [
  ['intervention',{workType:'Can thiệp DLS'},'CANTHIEP_DSLS'],
  ['intervention',{workType:'Thông tin thuốc ngoại trú'},'TTTHUOC_NGOAITRU'],
  ['activity',{},'HOATDONG_DSLS'],
  ['prescription',{},'RADON_NGOAITRU'],
  ['counseling',{},'TUVAN_NGOAITRU'],
  ['crossReview',{},'RASOAT_CHEO'],
  ['checklist',{results:[]},'TUTRUC_PHIEU']
 ]){
  const result=projectJob(job('records',{...common,kind,data}),settings);
  assert.equal(result.destination.tab,tab);
  assert.equal(result.destination.spreadsheetId,tab==='TTTHUOC_NGOAITRU'?outpatientId:mainId);
  assert.doesNotThrow(()=>planTable(tab,[layouts[tab].headers],[result.commands[0]]));
 }
 const result=projectJob(job('records',{...common,kind:'crossReview',data:{endDate:'2027-01-03',details:[{patientName:'BN',patientCode:'001',detail:'Dòng 1\nDòng 2'},{}]}}),settings);
 const row=result.commands[0].values;
 assert.equal(row.Tuan,'2026-W53');assert.equal(row.DenNgay,'2027-01-03');
 assert.equal(row.ChiTiet,'BN - 001 - Dòng 1; Dòng 2');
 assert.deepEqual(JSON.parse(row.ChiTietJSON),[{TenBN:'BN',MaBN:'001',NoiDung:'Dòng 1\nDòng 2'}]);
});
