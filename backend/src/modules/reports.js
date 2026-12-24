import {excludedActivity,statuses} from './domain.js';
import {attendanceShifts,attendanceValue} from '../../../shared/attendance.js';
export const percent=(n,d)=>d>0?Math.round(n/d*1000)/10:null;
export const round=n=>Math.round(n*100)/100;
export function dlsReport(state,month=''){
  const rows=new Map(),catalog=Object.values(state.catalog),records=Object.values(state.records).filter(x=>!x.deleted&&(!month||x.month===month));
  const assignments=Object.values(state.assignments).filter(x=>x.active!==false),metrics=Object.values(state.metrics).filter(x=>!month||x.month===month);
  const get=id=>{if(!rows.has(id))rows.set(id,{id,name:catalog.find(x=>x.type==='pharmacist'&&x.code===id)?.label||id,canThiep:0,hoiChan:0,ttThuoc:0,gioDiKhoa:0,gioLamGoc:0,gioTru:0,soNgayLam:0,soHuy:0,soDRP:0,soLuotBN:0,soDonRa:0,rscSoBN:0,rscSoVanDe:0,tuVan:0,ckDon:[]});return rows.get(id);};
  catalog.filter(c=>c.type==='pharmacist').forEach(c=>get(c.code));
  const workedByMonth=new Map(),consultationByDay=new Map(),consultationActivities=new Map();
  for(const a of Object.values(state.attendance)){
    if(month&&!a.date.startsWith(month))continue;
    const shifts=attendanceShifts(a),value=attendanceValue(shifts),consultations=Object.values(shifts).filter(x=>x==='consultation').length;
    if(consultations)consultationByDay.set(JSON.stringify([a.pharmacist,a.date]),consultations*4);
    const day=new Date(a.date+'T00:00:00Z').getUTCDay();if(day===0||day===6)continue;
    const r=get(a.pharmacist);r.gioLamGoc+=value*8;r.soNgayLam+=value;
    const key=JSON.stringify([a.pharmacist,a.date.slice(0,7)]);workedByMonth.set(key,(workedByMonth.get(key)||0)+value);
  }
  for(const r of records){
    const d=r.data;
    for(const id of r.participants){const s=get(id);
      if(r.kind==='intervention'){if(d.workType==='Can thiệp DLS')s.canThiep++;else if(d.workType==='Hội chẩn DLS')s.hoiChan++;else if(d.workType.startsWith('Thông tin thuốc'))s.ttThuoc++;}
      if(r.kind==='activity'){if(d.workType==='Tư vấn DLS ngoại trú'){const k=JSON.stringify([id,r.date]);consultationActivities.set(k,(consultationActivities.get(k)||0)+d.hours);}else if(excludedActivity.includes(d.workType))s.gioTru+=d.hours;else if(!d.wards.includes('Khoa Dược')&&d.wards.length)s.gioDiKhoa+=d.hours;}
      if(r.kind==='prescription')s.soDRP++;
      if(r.kind==='crossReview'){s.rscSoBN+=d.patientCount;s.rscSoVanDe+=d.issueCount;}
      if(r.kind==='counseling')s.tuVan++;
    }
    if(r.kind==='activity'&&['Huỷ thuốc','Hủy thuốc'].includes(d.workType)&&!d.wards.includes('Khoa Dược'))get(r.participants[0]).soHuy++;
  }
  for(const [key,hours] of consultationActivities){const [id]=JSON.parse(key);get(id).gioTru+=Math.max(0,hours-(consultationByDay.get(key)||0));}
  for(const s of rows.values()){
    const a=assignments.filter(a=>a.pharmacist===s.id),wards=new Set(a.filter(x=>x.type==='ward').map(x=>x.code)),specialties=new Set(a.filter(x=>x.type==='specialty').map(x=>x.code));
    for(const m of metrics){if(m.kind==='patients'&&wards.has(m.code))s.soLuotBN+=m.value*(workedByMonth.get(JSON.stringify([s.id,m.month]))||0);if(m.kind==='prescriptions'&&specialties.has(m.code)){s.soDonRa+=m.value;s.ckDon.push({key:JSON.stringify([m.month,m.code]),code:m.code,don:m.value});}}
    s.tong=s.canThiep+s.hoiChan+s.ttThuoc;s.gioLam=Math.max(0,round(s.gioLamGoc-s.gioTru));s.gioDiKhoa=round(s.gioDiKhoa);
    s.tyLe=percent(s.gioDiKhoa,s.gioLam);s.tyLeCanThiep=percent(s.tong,s.soLuotBN);s.tyLeDRP=percent(s.soDRP,s.soDonRa);s.rscTyLe=percent(s.rscSoVanDe,s.rscSoBN);
  }
  const result=[...rows.values()].sort((a,b)=>b.tong-a.tong||a.name.localeCompare(b.name,'vi'));
  const total={id:'total',name:'Tổng cộng'};for(const k of ['canThiep','hoiChan','ttThuoc','tong','gioDiKhoa','gioLam','gioLamGoc','gioTru','soLuotBN','soDRP','soHuy','rscSoBN','rscSoVanDe','tuVan'])total[k]=round(result.reduce((n,r)=>n+r[k],0));
  total.soDonRa=[...new Map(result.flatMap(r=>r.ckDon).map(c=>[c.key,c.don])).values()].reduce((a,b)=>a+b,0);
  total.tyLe=percent(total.gioDiKhoa,total.gioLam);total.tyLeCanThiep=percent(total.tong,total.soLuotBN);total.tyLeDRP=percent(result.filter(r=>r.soDonRa>0).reduce((n,r)=>n+r.soDRP,0),total.soDonRa);total.rscTyLe=percent(total.rscSoVanDe,total.rscSoBN);
  return {rows:result,total};
}
export function checklistSummary(r){const d=r.data.results;const pass=d.filter(x=>x.status===statuses[0]).length,fail=d.filter(x=>x.status===statuses[1]).length,na=d.length-pass-fail;return {pass,fail,na,rate:percent(pass,pass+fail)};}
export function checklistReport(state,month='',ward=''){
  const rows=Object.values(state.records).filter(r=>r.kind==='checklist'&&!r.deleted&&(!month||r.month===month)&&(!ward||r.data.ward===ward)).map(r=>({...r,summary:checklistSummary(r)})).sort((a,b)=>(a.summary.rate??999)-(b.summary.rate??999));
  const map=new Map();for(const r of rows)for(const c of r.data.results.filter(x=>x.status===statuses[1])){if(!map.has(c.id))map.set(c.id,{id:c.id,code:c.code,title:c.title,count:0,wards:[]});const x=map.get(c.id);x.count++;x.wards=[...new Set([...x.wards,r.data.ward])];}
  const rated=rows.filter(r=>r.summary.rate!==null);return {rows,frequency:[...map.values()].sort((a,b)=>b.count-a.count),total:{forms:rows.length,wards:new Set(rows.map(r=>r.data.ward)).size,average:rated.length?round(rated.reduce((n,r)=>n+r.summary.rate,0)/rated.length):null}};
}
