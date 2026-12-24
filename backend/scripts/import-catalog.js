import ExcelJS from 'exceljs';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {compound} from '../src/db/store.js';
import {importTarget} from './import-target.js';
const file=process.argv[2],apply=process.argv.includes('--apply'),mode=process.env.DATA_PROVIDER||'google',dir=process.env.DATA_DIR||path.resolve('data');
const {journal,store,close}=await importTarget({mode,dir,file});
try {
const rows={};
if(file&&!file.startsWith('--')){
  const wb=new ExcelJS.Workbook();await wb.xlsx.readFile(file);
  wb.eachSheet(sh=>{rows[sh.name]=[];sh.eachRow({includeEmpty:true},r=>rows[sh.name].push(Array.from({length:sh.columnCount},(_,i)=>r.getCell(i+1).text)));});
}else if(mode==='google'){
  const meta=await journal.request('?fields=sheets.properties.title');for(const {properties:{title}} of meta.sheets.filter(s=>/^DM_/.test(s.properties.title)))rows[title]=(await journal.request('/values/'+encodeURIComponent("'"+title.replaceAll("'","''")+"'")+'?valueRenderOption=FORMATTED_VALUE')).values||[];
}else throw Error('Provide an XLSX file');
const mapping={DM_DUOCSI:['pharmacist',0,1],DM_KHOA:['ward',1,1],DM_CHUYENKHOA:['specialty',0,0],DM_LOAI_CONGVIEC:['workType',0,0],DM_NOIDUNGCANTHIEP:['interventionType',0,0],DM_PHANLOAICANTHIEP:['classification',0,0],DM_THONGTINTHUOC:['drugInfo',0,0],DM_KETQUACANTHIEP:['outcome',0,0]};
const txt=v=>String(v??'').trim();
const ops=[];const known=new Map(Object.values(store.state.catalog).map(c=>[compound(c.type,c.code),c]));
for(const [sheet,[type,key,label]] of Object.entries(mapping))for(const r of (rows[sheet]||[]).slice(1)){const code=txt(r[key]),name=txt(r[label]);if(!code||!name||known.has(compound(type,code)))continue;const id=randomUUID(),value={id,type,code,label:name,active:true,version:1};known.set(compound(type,code),value);ops.push({collection:'catalog',id,value});}
for(const [sheet,type] of [['DM_PHUTRACH_KLS','ward'],['DM_RADON_CK','specialty']])for(const r of (rows[sheet]||[]).slice(1)){const pharmacist=txt(r[0]),code=txt(r[1]),id=compound(type,pharmacist,code);if(!known.has(compound('pharmacist',pharmacist))||!known.has(compound(type,code))||store.state.assignments[id]||ops.some(x=>x.id===id))continue;ops.push({collection:'assignments',id,value:{id,type,pharmacist,code,active:true,version:1}});}
const tc=rows.DM_TIEUCHI_TUTRUC||[],header=tc[0]||[],bool=v=>['true','1','x','có','yes'].includes(txt(v).toLowerCase());
for(const row of tc.slice(1)){const r=Object.fromEntries(header.map((k,i)=>[txt(k).toLowerCase(),row[i]])),code=txt(r.ma_tc),title=txt(r.noi_dung);if(!code||!title||Object.values(store.state.criteria).some(c=>c.code===code)||ops.some(o=>o.collection==='criteria'&&o.value.code===code))continue;const id=randomUUID();ops.push({collection:'criteria',id,value:{id,code,title,group:txt(r.ten_nhom||r.nhom),allowNA:bool(r.cho_phep_khong_ap_dung),star:bool(r.co_sao),hint:txt(r.huong_dan),note:txt(r.ghi_chu_tc),active:true,version:1}});}
console.log(JSON.stringify({apply,changes:ops.reduce((a,o)=>(a[o.collection]=(a[o.collection]||0)+1,a),{})},null,2));
if(apply)for(let i=0;i<ops.length;i+=100)await store.transact('import-catalog',()=>({ops:ops.slice(i,i+100),result:null}));

} finally { await close(); }
