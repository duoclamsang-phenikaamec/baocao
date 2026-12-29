import fs from 'node:fs/promises';
import JSZip from 'jszip';
import {CHECKLIST_TITLE,CHECKLIST_STATUSES,CHECKLIST_GUIDANCE,CHECKLIST_NOTE,CHECKLIST_REFERENCES,checklistTotals,correctiveRows} from '../../../shared/checklist-template.js';
const dateText=v=>v?String(v).split('-').reverse().join('/'):'';
const percent=s=>s.rate==null?'—':s.rate.toLocaleString('vi-VN')+'%';
const xml=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;').replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
const person=(state,r)=>r.participants.map(code=>Object.values(state.catalog).find(x=>x.type==='pharmacist'&&x.code===code)?.label||code).join(', ');
const ward=(state,d)=>Object.values(state.catalog).find(x=>x.type==='ward'&&x.code===d.ward)?.label||d.ward;
const signatures=(state,r)=>[person(state,r),r.data.nurse,r.data.departmentHead,r.data.pharmacyHead];
export async function checklistWord(state,r){
 const d=r.data,s=checklistTotals(d.results),actions=correctiveRows(d.results,d.correctiveActions),[pharmacist,nurse,departmentHead,pharmacyHead]=signatures(state,r);
 const zip=await JSZip.loadAsync(await fs.readFile(new URL('../../assets/checklist-2026-12-26.docx',import.meta.url)));
 let document=await zip.file('word/document.xml').async('string');
 const values={WARD:ward(state,d),DATE:dateText(r.date),START:d.start,END:d.end,AREA:d.area,APPLIED:s.applied,PASS:s.pass,FAIL:s.fail,RATE:percent(s),CRITICAL:s.criticalFail??'Chưa xác định',PHARMACIST:pharmacist,NURSE:nurse,DEPARTMENT_HEAD:departmentHead,PHARMACY_HEAD:pharmacyHead};
 for(const c of d.results){const n='C'+c.code+'_';values[n+'PASS']=c.status===CHECKLIST_STATUSES[0]?'X':'';values[n+'FAIL']=c.status===CHECKLIST_STATUSES[1]?'X':'';values[n+'NA']=c.status===CHECKLIST_STATUSES[2]?'X':'';values[n+'NOTE']=c.note;}
 if(actions.length>5){
  document=document.replace(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g,row=>row.includes('{{A5_CODE}}')?row+Array.from({length:actions.length-5},(_,i)=>row.replace(/\{\{A5_/g,'{{A'+(i+6)+'_')).join(''):row);
 }
 for(let i=0;i<Math.max(5,actions.length);i++){const a=actions[i]||{},n='A'+(i+1)+'_';Object.assign(values,{[n+'CODE']:a.code,[n+'ISSUE']:a.issue,[n+'MEASURE']:a.measure,[n+'RESPONSIBLE']:a.responsible,[n+'DEADLINE']:dateText(a.deadline)});}
 document=document.replace(/\{\{([A-Z0-9_]+)\}\}/g,(_,k)=>xml(values[k]));
 zip.file('word/document.xml',document);
 return zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
function grid(doc,headers,widths,rows,{size=8.5}={}){
 const left=doc.page.margins.left,total=widths.reduce((a,b)=>a+b,0),bottom=()=>doc.page.height-doc.page.margins.bottom-3;
 const measure=(v,w)=>doc.heightOfString(String(v||''),{width:w-8,lineGap:1})+10;
 const draw=(cells,ws,y,h,fill)=>{let x=left;for(let i=0;i<cells.length;i++){if(fill)doc.rect(x,y,ws[i],h).fill(fill);doc.rect(x,y,ws[i],h).lineWidth(.5).stroke('#5c5c5c');doc.fillColor('#161616').text(String(cells[i]??''),x+4,y+5,{width:ws[i]-8,lineGap:1,align:ws[i]<44?'center':'left'});x+=ws[i];}doc.x=left;doc.y=y+h;};
 doc.fontSize(size);const header=()=>{const h=Math.max(...headers.map((v,i)=>measure(v,widths[i])));draw(headers,widths,doc.y,h,'#e8e8e8');};
 const newPage=()=>{doc.addPage();doc.fontSize(size);header();};
 if(doc.y+70>bottom())doc.addPage();header();
 for(const [index,row] of rows.entries()){
  if(typeof row==='string'){const h=measure(row,total),next=rows[index+1],nextHeight=Array.isArray(next)?Math.min(150,Math.max(...next.map((v,i)=>measure(v,widths[i])))):30;if(doc.y+h+nextHeight>bottom())newPage();draw([row],[total],doc.y,h,'#f1f1f1');continue;}
  let cells=row.map(v=>String(v??''));while(cells.some(Boolean)||cells.length){
   const full=Math.max(...cells.map((v,i)=>measure(v,widths[i]))),pageCapacity=doc.page.height-doc.page.margins.top-doc.page.margins.bottom-75;
   if(full<=pageCapacity&&doc.y+full>bottom())newPage();
   const room=bottom()-doc.y;if(room<35){newPage();continue;}
   if(full<=room){draw(cells,widths,doc.y,full);break;}
   const parts=cells.map((v,i)=>{let lo=0,hi=v.length;while(lo<hi){const m=Math.ceil((lo+hi)/2);if(measure(v.slice(0,m),widths[i])<=room)lo=m;else hi=m-1;}if(lo<v.length){const sp=v.lastIndexOf(' ',lo);if(sp>lo*.75)lo=sp+1;}return [v.slice(0,lo),v.slice(lo)];});
   if(!parts.some(x=>x[0])){newPage();continue;}
   const fitted=parts.map(x=>x[0]),h=Math.max(...fitted.map((v,i)=>measure(v,widths[i])));draw(fitted,widths,doc.y,h);cells=parts.map(x=>x[1]);if(!cells.some(Boolean))break;newPage();
  }
 }
 doc.moveDown(.6).fontSize(10);
}
export function currentChecklistPdf(doc,state,r){
 const d=r.data,s=checklistTotals(d.results),actions=correctiveRows(d.results,d.correctiveActions);
 const heading=t=>{if(doc.y>doc.page.height-100)doc.addPage();doc.fillColor('#161616').fontSize(11).text(t,{align:'center'}).moveDown(.5).fontSize(10);};
 const block=t=>{doc.fillColor('#161616').fontSize(10).text(t,{lineGap:2}).moveDown(.45);};
 const w=doc.page.width-doc.page.margins.left-doc.page.margins.right,scaled=parts=>parts.map(n=>w*n/parts.reduce((a,b)=>a+b,0));
 doc.fontSize(14).fillColor('#161616').text(CHECKLIST_TITLE,{align:'center'}).moveDown(.8);
 block('Khoa/Trung tâm: '+ward(state,d)+'\nNgày kiểm tra: '+dateText(r.date)+'    Từ '+d.start+' đến '+d.end+'\nKhu vực/tủ được kiểm tra: '+d.area);
 const rows=[];let group='';for(const c of d.results){if(c.group!==group){group=c.group;rows.push(group);}rows.push([c.code+(c.star?' *':''),c.title,c.reference,...CHECKLIST_STATUSES.map(s=>c.status===s?'X':''),c.note]);}
 grid(doc,['STT','Nội dung đánh giá','THAM CHIẾU','ĐẠT','KHÔNG ĐẠT','KAD','GHI CHÚ'],scaled([.42,2.78,1.25,.47,.7,.44,.67]),rows);
 heading('KẾT QUẢ KIỂM TRA');
 block('Tổng số mục áp dụng: '+s.applied+'\nSố mục ĐẠT: '+s.pass+'\nSố mục KHÔNG ĐẠT: '+s.fail+'\nTỷ lệ tuân thủ: '+percent(s)+'\nSố mục trọng yếu (*) KHÔNG ĐẠT: '+(s.criticalFail??'Chưa xác định'));
 heading('TỒN TẠI VÀ BIỆN PHÁP KHẮC PHỤC');
 grid(doc,['STT mục','Tồn tại','Biện pháp khắc phục','Người chịu trách nhiệm','Thời hạn'],scaled([.55,2,2,1.2,.9]),Array.from({length:Math.max(5,actions.length)},(_,i)=>{const a=actions[i]||{};return [a.code,a.issue,a.measure,a.responsible,dateText(a.deadline)];}));
 heading('HƯỚNG DẪN SỬ DỤNG');for(const line of CHECKLIST_GUIDANCE)block(line);block(CHECKLIST_NOTE);
 if(doc.y>doc.page.height-125)doc.addPage();
 const y=doc.y,left=doc.page.margins.left,labels=['Dược sĩ kiểm tra','Điều dưỡng','Trưởng khoa/TT','Trưởng khoa Dược'];
 signatures(state,r).forEach((name,i)=>{doc.fontSize(9).text(labels[i],left+i*w/4,y,{width:w/4,align:'center'});doc.text(name||'',left+i*w/4,y+64,{width:w/4,align:'center'});});doc.x=left;doc.y=y+90;
 doc.addPage();heading('DANH MỤC TÀI LIỆU THAM CHIẾU');
 grid(doc,['STT','Mã tài liệu','Tên tài liệu','Phiên bản'],scaled([.4,1.3,3.7,.8]),CHECKLIST_REFERENCES);
}
