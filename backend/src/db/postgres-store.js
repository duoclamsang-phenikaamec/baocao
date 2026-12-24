import {randomUUID} from 'node:crypto';
import {emptyState,DomainError} from './store.js';
import {attendanceShifts,attendanceValue} from '../../../shared/attendance.js';

const schema='dls_private';
const tableNames={records:'records',attendance:'attendance',metrics:'metrics',catalog:'catalog',criteria:'criteria',assignments:'assignments'};
const iso=v=>v instanceof Date?v.toISOString():String(v);
const parsedDay=v=>v==null?null:iso(v).slice(0,10);
const values=r=>r.rows;
async function readState(db,scope={}){
  const s=emptyState(),args=[],bind=v=>{args.push(v);return '$'+args.length;};
  const records=[],attendance=[],metrics=[];
  if(scope.metadataOnly){records.push('false');attendance.push('false');metrics.push('false');}
  if(scope.period){const p=bind(scope.period);records.push('r.period='+p);attendance.push("to_char(a.business_date,'YYYY-MM')="+p);metrics.push('m.period='+p);}
  if(scope.kind)records.push('r.kind='+bind(scope.kind));
  if(scope.recordIds){records.push('r.id=any('+bind(scope.recordIds)+'::text[])');}
  const where=clauses=>clauses.length?' where '+clauses.join(' and '):'';
  const result=await db.query(`select jsonb_build_object(
    'catalog',(select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) from dls_private.catalog c),
    'criteria',(select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) from dls_private.criteria c),
    'assignments',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from dls_private.assignments a),
    'records',(select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('participants',(select coalesce(jsonb_agg(p.pharmacist_code order by p.position),'[]'::jsonb) from dls_private.record_participants p where p.record_id=r.id))),'[]'::jsonb) from dls_private.records r${where(records)}),
    'attendance',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from dls_private.attendance a${where(attendance)}),
    'metrics',(select coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) from dls_private.metrics m${where(metrics)}) ) as data`,args);
  const d=result.rows[0].data;
  for(const r of d.catalog)s.catalog[r.id]={id:r.id,type:r.category,code:r.code,label:r.label,active:r.active,version:r.version};
  for(const r of d.criteria)s.criteria[r.id]={id:r.id,code:r.code,title:r.title,group:r.group_name,hint:r.hint,note:r.note,allowNA:r.allow_na,star:r.star,active:r.active,version:r.version};
  for(const r of d.assignments)s.assignments[r.id]={id:r.id,type:r.category,pharmacist:r.pharmacist_code,code:r.department_code,active:r.active,version:r.version};
  for(const r of d.records)s.records[r.id]={id:r.id,kind:r.kind,date:parsedDay(r.business_date),month:r.period,participants:r.participants,data:r.data,version:r.version,deleted:r.deleted,createdAt:iso(r.created_at),updatedAt:iso(r.updated_at),createdBy:r.created_by,updatedBy:r.updated_by};
  for(const r of d.attendance){const shifts=attendanceShifts({value:Number(r.value),morningStatus:r.morning_status,afternoonStatus:r.afternoon_status});s.attendance[r.id]={id:r.id,pharmacist:r.pharmacist_code,date:parsedDay(r.business_date),...shifts,value:attendanceValue(shifts),version:r.version,updatedBy:r.updated_by,updatedAt:iso(r.updated_at)};}
  for(const r of d.metrics)s.metrics[r.id]={id:r.id,kind:r.kind,month:r.period,code:r.department_code,value:r.value,version:r.version,updatedBy:r.updated_by,updatedAt:iso(r.updated_at)};
  return s;
}
async function revision(db){return Number((await db.query('select coalesce(max(revision),0) as n from dls_private.events')).rows[0].n);}
async function persist(db,{collection,id,value:v}){
  if(!Object.hasOwn(tableNames,collection))throw new DomainError('Loại dữ liệu không hợp lệ');
  if(v===null){await db.query('delete from '+schema+'.'+tableNames[collection]+' where id=$1',[id]);return;}
  switch(collection){
    case 'catalog':await db.query('insert into dls_private.catalog(id,category,code,label,active,version) values($1,$2,$3,$4,$5,$6) on conflict(id) do update set category=excluded.category,code=excluded.code,label=excluded.label,active=excluded.active,version=excluded.version',[id,v.type,v.code,v.label,v.active!==false,v.version]);break;
    case 'criteria':await db.query('insert into dls_private.criteria(id,code,title,group_name,hint,note,allow_na,star,active,version) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict(id) do update set code=excluded.code,title=excluded.title,group_name=excluded.group_name,hint=excluded.hint,note=excluded.note,allow_na=excluded.allow_na,star=excluded.star,active=excluded.active,version=excluded.version',[id,v.code,v.title,v.group||'',v.hint||'',v.note||'',!!v.allowNA,!!v.star,v.active!==false,v.version]);break;
    case 'assignments':await db.query('insert into dls_private.assignments(id,category,pharmacist_code,department_code,active,version) values($1,$2,$3,$4,$5,$6) on conflict(id) do update set category=excluded.category,pharmacist_code=excluded.pharmacist_code,department_code=excluded.department_code,active=excluded.active,version=excluded.version',[id,v.type,v.pharmacist,v.code,v.active!==false,v.version]);break;
    case 'records':{
      await db.query('insert into dls_private.records(id,kind,business_date,period,data,version,deleted,created_at,updated_at,created_by,updated_by) values($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11) on conflict(id) do update set kind=excluded.kind,business_date=excluded.business_date,period=excluded.period,data=excluded.data,version=excluded.version,deleted=excluded.deleted,updated_at=excluded.updated_at,updated_by=excluded.updated_by',[id,v.kind,v.date,v.month,JSON.stringify(v.data),v.version,!!v.deleted,v.createdAt,v.updatedAt,v.createdBy,v.updatedBy]);
      await db.query('delete from dls_private.record_participants where record_id=$1',[id]);
      for(let i=0;i<v.participants.length;i++)await db.query('insert into dls_private.record_participants(record_id,pharmacist_code,position) values($1,$2,$3)',[id,v.participants[i],i]);
      break;
    }
    case 'attendance':{
      const shifts=attendanceShifts(v);await db.query('insert into dls_private.attendance(id,pharmacist_code,business_date,value,version,updated_by,updated_at,morning_status,afternoon_status) values($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict(id) do update set value=excluded.value,version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at,morning_status=excluded.morning_status,afternoon_status=excluded.afternoon_status',[id,v.pharmacist,v.date,attendanceValue(shifts),v.version,v.updatedBy,v.updatedAt,shifts.morningStatus,shifts.afternoonStatus]);break;
    }
    case 'metrics':await db.query('insert into dls_private.metrics(id,kind,period,department_code,value,version,updated_by,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(id) do update set value=excluded.value,version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at',[id,v.kind,v.month,v.code,v.value,v.version,v.updatedBy,v.updatedAt]);break;
  }
}
export class PostgresStore {
  constructor(pool){this.pool=pool;this.listeners=new Set();this.revision=0;this.blocked=false;}
  async init(){this.revision=await revision(this.pool);}
  async snapshot(scope={}){const c=await this.pool.connect();try{await c.query('begin isolation level repeatable read read only');const state=await readState(c,scope),n=await revision(c);await c.query('commit');return {state,revision:n};}catch(e){await c.query('rollback').catch(()=>{});throw e;}finally{c.release();}}
  async transact(actor,fn,scope={}){const c=await this.pool.connect();let result,ops,n;
    try{await c.query('begin');await c.query('select pg_advisory_xact_lock(237823012)');const state=await readState(c,scope);({ops,result}=await fn(state,c));if(!ops.length){await c.query('commit');return result;}for(const op of ops)await persist(c,op);
      const e=await c.query('insert into dls_private.events(id,actor,operations) values($1,$2,$3::jsonb) returning revision',[randomUUID(),actor,JSON.stringify(ops)]);n=Number(e.rows[0].revision);await c.query('commit');
    }catch(e){await c.query('rollback').catch(()=>{});if(['23505','23503','23514'].includes(e.code))throw new DomainError('Dữ liệu không thỏa ràng buộc hoặc đã tồn tại',409);throw e;}finally{c.release();}
    this.revision=Math.max(this.revision,n);for(const listener of this.listeners){try{listener({type:'changed',revision:n,collections:[...new Set(ops.map(o=>o.collection))]});}catch{}}return result;
  }
  async audit(limit=200){return (await this.pool.query('select id,actor,created_at,operations from dls_private.events order by revision desc limit $1',[limit])).rows.map(r=>({id:r.id,at:iso(r.created_at),actor:r.actor,ops:r.operations}));}
  async checkRevision(){const n=await revision(this.pool);if(n>this.revision){this.revision=n;for(const listener of this.listeners){try{listener({type:'changed',revision:n,collections:['records','attendance','metrics','catalog','assignments','criteria']});}catch{}}}return n;}
}
