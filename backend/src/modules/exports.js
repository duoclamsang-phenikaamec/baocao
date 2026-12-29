import ExcelJS from 'exceljs';
import {Document,Packer,Paragraph,Table,TableRow,TableCell,WidthType,TextRun,AlignmentType} from 'docx';
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {dlsReport,checklistReport,checklistSummary} from './reports.js';
import {statuses} from './domain.js';
import {isCurrentChecklist} from '../../../shared/checklist-template.js';
import {currentChecklistPdf} from './checklist-export.js';
export {checklistWord} from './checklist-export.js';
export const reportColumns=[['Tên dược sĩ','name'],['Can thiệp','canThiep'],['Hội chẩn','hoiChan'],['Thông tin thuốc','ttThuoc'],['Tổng CT/HC/TT','tong'],['Giờ đi khoa','gioDiKhoa'],['Giờ làm','gioLam'],['Tỷ lệ đi khoa (%)','tyLe'],['Lượt BN','soLuotBN'],['Tỷ lệ CT (%)','tyLeCanThiep'],['Số DRP','soDRP'],['Số đơn','soDonRa'],['Tỷ lệ DRP (%)','tyLeDRP'],['Hủy thuốc','soHuy'],['BN rà soát chéo','rscSoBN'],['Vấn đề phát hiện','rscSoVanDe'],['Tỷ lệ vấn đề (%)','rscTyLe'],['Tư vấn ngoại trú','tuVan']];
export async function excel(state,month){const wb=new ExcelJS.Workbook();const sh=wb.addWorksheet('Báo cáo DLS',{views:[{state:'frozen',xSplit:1,ySplit:1}]});
  sh.columns=reportColumns.map(([header,key],i)=>({header,key,width:i?20:32}));
  const r=dlsReport(state,month);sh.addRows([...r.rows,r.total]);sh.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sh.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF154A66'}};sh.getRow(sh.rowCount).font={bold:true};sh.autoFilter={from:'A1',to:sh.getRow(1).getCell(reportColumns.length).address};return Buffer.from(await wb.xlsx.writeBuffer());
}
const p=(s,bold=false,align)=>new Paragraph({alignment:align,children:[new TextRun({text:String(s??''),bold,font:'Times New Roman',size:24})]});
const table=matrix=>new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:matrix.map((row,i)=>new TableRow({tableHeader:i===0,children:row.map(v=>new TableCell({children:[p(v,i===0)]}))}))});
const person=(state,code)=>Object.values(state.catalog).find(x=>x.type==='pharmacist'&&x.code===code)?.label||code;
const title='BÁO CÁO TỔNG HỢP KẾT QUẢ GIÁM SÁT QUẢN LÝ THUỐC TẠI CÁC KHOA LÂM SÀNG';
export async function word(state,month,ward){
  const {rows}=checklistReport(state,month,ward);const criteria=new Map();
  const matrix=[['STT','Khoa/TT','Mẫu','Áp dụng','Đạt','Không đạt','KAD / Không đánh giá được','Ghi chú']];
  rows.forEach((r,i)=>{const {summary:s,data:d}=r;matrix.push([i+1,d.ward,d.templateVersion||'Cũ',s.applied,s.pass,s.fail,s.na,d.results.filter(c=>c.status!==statuses[0]).map(c=>c.code+': '+c.note).join('; ')]);for(const c of d.results){if(!criteria.has(c.id))criteria.set(c.id,{code:c.code,title:c.title,version:d.templateVersion||'Cũ',notes:[]});if(c.status!==statuses[0])criteria.get(c.id).notes.push(d.ward+': '+c.note);}});
  return Packer.toBuffer(new Document({sections:[{children:[p(title,true,AlignmentType.CENTER),p(month||'Toàn bộ dữ liệu',true,AlignmentType.CENTER),p('I. Kết quả tổng hợp theo khoa lâm sàng',true),table(matrix),p('II. Danh sách chi tiết theo các tiêu chí kiểm tra',true),table([['Mẫu','Tiêu chí','Nội dung','Khoa chưa đạt / chưa đánh giá được'],...[...criteria.values()].map(c=>[c.version,c.code,c.title,c.notes.join('; ')||'0'])]),p('Người tổng hợp                                 Trưởng khoa Dược',true,AlignmentType.CENTER),p(''),p(''),p('')]}]}));
}
function fontPath(){for(const f of [process.env.PDF_FONT,fileURLToPath(new URL('../../assets/DejaVuSans-Vietnamese.ttf',import.meta.url)),'C:/Windows/Fonts/arial.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf'])if(f&&fs.existsSync(f))return f;throw Error('PDF_FONT must point to a Vietnamese-capable TTF');}
export function pdf(state,{month,ward,id,images=true,mediaDir,mediaById}){
  const rows=id?[state.records[id]].filter(r=>r?.kind==='checklist'&&!r.deleted):checklistReport(state,month,ward).rows;
  const doc=new PDFDocument({size:'A4',margin:40,bufferPages:true});doc.font(fontPath()).fontSize(10);
  const heading=(s)=>doc.moveDown(.4).fontSize(14).fillColor('#10445a').text(s,{align:'center'}).moveDown(.7).fontSize(10).fillColor('#172b38');
  const block=(text)=>{if(doc.y>doc.page.height-100)doc.addPage();doc.text(String(text||'—'),{lineGap:3}).moveDown(.35);};
  if(!id||!rows.length||!isCurrentChecklist(rows[0]?.data))heading(id?'BẢNG KIỂM AN TOÀN TRONG QUẢN LÝ THUỐC VÀ VẬT TƯ TIÊU HAO':title);
  if(!id)block('Kỳ báo cáo: '+(month||'Toàn bộ dữ liệu'));
  rows.forEach((r,i)=>{
    const d=r.data,s=checklistSummary(r);if(i)doc.addPage();
    if(isCurrentChecklist(d)){
      currentChecklistPdf(doc,state,r);
      if(images){const attached=d.results.filter(c=>c.images?.length);if(attached.length){doc.addPage();heading('ẢNH MINH CHỨNG');for(const c of attached){block('Mục '+c.code+' – '+c.title);for(const file of c.images){const f=mediaById?mediaById.get(file):mediaDir&&path.join(mediaDir,file);if(!f||(!Buffer.isBuffer(f)&&!fs.existsSync(f))){block('Ảnh minh chứng không còn trong kho lưu trữ');continue;}if(doc.y>doc.page.height-260)doc.addPage();try{doc.image(f,{fit:[420,180],align:'center'});doc.moveDown();}catch{block('Không đọc được ảnh minh chứng');}}}}}
      return;
    }
    heading(d.ward+' · '+r.date);block('Mã phiếu: '+r.id+'\nDược sĩ giám sát: '+person(state,r.participants[0])+'\nĐiều dưỡng: '+d.nurse+'   Giờ: '+d.start+' – '+d.end);
    block('Đạt: '+s.pass+'   Không đạt: '+s.fail+'   Không đánh giá được: '+s.na+'   Tỷ lệ: '+(s.rate==null?'—':s.rate+'%'));
    let group=null;
    for(const c of d.results){
      if(!id&&c.status===statuses[0])continue;
      if(c.group!==group){group=c.group;if(group)block(group);}
      block(c.code+'. '+c.title+' — '+c.status+(c.note?'\nGhi chú: '+c.note:''));
      if(images)for(const file of c.images||[]){const f=mediaById?mediaById.get(file):mediaDir&&path.join(mediaDir,file);if(!f||(!Buffer.isBuffer(f)&&!fs.existsSync(f))){block('Ảnh minh chứng không còn trong kho lưu trữ');continue;}if(doc.y>doc.page.height-260)doc.addPage();try{doc.image(f,{fit:[420,180],align:'center'});doc.moveDown();}catch{block('Không đọc được ảnh minh chứng');}}
    }
    block('Nhận xét chung: '+d.remarks);block('Đề nghị, kiến nghị: '+d.recommendations);if(doc.y>doc.page.height-150)doc.addPage();
    doc.moveDown().fontSize(9).text('DƯỢC SĨ GIÁM SÁT     ĐIỀU DƯỠNG     TRƯỞNG KHOA/TT     TRƯỞNG KHOA DƯỢC',{align:'center'}).moveDown(4).text([person(state,r.participants[0]),d.nurse,d.departmentHead,d.pharmacyHead].join('       '),{align:'center'}).fontSize(10);
  });if(!rows.length)block('Không có phiếu trong kỳ đã chọn.');
  const range=doc.bufferedPageRange();for(let i=range.start;i<range.start+range.count;i++){doc.switchToPage(i);doc.fontSize(8).fillColor('#64748b').text(String(i+1)+' / '+range.count,40,doc.page.height-37,{align:'center',lineBreak:false});}
  return doc;
}
