import {randomUUID} from 'node:crypto';
import {DomainError} from '../db/store.js';
import {TICKET_CATEGORIES,TICKET_PRIORITIES,TICKET_STATUSES,TICKET_MODULES,ticketTransitions,ticketCode} from '../../../shared/tickets.js';

const T='dls_private.support_tickets',E='dls_private.support_ticket_entries',A='dls_private.support_ticket_attachments';
const text=(v,max,label,required=true)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new DomainError('Vui lòng nhập '+label+' hợp lệ');return v.trim();};
const option=(v,items,label)=>{if(!Object.hasOwn(items,v))throw new DomainError(label+' không hợp lệ');return v;};
const idValue=v=>{const id=String(v);if(!/^[1-9]\d{0,14}$/.test(id))throw new DomainError('Không tìm thấy ticket',404);return id;};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const now=()=>new Date().toISOString();
const one=async(db,sql,args)=>(await db.query(sql,args)).rows[0];
const view=r=>({...r,id:String(r.id),code:ticketCode(r.id),version:Number(r.version)});
const eventView=r=>({...r,id:String(r.id),ticket_id:String(r.ticket_id),details:JSON.parse(r.details)});
const owns=(u,r)=>u.id===r.requester_id;
const allowed=(u,r)=>u.role==='admin'||owns(u,r);
const access=(u,r)=>{if(!r||!allowed(u,r))throw new DomainError('Không tìm thấy ticket',404);return r;};
const event=(db,id,u,kind,body,details,at)=>db.query(`insert into ${E}(ticket_id,actor_id,actor_name,kind,body,details,created_at) values($1,$2,$3,$4,$5,$6,$7)`,[id,u.id,u.name,kind,body,JSON.stringify(details),at]);
const find=(db,id,lock='')=>one(db,`select * from ${T} where id=$1${lock}`,[id]);
const touch=(db,id,at)=>db.query(`update ${T} set updated_at=$1,version=version+1 where id=$2`,[at,id]);
export class Tickets {
 constructor(db,accounts){this.db=db;this.accounts=accounts;this.listeners=new Set();}
 changed(row){for(const fn of this.listeners)try{fn({requesterId:row.requester_id});}catch{}}
 async list(u){
  const result=await this.db.query(`select * from ${T}${u.role==='admin'?'':' where requester_id=$1'} order by updated_at desc,id desc`,u.role==='admin'?[]:[u.id]);return result.rows.map(view);
 }
 async inbox(u){
  const r=await one(this.db,`select count(*) as n from ${T} where ${u.role==='admin'?"status='new' or (requester_id=$1 and status in ('waiting','resolved'))":"requester_id=$1 and status in ('waiting','resolved')"}`,[u.id]);return {count:Number(r.n)};
 }
 async agents(u){if(u.role!=='admin')throw new DomainError('Không có quyền xử lý',403);return (await this.accounts.list()).filter(x=>x.enabled&&x.role==='admin').map(({id,name})=>({id,name}));}
 async detail(u,id){
  id=idValue(id);const t=access(u,await find(this.db,id));
  const entries=(await this.db.query(`select * from ${E} where ticket_id=$1 order by id`,[id])).rows.map(eventView);
  const attachments=(await this.db.query(`select id,name,mime_type,uploader_id,created_at from ${A} where ticket_id=$1 order by created_at,id`,[id])).rows;
  return {...view(t),entries,attachments};
 }
 async create(u,o={}){
  const title=text(o.title,160,'tiêu đề'),description=text(o.description,10000,'mô tả'),category=option(o.category,TICKET_CATEGORIES,'Loại yêu cầu'),priority=option(o.priority,TICKET_PRIORITIES,'Mức độ ưu tiên');
  const module=text(o.module??'',150,'phân hệ',false);if(module&&!TICKET_MODULES.includes(module))throw new DomainError('Phân hệ không hợp lệ');
  const at=now();
  const row=await this.db.transaction(async db=>{
   const r=await one(db,`insert into ${T}(requester_id,requester_name,title,description,category,priority,module,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,[u.id,u.name,title,description,category,priority,module,at,at]);
   await event(db,r.id,u,'created','',{},at);return r;
  });this.changed(row);return view(row);
 }
 async comment(u,id,o={}){
  id=idValue(id);const body=text(o.body,10000,'nội dung phản hồi'),at=now();
  const row=await this.db.transaction(async db=>{
   const r=access(u,await find(db,id,this.db.lock));if(r.status==='closed')throw new DomainError('Hãy mở lại ticket trước khi phản hồi',409);
   await event(db,id,u,'comment',body,{},at);await touch(db,id,at);
   if(r.status==='waiting'&&owns(u,r)){await db.query(`update ${T} set status='in_progress' where id=$1`,[id]);await event(db,id,u,'updated','',{status:{from:'waiting',to:'in_progress'}},at);}
   return r;
  });this.changed(row);return this.detail(u,id);
 }
 async update(u,id,o={}){
  id=idValue(id);const isAdmin=u.role==='admin',at=now();
  if(!Number.isInteger(o.version)||o.version<1)throw new DomainError('Phiên bản ticket không hợp lệ');
  if(!isAdmin&&Object.keys(o).some(k=>!['version','status','note'].includes(k)))throw new DomainError('Bạn không có quyền phân công hoặc đổi mức ưu tiên',403);
  let assignee;
  if(isAdmin&&Object.hasOwn(o,'assignee_id')){
   if(o.assignee_id===null||o.assignee_id==='')assignee=null;
   else{if(!uuid(o.assignee_id))throw new DomainError('Người xử lý không hợp lệ');assignee=await this.accounts.findUser(o.assignee_id);if(!assignee?.enabled||assignee.role!=='admin')throw new DomainError('Người xử lý không hợp lệ');}
  }
  const row=await this.db.transaction(async db=>{
   const r=access(u,await find(db,id,this.db.lock));if(r.version!==o.version)throw new DomainError('Ticket vừa được cập nhật. Vui lòng thử lại.',409);
   const status=Object.hasOwn(o,'status')?option(o.status,TICKET_STATUSES,'Trạng thái'):r.status;
   if(status!==r.status&&!ticketTransitions(r.status,isAdmin,owns(u,r)).includes(status))throw new DomainError('Không thể chuyển sang trạng thái này',403);
   const priority=isAdmin&&Object.hasOwn(o,'priority')?option(o.priority,TICKET_PRIORITIES,'Mức độ ưu tiên'):r.priority;
   const category=isAdmin&&Object.hasOwn(o,'category')?option(o.category,TICKET_CATEGORIES,'Loại yêu cầu'):r.category;
   const assigneeId=assignee===undefined?r.assignee_id:assignee?.id||null,assigneeName=assignee===undefined?r.assignee_name:assignee?.name||'';
   const note=text(o.note??'',10000,'ghi chú',false),changes={};
   for(const [key,from,to] of [['status',r.status,status],['priority',r.priority,priority],['category',r.category,category],['assignee',r.assignee_name,assigneeName]])if(from!==to)changes[key]={from,to};
   if(r.assignee_id!==assigneeId&&!changes.assignee)changes.assignee={from:r.assignee_name,to:assigneeName};
   if(status==='resolved'&&r.status!=='resolved'&&!note)throw new DomainError('Vui lòng ghi kết quả xử lý trước khi giải quyết ticket');
   if(status==='in_progress'&&!isAdmin&&r.status!==status&&!note)throw new DomainError('Vui lòng nêu lý do mở lại ticket');
   if(!Object.keys(changes).length&&r.assignee_id===assigneeId&&!note)return r;
   await db.query(`update ${T} set status=$1,priority=$2,category=$3,assignee_id=$4,assignee_name=$5,updated_at=$6,version=version+1 where id=$7`,[status,priority,category,assigneeId,assigneeName,at,id]);
   await event(db,id,u,'updated',note,changes,at);return r;
  });this.changed(row);return this.detail(u,id);
 }
 async attachment(u,id,file,mime,name){
  id=idValue(id);if(!Buffer.isBuffer(file)||file.length<12||file.length>5*1024*1024)throw new DomainError('Ảnh không hợp lệ hoặc vượt quá 5 MB');
  const png=file.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpg=file[0]===255&&file[1]===216&&file[2]===255;
  if(!(mime==='image/png'&&png||mime==='image/jpeg'&&jpg))throw new DomainError('Chỉ hỗ trợ ảnh JPEG và PNG');
  const filename=text(name||'Ảnh minh chứng',180,'tên ảnh').replace(/[\\/\x00-\x1f]/g,'_'),aid=randomUUID(),at=now();
  const row=await this.db.transaction(async db=>{
   const r=access(u,await find(db,id,this.db.lock));if(r.status==='closed')throw new DomainError('Hãy mở lại ticket trước khi thêm ảnh',409);
   const count=await one(db,`select count(*) as n from ${A} where ticket_id=$1`,[id]);if(Number(count.n)>=10)throw new DomainError('Mỗi ticket tối đa 10 ảnh');
   await db.query(`insert into ${A}(id,ticket_id,uploader_id,name,mime_type,content,created_at) values($1,$2,$3,$4,$5,$6,$7)`,[aid,id,u.id,filename,mime,file,at]);
   await event(db,id,u,'attachment','',{attachmentId:aid,name:filename},at);await touch(db,id,at);return r;
  });this.changed(row);return {id:aid};
 }
 async file(u,id,aid){
  id=idValue(id);access(u,await find(this.db,id));if(!uuid(aid))throw new DomainError('Không tìm thấy ảnh',404);
  const file=await one(this.db,`select mime_type,content from ${A} where ticket_id=$1 and id=$2`,[id,aid]);if(!file)throw new DomainError('Không tìm thấy ảnh',404);return {...file,content:Buffer.from(file.content)};
 }
}
