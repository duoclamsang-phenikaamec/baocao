import {randomUUID} from 'node:crypto';
import {DomainError,compound} from '../db/store.js';
import {attendanceStatuses,attendanceShifts,attendanceValue} from '../../../shared/attendance.js';
import {CHECKLIST_VERSION,CHECKLIST_CRITERIA,CHECKLIST_STATUSES,LEGACY_CHECKLIST_STATUSES,isCurrentChecklist,correctiveRows} from '../../../shared/checklist-template.js';
import {canCreateRecord,canEditRecord,canEditAttendance,canEditMetric} from '../../../shared/permissions.js';
export const kinds=['intervention','activity','crossReview','prescription','counseling','checklist'];
export const catalogTypes=['pharmacist','ward','specialty','workType','interventionType','classification','drugInfo','outcome'];
export const interventions=['Can thiệp DLS','Hội chẩn DLS','Thông tin thuốc','Thông tin thuốc ngoại trú'];
export const excludedActivity=['Pha chế/Hỗ trợ pha chế','Tư vấn DLS ngoại trú'];
export const statuses=LEGACY_CHECKLIST_STATUSES;
export const str=(v,max=20000)=>{if(v==null)return '';if(typeof v!=='string'||v.length>max)throw new DomainError('Giá trị văn bản không hợp lệ');return v.trim();};
export function required(v,label){if(!v)throw new DomainError('Vui lòng nhập '+label);return v;}
export function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new DomainError('Ngày không hợp lệ');return v;}
export function month(v){if(typeof v!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))throw new DomainError('Tháng không hợp lệ');return v;}
export function num(v,max=100000000,integer=false){if(v===''||v==null||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>max||(integer&&!Number.isInteger(Number(v))))throw new DomainError('Số liệu không hợp lệ');return Number(v);}
export function list(v){return [...new Set((Array.isArray(v)?v:[]).map(x=>str(x,200)).filter(Boolean))];}
export function validCatalog(s,type,value){if(!Object.values(s.catalog).some(c=>c.type===type&&c.code===value&&c.active!==false))throw new DomainError('Danh mục không hợp lệ: '+type);return value;}
function choice(s,type,v,optional=false){return optional&&!v?'':validCatalog(s,type,required(str(v,200),type));}
function multi(s,type,v){return list(v).map(x=>validCatalog(s,type,x));}
function names(o,keys){return Object.fromEntries(keys.map(k=>[k,str(o[k])]));}
export function validateRecord(s,kind,o,old,{legacyImport=false}={}){
  if(!kinds.includes(kind)||!o||typeof o!=='object')throw new DomainError('Loại bản ghi không hợp lệ');
  const day=kind==='prescription'?null:date(o.date);
  const period=kind==='prescription'?month(o.month):day.slice(0,7);
  let participants=multi(s,'pharmacist',o.participants);required(participants.length,'dược sĩ');
  if(!['intervention','activity'].includes(kind)&&participants.length!==1)throw new DomainError('Chỉ chọn một dược sĩ');
  let data={};
  if(kind==='intervention'){
    const workType=choice(s,'workType',o.workType);if(!interventions.includes(workType))throw new DomainError('Loại can thiệp không hợp lệ');
    data={workType,ward:choice(s,'ward',o.ward,true),...names(o,['healthWorker','patientName','patientCode','drug','detail']),interventionType:multi(s,'interventionType',o.interventionType),classification:choice(s,'classification',o.classification,true),outcome:choice(s,'outcome',o.outcome,true),drugInfo:multi(s,'drugInfo',o.drugInfo)};
    if(interventions.slice(0,2).includes(workType)){required(data.interventionType.length,'loại can thiệp/hội chẩn');required(data.detail,'nội dung');required(data.outcome,'kết quả');}else{data.interventionType=[];data.outcome='';}
    if(workType==='Can thiệp DLS'){required(data.healthWorker,'nhân viên y tế');required(data.patientCode,'mã bệnh nhân');}else data.classification='';
    if(workType==='Thông tin thuốc')required(data.drugInfo.length,'loại thông tin thuốc');
    if(interventions.slice(0,2).includes(workType))data.drugInfo=[];
  }else if(kind==='activity'){
    const workType=choice(s,'workType',o.workType);if(interventions.includes(workType))throw new DomainError('Dùng màn Can thiệp');
    const wards=multi(s,'ward',o.wards);if(!excludedActivity.includes(workType))required(wards.length,'khoa');
    data={workType,wards,start:str(o.start,10),hours:o.hours===''||o.hours==null?0:num(o.hours,24),detail:str(o.detail)};
    if(data.start&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.start))throw new DomainError('Giờ bắt đầu không hợp lệ');
  }else if(kind==='crossReview'){
    data={endDate:date(o.endDate),reviewed:choice(s,'pharmacist',o.reviewed),ward:choice(s,'ward',o.ward),patientCount:num(o.patientCount,1000000,true),issueCount:num(o.issueCount,1000000,true),details:(Array.isArray(o.details)?o.details:[]).slice(0,500).map(r=>names(r,['patientName','patientCode','detail']))};
    if(data.reviewed===participants[0])throw new DomainError('Hai dược sĩ phải khác nhau');if(data.endDate<day||data.endDate.slice(0,7)!==period)throw new DomainError('Khoảng rà soát phải trong cùng tháng và có thứ tự hợp lệ');
  }else if(kind==='prescription'){
    data={specialty:choice(s,'specialty',o.specialty,true),...names(o,['doctor','patientName','patientCode','drug','detail','reference']),drp:choice(s,'classification',o.drp,true)};required(data.patientCode,'mã bệnh nhân');
  }else if(kind==='counseling'){
    data={...names(o,['patientName','patientCode','detail']),drugInfo:choice(s,'drugInfo',o.drugInfo,true)};required(data.patientName||data.patientCode||data.detail,'thông tin tư vấn');
  }else{
    const current=old?isCurrentChecklist(old.data):!legacyImport;
    data={ward:choice(s,'ward',o.ward),...names(o,['nurse','departmentHead','pharmacyHead','start','end','remarks','recommendations'])};
    if(current){
      if(o.templateVersion&&o.templateVersion!==CHECKLIST_VERSION)throw new DomainError('Phiên bản bảng kiểm đã thay đổi. Vui lòng làm mới trang.',409);
      data.templateVersion=CHECKLIST_VERSION;data.area=required(str(o.area,2000),'khu vực/tủ được kiểm tra');
      for(const k of ['start','end'])if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(data[k]))throw new DomainError('Vui lòng nhập giờ kiểm tra hợp lệ');
      data.remarks='';data.recommendations='';
    }
    const criteria=current?(old?.data?.results?.map(x=>({id:x.id,code:x.code,title:x.title,group:x.group,reference:x.reference,allowNA:x.allowNA,star:x.star}))||CHECKLIST_CRITERIA):(old?old.data.results:Object.values(s.criteria).filter(x=>x.active!==false)).map(x=>({id:x.id,code:x.code,title:x.title,group:x.group,allowNA:x.allowNA,star:x.star,hint:x.hint,criterionNote:x.criterionNote}));
    const validStatuses=current?CHECKLIST_STATUSES:statuses;
    required(criteria.length,'danh mục tiêu chí');
    if(!Array.isArray(o.results)||o.results.length!==criteria.length||new Set(o.results.map(x=>x.id)).size!==criteria.length)throw new DomainError('Cần đánh giá đầy đủ '+criteria.length+' tiêu chí');
    data.results=criteria.map(c=>{
      const r=o.results.find(x=>x.id===c.id);
      if(!r||!validStatuses.includes(r.status)||r.status===validStatuses[2]&&!c.allowNA)throw new DomainError('Kết quả tiêu chí không hợp lệ: '+c.code);
      const note=str(r.note);if(r.status===validStatuses[1]||!current&&r.status===validStatuses[2])required(note,'ghi chú tiêu chí '+c.code);
      const images=list(r.images);if(images.length>12||images.some(i=>!/^[-a-f0-9]{36}\.(jpg|png)$/.test(i)))throw new DomainError('Ảnh không hợp lệ');
      return {...c,criterionNote:c.criterionNote??c.note??'',status:r.status,note,images};
    });
    if(current){
      const actions=o.correctiveActions??[];
      if(!Array.isArray(actions)||actions.length>criteria.length||new Set(actions.map(a=>a?.criterionId)).size!==actions.length||actions.some(a=>!a||!data.results.some(c=>c.id===a.criterionId&&c.status===CHECKLIST_STATUSES[1])))throw new DomainError('Danh sách biện pháp khắc phục không hợp lệ');
      data.correctiveActions=correctiveRows(data.results,actions).map(a=>({...a,measure:str(a.measure),responsible:str(a.responsible,500),deadline:a.deadline?date(a.deadline):''}));
    }

  }
  return {kind,date:day,month:period,participants,data};
}
export function recordOps(s,user,kind,inputs){
  if(!canCreateRecord(user))throw new DomainError('Bạn không có quyền ghi dữ liệu',403);
  if(!Array.isArray(inputs)||!inputs.length||inputs.length>500)throw new DomainError('Lô dữ liệu không hợp lệ');
  const now=new Date().toISOString(),records=[];
  for(const o of inputs){
    const id=o.id||randomUUID(),old=s.records[id];
    if(o.id&&(!old||old.kind!==kind||old.deleted))throw new DomainError('Không tìm thấy bản ghi',404);
    if(old&&!canEditRecord(user,old)||user.role!=='admin'&&(!Array.isArray(o.participants)||!o.participants.includes(user.pharmacist)))throw new DomainError('Bạn chỉ được chỉnh sửa dữ liệu của mình',403);
    if(old&&o.version!==old.version)throw new DomainError('Bản ghi vừa được người khác thay đổi. Hãy tải lại trước khi sửa.',409);
    const row={...validateRecord(s,kind,o,old),id,version:(old?.version||0)+1,createdAt:old?.createdAt||now,createdBy:old?.createdBy||user.id,updatedAt:now,updatedBy:user.id};
    records.push(row);
  }
  if(new Set(records.map(r=>r.id)).size!==records.length)throw new DomainError('Trùng ID bản ghi');
  return {ops:records.map(value=>({collection:'records',id:value.id,value})),result:records};
}
export function removeRecord(s,user,id,version){
  const r=s.records[id];if(!r||r.deleted)throw new DomainError('Không tìm thấy bản ghi',404);if(!canEditRecord(user,r))throw new DomainError('Bạn chỉ được chỉnh sửa dữ liệu của mình',403);if(r.version!==version)throw new DomainError('Bản ghi đã thay đổi',409);
  const value={...r,deleted:true,version:r.version+1,updatedBy:user.id,updatedAt:new Date().toISOString()};
  return {ops:[{collection:'records',id,value}],result:{ok:true}};
}
export function upsertCell(s,user,kind,o){
  let collection,id,value;
  if(kind==='attendance'){
    collection='attendance';const pharmacist=choice(s,'pharmacist',o.pharmacist),day=date(o.date);id=compound(pharmacist,day);if(!canEditAttendance(user,pharmacist))throw new DomainError('Bạn chỉ được chấm công của mình',403);
    let shifts=attendanceShifts(s.attendance[id]);
    if(o.shift!==undefined||o.status!==undefined){
      if(!['morning','afternoon'].includes(o.shift)||!attendanceStatuses.includes(o.status))throw new DomainError('Ca hoặc trạng thái chấm công không hợp lệ');
      shifts[o.shift==='morning'?'morningStatus':'afternoonStatus']=o.status;
    }else{
      const legacyValue=num(o.value,1);if(![0,.5,1].includes(legacyValue))throw new DomainError('Công không hợp lệ');
      if(Object.values(shifts).includes('consultation'))throw new DomainError('Dữ liệu có ca tư vấn. Vui lòng tải lại giao diện chấm công.',409);
      shifts=attendanceShifts({value:legacyValue});
    }
    value={pharmacist,date:day,...shifts,value:attendanceValue(shifts)};
  }
  else if(['patients','prescriptions'].includes(kind)){collection='metrics';const period=month(o.month),code=choice(s,kind==='patients'?'ward':'specialty',o.code);id=compound(kind,period,code);if(!canEditMetric(user,kind,code,s.assignments))throw new DomainError('Bạn không được phân công khoa/chuyên khoa này',403);value={kind,month:period,code,value:num(o.value,100000000,true)};}
  else throw new DomainError('Không hợp lệ');
  const old=s[collection][id];if((old?.version||0)!==o.version)throw new DomainError('Ô dữ liệu vừa bị thay đổi. Vui lòng tải lại.',409);
  value={...value,id,version:(old?.version||0)+1,updatedBy:user.id,updatedAt:new Date().toISOString()};return {ops:[{collection,id,value}],result:value};
}
export function catalogOp(s,collection,o){
  let id=o.id||randomUUID(),old=s[collection][id],value;
  if(o.id&&(!old||old.version!==o.version))throw new DomainError('Danh mục đã thay đổi',409);
  if(collection==='catalog'){
    const type=required(str(o.type),'loại'),code=required(str(o.code,200),'mã'),label=required(str(o.label,500),'tên');
    if(!catalogTypes.includes(type))throw new DomainError('Loại danh mục không hợp lệ');
    if(old&&(old.type!==type||old.code!==code))throw new DomainError('Không đổi mã đã sử dụng; hãy tạo mục mới');
    if(Object.values(s.catalog).some(c=>c.type===type&&c.code===code&&c.id!==id))throw new DomainError('Mã đã tồn tại',409);
    value={type,code,label};
  }else if(collection==='criteria'){
    const code=required(str(o.code,100),'mã tiêu chí'),title=required(str(o.title),'nội dung');
    if(Object.values(s.criteria).some(c=>c.code===code&&c.id!==id))throw new DomainError('Mã tiêu chí đã tồn tại',409);
    value={code,title,group:str(o.group),hint:str(o.hint),note:str(o.note),allowNA:!!o.allowNA,star:!!o.star};
  }else if(collection==='assignments'){
    const type=o.type;if(!['ward','specialty'].includes(type))throw new DomainError('Loại phân công không hợp lệ');
    const pharmacist=choice(s,'pharmacist',o.pharmacist),code=choice(s,type,o.code);
    id=compound(type,pharmacist,code);old=s.assignments[id];if((old?.version||0)!==(o.version||0))throw new DomainError('Phân công đã thay đổi',409);
    value={type,pharmacist,code};
  }else throw new DomainError('Không hợp lệ');
  value={...value,id,active:o.active!==false,version:(old?.version||0)+1};return {ops:[{collection,id,value}],result:value};
}
