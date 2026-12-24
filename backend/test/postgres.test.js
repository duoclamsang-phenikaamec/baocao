import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {PostgresStore} from '../src/db/postgres-store.js';
import {recordOps,catalogOp,upsertCell} from '../src/modules/domain.js';
import {dlsReport} from '../src/modules/reports.js';
const sqlUrl=new URL('../../supabase/migrations/20261224000100_dls_domain.sql',import.meta.url);
const shiftSqlUrl=new URL('../../supabase/migrations/20261224000300_dls_attendance_shifts.sql',import.meta.url);
test('PostgreSQL SQL domain persists transactions, participant constraints, metrics and conflict checks',async()=>{
 const db=new PGlite();await db.exec('create role anon;create role authenticated;');await db.exec(await fs.readFile(sqlUrl,'utf8'));await db.exec(await fs.readFile(shiftSqlUrl,'utf8'));
 let queue=Promise.resolve();const pool={query:async(...p)=>{await queue;return db.query(...p);},connect:async()=>{let release;const prev=queue;queue=new Promise(r=>release=r);await prev;return {query:(...p)=>db.query(...p),release};}};
 const store=new PostgresStore(pool);await store.init();
 const user={id:'test-user',role:'admin'};
 for(const [type,code] of [['pharmacist','DS1'],['ward','Khoa Nội'],['workType','Can thiệp DLS'],['interventionType','Liều dùng'],['outcome','Chấp nhận']])await store.transact(user.id,s=>catalogOp(s,'catalog',{type,code,label:code}));
 const input={date:'2026-12-21',participants:['DS1'],workType:'Can thiệp DLS',ward:'Khoa Nội',healthWorker:'Test',patientCode:'TEST',interventionType:['Liều dùng'],outcome:'Chấp nhận',detail:'Test'};
 const [first]=await store.transact(user.id,s=>recordOps(s,user,'intervention',[input]));
 const snapshot=await store.snapshot();assert.equal(snapshot.state.records[first.id].participants[0],'DS1');assert.equal(dlsReport(snapshot.state,'2026-12').total.tong,1);
 const update={...input,id:first.id,version:first.version};
 const result=await Promise.allSettled([store.transact(user.id,s=>recordOps(s,user,'intervention',[{...update,detail:'A'}])),store.transact(user.id,s=>recordOps(s,user,'intervention',[{...update,detail:'B'}]))]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);assert.equal(result.filter(x=>x.status==='rejected')[0].reason.status,409);
 await store.transact(user.id,s=>upsertCell(s,user,'attendance',{pharmacist:'DS1',date:'2026-12-21',value:.5,version:0}));
 const s=await store.snapshot();assert.equal(dlsReport(s.state,'2026-12').rows[0].gioLam,4);
 const audits=await store.audit();assert.equal(audits.length,8);
 assert.equal((await db.query('select count(*) as n from dls_private.record_participants')).rows[0].n,1);
 await db.close();
});

test('attendance migration preserves old days and independent consultation shifts',async()=>{
 const db=new PGlite();
 try{
  await db.exec('create role anon;create role authenticated;');await db.exec(await fs.readFile(sqlUrl,'utf8'));
  await db.query("insert into dls_private.catalog(id,category,code,label) values('ds','pharmacist','DS1','DS1')");
  for(const [id,day,value] of [['rest','2026-12-21',0],['half','2026-12-22',.5],['full','2026-12-23',1]])await db.query("insert into dls_private.attendance(id,pharmacist_code,business_date,value,version,updated_by,updated_at) values($1,'DS1',$2,$3,7,'seed','2026-12-24T00:00:00Z')",[id,day,value]);
  const migration=await fs.readFile(shiftSqlUrl,'utf8');await db.exec(migration);
  const read=async id=>(await db.query('select morning_status,afternoon_status,value::float8 as value,version,updated_by from dls_private.attendance where id=$1',[id])).rows[0];
  assert.deepEqual(await read('rest'),{morning_status:'off',afternoon_status:'off',value:0,version:7,updated_by:'seed'});
  assert.deepEqual(await read('half'),{morning_status:'work',afternoon_status:'off',value:.5,version:7,updated_by:'seed'});
  assert.deepEqual(await read('full'),{morning_status:'work',afternoon_status:'work',value:1,version:7,updated_by:'seed'});
  await db.query("update dls_private.attendance set morning_status='consultation' where id='full'");
  assert.equal((await read('full')).value,.5);
  await db.exec(migration);assert.equal((await read('full')).morning_status,'consultation');
  await assert.rejects(db.query("update dls_private.attendance set value=1 where id='full'"));
  await db.query("update dls_private.attendance set value=1 where id='half'");
  assert.equal((await read('half')).afternoon_status,'work');
  await db.query("insert into dls_private.attendance(id,pharmacist_code,business_date,value,version,updated_by) values('legacy','DS1','2026-12-24',0.5,1,'old')");
  assert.equal((await read('legacy')).morning_status,'work');
  await db.query("update dls_private.attendance set afternoon_status='consultation' where id='legacy'");
  assert.equal((await read('legacy')).value,.5);
  await assert.rejects(db.query("update dls_private.attendance set afternoon_status='invalid' where id='legacy'"));
 }finally{await db.close();}
});
