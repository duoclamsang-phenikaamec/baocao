import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {CHECKLIST_CRITERIA,CHECKLIST_VERSION,checklistTotals,correctiveRows} from '../../shared/checklist-template.js';
import {validateRecord} from '../src/modules/domain.js';
import {checklistWord} from '../src/modules/checklist-export.js';
import {projectJob} from '../src/modules/sheet-projection.js';
const state={catalog:{ds:{type:'pharmacist',code:'DS1',label:'Dược sĩ A'},ward:{type:'ward',code:'K1',label:'Khoa thử nghiệm'}},criteria:{old:{id:'old',code:'1',title:'Tiêu chí cũ',group:'A',allowNA:true,active:true}}};
const input={date:'2026-12-29',participants:['DS1'],ward:'K1',area:'Tủ A & B <1>',start:'08:00',end:'09:00',results:CHECKLIST_CRITERIA.map((c,i)=>({id:c.id,status:i<7?'KHÔNG ĐẠT':i===7?'KAD':'ĐẠT',note:i<7?'Tồn tại '+(i+1)+'\nA & B <1>':'',images:[]})),correctiveActions:[{criterionId:CHECKLIST_CRITERIA[0].id,measure:'Khắc phục',responsible:'A',deadline:'2027-01-01'}]};
test('new checklist preserves all thirty reference-backed criteria and computes compliance',()=>{
 assert.equal(CHECKLIST_CRITERIA.length,30);assert.equal(new Set(CHECKLIST_CRITERIA.map(c=>c.group)).size,7);assert.ok(CHECKLIST_CRITERIA.every(c=>c.reference));
 const r=validateRecord(state,'checklist',input);
 assert.equal(r.data.templateVersion,CHECKLIST_VERSION);
 const s=checklistTotals(r.data.results);assert.deepEqual([s.applied,s.pass,s.fail,s.na,s.rate],[29,22,7,1,75.9]);
 assert.equal(r.data.correctiveActions.length,7);assert.equal(r.data.correctiveActions[0].issue,input.results[0].note);assert.equal(r.data.correctiveActions[0].measure,'Khắc phục');assert.equal(r.data.correctiveActions[6].code,'7');
 assert.throws(()=>validateRecord(state,'checklist',{...input,results:input.results.map((c,i)=>i?c:{...c,note:''})}),/ghi chú/);
 assert.throws(()=>validateRecord(state,'checklist',{...input,results:input.results.slice(1)}),/30/);
 assert.throws(()=>validateRecord(state,'checklist',{...input,area:''}),/khu vực/);
 const old=validateRecord(state,'checklist',{...input,results:[{id:'old',status:'ĐẠT',images:[]}]},undefined,{legacyImport:true});
 assert.equal(old.data.templateVersion,undefined);
 assert.equal(validateRecord(state,'checklist',{...input,results:[{id:'old',status:'ĐẠT',images:[]}]},old).data.results[0].title,'Tiêu chí cũ');
 assert.throws(()=>validateRecord(state,'checklist',{...input,results:[{id:'old',status:'ĐẠT',images:[]}]}),/30/);
});
test('Word uses original form, expands every corrective row and safely escapes user content',async()=>{
 const r=validateRecord(state,'checklist',input),zip=await JSZip.loadAsync(await checklistWord(state,r)),xml=await zip.file('word/document.xml').async('string');
 assert.doesNotMatch(xml,/\{\{[A-Z0-9_]+\}\}/);
 assert.match(xml,/Khoa thử nghiệm/);assert.match(xml,/Tủ A &amp; B &lt;1&gt;/);assert.match(xml,/Tồn tại 7/);assert.match(xml,/Khắc phục/);assert.match(xml,/QT.VT03.DUOC-005/);assert.match(xml,/2027|01\/01\/2027/);
});
test('versioned sheet projection preserves source ID, writes corrective actions and reference text',()=>{
 const r={...validateRecord(state,'checklist',input),id:'sql-id',createdBy:'user',createdAt:'2026-12-29T00:00:00Z'};
 const p=projectJob({collection:'records',payload:r},{mainId:'main',archive:{sheet_name:'TUTRUC_PHIEU',payload:[{value:'legacy-id'}]}});
 assert.equal(p.commands[0].key[0],'legacy-id');assert.equal(p.commands[0].values.mau_bang_kiem,CHECKLIST_VERSION);assert.equal(p.commands[0].values.so_muc_ap_dung,29);assert.equal(JSON.parse(p.commands[0].values.ton_tai_khac_phuc_json).length,7);assert.equal(p.commands[1].rows.length,30);assert.equal(p.commands[1].rows[7].values.ket_qua,'KAD');assert.equal(p.commands[1].rows[0].values.tham_chieu,CHECKLIST_CRITERIA[0].reference);
});
