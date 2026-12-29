import {isCurrentChecklist,checklistTotals,correctiveRows} from '../../../shared/checklist-template.js';
import {attendanceShifts,attendanceValue} from '../../../shared/attendance.js';

const layout=(headers,key,extra=[],dedup=false)=>({headers:headers.split('|'),key:key.split('|'),extra,dedup});
export const layouts={
 CANTHIEP_DSLS:layout('ID|MaNS|Ngay|LoaiCongViec|Khoa|TenNVYT|TenBN|MaBN|ThuocLienQuan|LoaiCanThiep|PhanLoaiCanThiep|LoaiThongTinThuoc|NoiDungChiTiet|KetQuaCanThiep','ID'),
 TTTHUOC_NGOAITRU:layout('ID|MaNS|Ngay|LoaiCongViec|Khoa|TenNVYT|TenBN|MaBN|ThuocLienQuan|LoaiThongTinThuoc|NoiDungChiTiet','ID'),
 HOATDONG_DSLS:layout('ID|MaNS|Ngay|Khoa|BatDau|ThoiGian|LoaiCongViec|ChiTietCongViec','ID'),
 RADON_NGOAITRU:layout('ID|ThangRaSoat|NgayKeDon|MaNS|ChuyenKhoa|TenBS|TenBN|MaBN|LoaiDRP|ThuocLienQuan|NoiDungChiTiet|TLTK','ID'),
 TUVAN_NGOAITRU:layout('ID|Ngay|MaNS|TenBN|MaBN|NoiDung|ThoiDiemNhap|LoaiThongTinThuoc','ID'),
 RASOAT_CHEO:layout('ID|Ngay|DS_RaSoat|DS_DuocRaSoat|SoBN|SoVanDe|ChiTiet|ThoiDiemNhap|Khoa|ChiTietJSON|Tuan|DenNgay','ID'),
 CHAMCONG:layout('Ngay|MaNS|TrangThai','Ngay|MaNS',['CaSang','CaChieu'],true),
 SO_BN_KHOA:layout('Thang|Khoa|SoBN','Thang|Khoa',[],true),
 SO_DON_NGOAITRU:layout('Thang|Tuan|ChuyenKhoa|SoDon','Thang|ChuyenKhoa',[],true),
 TUTRUC_PHIEU:layout('ma_phieu|ngay_kiem|thang|khoa|ma_nguoi_giam_sat|nguoi_giam_sat|dieu_duong|truong_khoa|truong_khoa_duoc|gio_bat_dau|gio_ket_thuc|so_dat|so_khong_dat|so_khong_ap_dung|ty_le_dat|nhan_xet|de_nghi|trang_thai|nguoi_nhap|thoi_diem_nhap|ky_giam_sat|ky_dieu_duong|ky_truong_khoa|ky_truong_khoa_duoc','ma_phieu',['mau_bang_kiem','khu_vuc_kiem_tra','so_muc_ap_dung','so_muc_trong_yeu_khong_dat','ton_tai_khac_phuc_json']),
 TUTRUC_CHITIET:layout('ma_phieu|ma_tc|ket_qua|ghi_chu|anh_ids','ma_phieu|ma_tc',['anh_sql_ids','mau_bang_kiem','nhom_tieu_chi','noi_dung_danh_gia','tham_chieu'],true),
 DM_DUOCSI:layout('MaNS|TenDS','MaNS'),
 DM_KHOA:layout('MaKhoa|TenKhoa','MaKhoa'),
 DM_CHUYENKHOA:layout('ChuyenKhoa','ChuyenKhoa'),
 DM_LOAI_CONGVIEC:layout('LoaiCongViec','LoaiCongViec'),
 DM_NOIDUNGCANTHIEP:layout('DM_NOIDUNGCANTHIEP','DM_NOIDUNGCANTHIEP'),
 DM_PHANLOAICANTHIEP:layout('DM_PHANLOAICANTHIEP','DM_PHANLOAICANTHIEP'),
 DM_THONGTINTHUOC:layout('DM_THONGTINTHUOC','DM_THONGTINTHUOC'),
 DM_KETQUACANTHIEP:layout('DM_KETQUACANTHIEP','DM_KETQUACANTHIEP'),
 DM_RADON_CK:layout('MaNS|ChuyenKhoa','MaNS|ChuyenKhoa'),
 DM_PHUTRACH_KLS:layout('MaNS|Khoa','MaNS|Khoa'),
 DM_TIEUCHI_TUTRUC:layout('ma_tc|nhom|ten_nhom|noi_dung|co_sao|cho_phep_khong_ap_dung|ghi_chu_tc|huong_dan','ma_tc')
};
const catalogTabs={pharmacist:'DM_DUOCSI',ward:'DM_KHOA',specialty:'DM_CHUYENKHOA',workType:'DM_LOAI_CONGVIEC',interventionType:'DM_NOIDUNGCANTHIEP',classification:'DM_PHANLOAICANTHIEP',drugInfo:'DM_THONGTINTHUOC',outcome:'DM_KETQUACANTHIEP'};
const recordTabs={intervention:'CANTHIEP_DSLS',activity:'HOATDONG_DSLS',prescription:'RADON_NGOAITRU',counseling:'TUVAN_NGOAITRU',crossReview:'RASOAT_CHEO',checklist:'TUTRUC_PHIEU'};
const part=v=>(v||[]).join(', '),list=v=>(v||[]).join('; '),val=v=>v??'';
const rawValue=v=>v&&typeof v==='object'?v.value??v.display??'':v;
const stamp=v=>v?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'short',timeStyle:'medium'}).format(new Date(v)).replace('T',' '):'';
const isoWeek=day=>{
 if(!day)return '';
 const date=new Date(day+'T00:00:00Z');
 if(!Number.isFinite(date.getTime()))return '';
 date.setUTCDate(date.getUTCDate()+3-(date.getUTCDay()+6)%7);
 const year=date.getUTCFullYear(),jan4=new Date(Date.UTC(year,0,4));
 const week=1+Math.round(((date-jan4)/86400000-3+(jan4.getUTCDay()+6)%7)/7);
 return year+'-W'+String(week).padStart(2,'0');
};
const shiftLabel={work:'Làm việc',consultation:'Tư vấn',off:'Nghỉ'};
export const supportedCollections=new Set(['records','attendance','metrics','catalog','assignments','criteria']);
export function projectJob(job,{archive=null,pharmacists={},mainId,outpatientId=null}){
 const v=job.payload,source=archive?.sheet_name,raw=archive?.payload||[],prev=job.last_destination;
 if(!v)throw Object.assign(Error('Missing row payload'),{code:'UNSUPPORTED_HARD_DELETE'});
 let tab,values,key,remove=!!v.deleted,insert={},extra=[];
 const make=(t,values,key,remove=false,insert={})=>({tab:t,spreadsheetId:t==='TTTHUOC_NGOAITRU'?outpatientId:mainId,values,key,remove,insert});
 if(job.collection==='records'){
  const d=v.data||{};tab=recordTabs[v.kind];if(v.kind==='intervention'&&d.workType==='Thông tin thuốc ngoại trú')tab='TTTHUOC_NGOAITRU';
  if(!tab)throw Error('Unsupported record kind');
  const id=d.legacySource?.sourceRecordId||String(source?rawValue(raw[0])??'':'')||v.id;
  key=[id];
  if(v.kind==='intervention')values={ID:id,MaNS:part(v.participants),Ngay:v.date,LoaiCongViec:d.workType,Khoa:d.ward,TenNVYT:d.healthWorker,TenBN:d.patientName,MaBN:d.patientCode,ThuocLienQuan:d.drug,LoaiThongTinThuoc:list(d.drugInfo),NoiDungChiTiet:d.detail,...(tab==='CANTHIEP_DSLS'?{LoaiCanThiep:list(d.interventionType),PhanLoaiCanThiep:d.classification,KetQuaCanThiep:d.outcome}:{})};
  else if(v.kind==='activity')values={ID:id,MaNS:part(v.participants),Ngay:v.date,Khoa:list(d.wards),BatDau:d.start,ThoiGian:d.hours,LoaiCongViec:d.workType,ChiTietCongViec:d.detail};
  else if(v.kind==='prescription'){values={ID:id,ThangRaSoat:v.month,MaNS:part(v.participants),ChuyenKhoa:d.specialty,TenBS:d.doctor,TenBN:d.patientName,MaBN:d.patientCode,LoaiDRP:d.drp,ThuocLienQuan:d.drug,NoiDungChiTiet:d.detail,TLTK:d.reference};insert={NgayKeDon:d.legacySource?.prescriptionDate||''};}
  else if(v.kind==='counseling'){values={ID:id,Ngay:v.date,MaNS:part(v.participants),TenBN:d.patientName,MaBN:d.patientCode,NoiDung:d.detail,LoaiThongTinThuoc:d.drugInfo};insert={ThoiDiemNhap:stamp(v.createdAt)};}
  else if(v.kind==='crossReview'){const details=(d.details||[]).map(x=>({TenBN:x.patientName||'',MaBN:x.patientCode||'',NoiDung:x.detail||''})).filter(x=>Object.values(x).some(Boolean));values={ID:id,Ngay:v.date,DS_RaSoat:v.participants?.[0]||'',DS_DuocRaSoat:d.reviewed,SoBN:d.patientCount,SoVanDe:d.issueCount,ChiTiet:details.map(x=>[x.TenBN,x.MaBN,x.NoiDung.replace(/\s*\n\s*/g,'; ')].filter(Boolean).join(' - ')).join('\n'),Khoa:d.ward,ChiTietJSON:JSON.stringify(details),Tuan:isoWeek(v.date),DenNgay:d.endDate};insert={ThoiDiemNhap:stamp(v.createdAt)};}
  else if(v.kind==='checklist'){
   const results=d.results||[],pass=results.filter(x=>x.status==='ĐẠT').length,fail=results.filter(x=>x.status==='KHÔNG ĐẠT').length,code=v.participants?.[0]||'';
   values={ma_phieu:id,ngay_kiem:v.date,thang:v.month,khoa:d.ward,ma_nguoi_giam_sat:code,nguoi_giam_sat:pharmacists[code]||code,dieu_duong:d.nurse,truong_khoa:d.departmentHead,truong_khoa_duoc:d.pharmacyHead,gio_bat_dau:d.start,gio_ket_thuc:d.end,so_dat:pass,so_khong_dat:fail,so_khong_ap_dung:results.length-pass-fail,ty_le_dat:pass+fail?Math.round(pass/(pass+fail)*1000)/10:'',nhan_xet:d.remarks,de_nghi:d.recommendations,trang_thai:'Hoàn thành'};
   if(isCurrentChecklist(d)){const s=checklistTotals(results);Object.assign(values,{mau_bang_kiem:d.templateVersion,khu_vuc_kiem_tra:d.area,so_muc_ap_dung:s.applied,so_muc_trong_yeu_khong_dat:s.criticalFail??'',ton_tai_khac_phuc_json:JSON.stringify(correctiveRows(results,d.correctiveActions))});}
   insert={nguoi_nhap:v.createdBy,thoi_diem_nhap:stamp(v.createdAt)};
   extra.push({tab:'TUTRUC_CHITIET',spreadsheetId:mainId,group:{column:'ma_phieu',value:id},rows:remove?[]:results.map(x=>({key:[id,String(x.code)],values:{ma_phieu:id,ma_tc:x.code,ket_qua:x.status,ghi_chu:x.note,anh_sql_ids:part(x.images),...(isCurrentChecklist(d)?{mau_bang_kiem:d.templateVersion,nhom_tieu_chi:x.group,noi_dung_danh_gia:x.title,tham_chieu:x.reference}: {})}}))});
  }
  const oldTab=prev?.tab||source;
  if(oldTab&&oldTab!==tab&&['CANTHIEP_DSLS','TTTHUOC_NGOAITRU'].includes(oldTab)&&v.kind==='intervention')extra.push({...make(oldTab,{},key,true),spreadsheetId:prev?.spreadsheetId||(oldTab==='TTTHUOC_NGOAITRU'?outpatientId:mainId)});
 }else if(job.collection==='attendance'){
  tab='CHAMCONG';key=[v.date,v.pharmacist];const shifts=attendanceShifts(v),work=attendanceValue(shifts);
  values={Ngay:v.date,MaNS:v.pharmacist,TrangThai:work===1?'Cả ngày':work===.5?'Nửa ngày':'',CaSang:shiftLabel[shifts.morningStatus],CaChieu:shiftLabel[shifts.afternoonStatus]};remove=shifts.morningStatus==='off'&&shifts.afternoonStatus==='off';
 }else if(job.collection==='metrics'){
  tab=v.kind==='patients'?'SO_BN_KHOA':'SO_DON_NGOAITRU';key=[v.month,v.code];values=v.kind==='patients'?{Thang:v.month,Khoa:v.code,SoBN:v.value}:{Thang:v.month,ChuyenKhoa:v.code,SoDon:v.value};
 }else if(job.collection==='catalog'){
  tab=catalogTabs[v.type];if(!tab)throw Error('Unsupported catalog');remove=v.active===false;
  if(v.type==='pharmacist'){key=[v.code];values={MaNS:v.code,TenDS:v.label};}
  else if(v.type==='ward'){const code=source===tab&&rawValue(raw[0])?rawValue(raw[0]):v.code;key=[code];values={MaKhoa:code,TenKhoa:v.label};}
  else{key=[v.code];values={[layouts[tab].key[0]]:v.code};}
 }else if(job.collection==='assignments'){
  tab=v.type==='ward'?'DM_PHUTRACH_KLS':'DM_RADON_CK';key=[v.pharmacist,v.code];values={MaNS:v.pharmacist,[v.type==='ward'?'Khoa':'ChuyenKhoa']:v.code};remove=v.active===false;
 }else if(job.collection==='criteria'){
  tab='DM_TIEUCHI_TUTRUC';key=[v.code];values={ma_tc:v.code,ten_nhom:v.group,noi_dung:v.title,co_sao:v.star,cho_phep_khong_ap_dung:v.allowNA,ghi_chu_tc:v.note,huong_dan:v.hint};remove=v.active===false;
 }else throw Error('Unsupported collection');
 const primary=make(tab,Object.fromEntries(Object.entries(values).map(([k,x])=>[k,val(x)])),key,remove,insert);
 return {destination:{tab,spreadsheetId:primary.spreadsheetId},commands:[primary,...extra]};
}
