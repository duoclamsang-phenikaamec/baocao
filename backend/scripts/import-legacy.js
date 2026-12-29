import ExcelJS from 'exceljs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {GoogleJournal,compound} from '../src/db/store.js';
import {importTarget} from './import-target.js';
import {validateRecord,date,month,num,statuses} from '../src/modules/domain.js';
const mode=process.env.DATA_PROVIDER||'google',apply=process.argv.includes('--apply'),file=process.argv.slice(2).find(x=>!x.startsWith('--')),dir=process.env.DATA_DIR||path.resolve('data');
const {journal,store,close}=await importTarget({mode,dir,file});
try {
const sheets={},txt=v=>String(v??'').trim();
const sourceNames=['CANTHIEP_DSLS','TTTHUOC_NGOAITRU','HOATDONG_DSLS','CHAMCONG','SO_BN_KHOA','SO_DON_NGOAITRU','RADON_NGOAITRU','TUTRUC_PHIEU','TUTRUC_CHITIET',process.env.LEGACY_CROSS_REVIEW_TAB||'RASOAT_CHEO',process.env.LEGACY_COUNSELING_TAB||'TUVAN_NGOAITRU'];
if(file){const wb=new ExcelJS.Workbook();await wb.xlsx.readFile(file);for(const name of sourceNames){const sh=wb.getWorksheet(name);if(!sh)continue;sheets[name]=[];sh.eachRow({includeEmpty:true},r=>sheets[name].push(Array.from({length:sh.columnCount},(_,i)=>{const c=r.getCell(i+1);return c.value instanceof Date?c.value.toISOString().slice(0,10):c.text;})));}}
else if(mode==='google'){
  const m=await journal.request('?fields=sheets.properties.title');for(const name of sourceNames){if(!m.sheets.some(s=>s.properties.title===name))continue;sheets[name]=(await journal.request('/values/'+encodeURIComponent("'"+name.replaceAll("'","''")+"'")+'?valueRenderOption=FORMATTED_VALUE')).values||[];}
  if(process.env.LEGACY_OUTPATIENT_SHEET_ID){const ext=new GoogleJournal({sheetId:process.env.LEGACY_OUTPATIENT_SHEET_ID,credentials:process.env.GOOGLE_APPLICATION_CREDENTIALS});sheets.TTTHUOC_NGOAITRU=(await ext.request('/values/TTTHUOC_NGOAITRU?valueRenderOption=FORMATTED_VALUE')).values||[];}
}else throw Error('Provide an XLSX file');
const rows=name=>{const data=sheets[name]||[];const header=data[0]||[];return data.slice(1).map((row,i)=>({...Object.fromEntries(header.map((h,j)=>[txt(h).toLowerCase(),txt(row[j])])),_row:i+2})).filter(r=>Object.entries(r).some(([k,v])=>k!=='_row'&&v));};
const ymd=v=>{v=txt(v);if(/^\d{4}-\d{1,2}-\d{1,2}/.test(v)){const [y,m,d]=v.slice(0,10).split('-');return date(y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));}const x=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(x)return date(x[3]+'-'+x[2].padStart(2,'0')+'-'+x[1].padStart(2,'0'));throw Error('Invalid date');};
const ym=v=>{v=txt(v);if(/^\d{4}-\d{1,2}/.test(v)){const [y,m]=v.split('-');return month(y+'-'+m.padStart(2,'0'));}const x=v.match(/^(\d{1,2})\/(\d{4})$/);if(x)return month(x[2]+'-'+x[1].padStart(2,'0'));return ymd(v).slice(0,7);};
const split=(v,sep=',')=>txt(v).split(sep).map(txt).filter(Boolean),n=v=>num(txt(v).replace(',','.'),100000000);
const ops=[],errors=[],unsupported=[];
const key=(name,r)=>'legacy-'+createHash('sha256').update(name+'|'+(r.id||r.ma_phieu||r._row)).digest('hex').slice(0,32);
function add(name,r,kind,o){const id=key(name,r);if(store.state.records[id]||ops.some(x=>x.id===id))return;const v=validateRecord(store.state,kind,o,undefined,{legacyImport:kind==='checklist'});ops.push({collection:'records',id,value:{...v,id,version:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),createdBy:'legacy-import',updatedBy:'legacy-import'}});}
function run(name,fn){for(const r of rows(name)){try{fn(r);}catch(e){errors.push({sheet:name,row:r._row,reason:e.message});}}}
for(const name of ['CANTHIEP_DSLS','TTTHUOC_NGOAITRU'])run(name,r=>add(name,r,'intervention',{date:ymd(r.ngay),participants:split(r.mans),workType:name==='TTTHUOC_NGOAITRU'?'Thông tin thuốc ngoại trú':r.loaicongviec,ward:r.khoa,healthWorker:r.tennvyt,patientName:r.tenbn,patientCode:r.mabn,drug:r.thuoclienquan,interventionType:split(r.loaicanthiep,';'),classification:r.phanloaicanthiep,drugInfo:split(r.loaithongtinthuoc,';'),outcome:r.ketquacanthiep,detail:r.noidungchitiet}));
run('HOATDONG_DSLS',r=>add('HOATDONG_DSLS',r,'activity',{date:ymd(r.ngay),participants:split(r.mans),workType:r.loaicongviec,wards:split(r.khoa,';'),start:r.batdau,hours:r.thoigian?n(r.thoigian):0,detail:r.chitietcongviec}));
run('RADON_NGOAITRU',r=>add('RADON_NGOAITRU',r,'prescription',{month:r.thangrasoat?ym(r.thangrasoat):ymd(r.ngaykedon).slice(0,7),participants:split(r.mans),specialty:r.chuyenkhoa,doctor:r.tenbs,patientName:r.tenbn,patientCode:r.mabn,drug:r.thuoclienquan,detail:r.noidungchitiet,drp:r.loaidrp,reference:r.tltk}));
const rs=sourceNames.at(-2),tv=sourceNames.at(-1);
run(rs,r=>{let details=[];if(r.chitietjson)details=JSON.parse(r.chitietjson).map(x=>({patientName:x.TenBN,patientCode:x.MaBN,detail:x.NoiDung}));else if(r.chitiet)details=[{detail:r.chitiet}];add(rs,r,'crossReview',{date:ymd(r.ngay),endDate:ymd(r.denngay||r.ngay),participants:[r.ds_rasoat],reviewed:r.ds_duocrasoat,ward:r.khoa,patientCount:n(r.sobn),issueCount:n(r.sovande),details});});
run(tv,r=>add(tv,r,'counseling',{date:ymd(r.ngay),participants:[r.mans],patientName:r.tenbn,patientCode:r.mabn,drugInfo:r.loaithongtinthuoc||r.loai,detail:r.noidung||r.noidungchitiet}));
function cell(collection,id,value){if(store.state[collection][id]||ops.some(o=>o.collection===collection&&o.id===id))return;ops.push({collection,id,value:{...value,id,version:1,updatedBy:'legacy-import',updatedAt:new Date().toISOString()}});}
run('CHAMCONG',r=>{const day=ymd(r.ngay),pharmacist=r.mans||r.ma,st=r.trangthai||r.trang_thai;const value=st==='Cả ngày'?1:st==='Nửa ngày'?.5:0;if(st&&value===0)throw Error('Unknown attendance state');cell('attendance',compound(pharmacist,day),{pharmacist,date:day,value});});
for(const [name,kind,field] of [['SO_BN_KHOA','patients','khoa'],['SO_DON_NGOAITRU','prescriptions','chuyenkhoa']])run(name,r=>{const period=ym(r.thang),code=r[field],value=n(r.sobn||r.sodon);if(!code)throw Error('Missing metric code');cell('metrics',compound(kind,period,code),{kind,month:period,code,value});});
const detailRows=rows('TUTRUC_CHITIET');
run('TUTRUC_PHIEU',r=>{if(r.mau_bang_kiem){unsupported.push({sheet:'TUTRUC_PHIEU',row:r._row,reason:'Versioned checklist originates from SQL; restore from SQL backup'});return;}const matches=detailRows.filter(c=>c.ma_phieu===r.ma_phieu);if(matches.some(c=>c.anh_ids)){unsupported.push({sheet:'TUTRUC_PHIEU',row:r._row,reason:'Drive evidence requires independent migration'});return;}const results=matches.map(c=>{const t=Object.values(store.state.criteria).find(x=>x.code===c.ma_tc);if(!t)throw Error('Unknown criteria code');return {id:t.id,status:c.ket_qua==='KHÔNG ÁP DỤNG'?statuses[2]:c.ket_qua,note:c.ghi_chu,images:[]};});add('TUTRUC_PHIEU',r,'checklist',{date:ymd(r.ngay_kiem),participants:[r.ma_nguoi_giam_sat],ward:r.khoa,nurse:r.dieu_duong,departmentHead:r.truong_khoa,pharmacyHead:r.truong_khoa_duoc,start:r.gio_bat_dau,end:r.gio_ket_thuc,remarks:r.nhan_xet,recommendations:r.de_nghi,results});});
console.log(JSON.stringify({apply,foundSheets:Object.keys(sheets),changes:ops.reduce((a,o)=>(a[o.collection]=(a[o.collection]||0)+1,a),{}),errors,unsupported},null,2));
if(apply){if(errors.length||unsupported.length)throw Error('Migration blocked: resolve rejected rows first');for(let i=0;i<ops.length;i+=100)await store.transact('legacy-import',()=>({ops:ops.slice(i,i+100),result:null}));}

} finally { await close(); }
