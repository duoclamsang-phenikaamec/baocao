import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';
import {createServer} from '../src/server.js';
import {createUser} from '../src/auth/session.js';
import {compound} from '../src/db/store.js';
import {postgresTestPool} from './pg-test-pool.js';
const pass='Test-Only-Password-123';
for(const mode of ['demo','postgres'])test('10 users, realtime, persistence, conflicts, reporting and exports: '+mode,async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'dls-test-'));let app;const pool=mode==='postgres'?await postgresTestPool():undefined;
 const sockets=[];try{
 app=await createServer({mode,dir,pool,seed:async({store,db})=>{
  const items=[['ward','Khoa Nội'],['ward','Khoa Dược'],['specialty','Nội'],['workType','Can thiệp DLS'],['workType','Thông tin thuốc ngoại trú'],['workType','Đi khoa'],['workType','Pha chế/Hỗ trợ pha chế'],['interventionType','Liều dùng'],['outcome','Chấp nhận'],['classification','Liều'],['drugInfo','Hướng dẫn']];for(let i=0;i<10;i++){items.push(['pharmacist','DS'+i]);await createUser(db,{username:'staff'+i,name:'Dược sĩ '+i,pharmacist:'DS'+i,role:'pharmacist',password:pass});}
  await createUser(db,{username:'admin',name:'Admin',role:'admin',password:pass});await createUser(db,{username:'viewer',name:'Viewer',role:'viewer',password:pass});
  const ops=items.map(([type,code])=>{const id=randomUUID();return {collection:'catalog',id,value:{id,type,code,label:code,version:1,active:true}};});
  ops.push({collection:'criteria',id:'tc1',value:{id:'tc1',code:'1',title:'Tiêu chí kiểm tra thử nghiệm',group:'Thử nghiệm',allowNA:true,star:false,active:true,version:1}});
  for(const [type,code] of [['ward','Khoa Nội'],['specialty','Nội']])for(let i=0;i<10;i++){const id=compound(type,'DS'+i,code);ops.push({collection:'assignments',id,value:{id,type,code,pharmacist:'DS'+i,active:true,version:1}});}
  await store.transact('seed',()=>({ops,result:null}));
 }});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+app.server.address().port;
 const req=async(p,{cookie,method='GET',body,headers={}}={})=>fetch(base+'/api'+p,{method,headers:{...headers,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const login=async username=>{const r=await req('/login',{method:'POST',body:{username,password:pass}});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];};
 const cookies=await Promise.all(Array.from({length:10},(_,i)=>login('staff'+i)));
 const received=Array(10).fill(0);
 await Promise.all(cookies.map((cookie,i)=>new Promise((resolve,reject)=>{const ws=new WebSocket(base.replace('http','ws')+'/ws',{headers:{Cookie:cookie,Origin:base}});sockets.push(ws);ws.on('error',reject);ws.on('message',b=>{const e=JSON.parse(b);if(e.type==='ready')resolve();if(e.type==='changed')received[i]++;});})));
 const start=performance.now();
 const writes=await Promise.all(cookies.map((cookie,i)=>req('/records/intervention',{cookie,method:'POST',body:{rows:[{date:'2026-12-21',participants:['DS'+i],workType:'Can thiệp DLS',ward:'Khoa Nội',healthWorker:'NVYT test',patientCode:'TEST-'+i,interventionType:['Liều dùng'],outcome:'Chấp nhận',detail:'Test'}]}})));
 assert.ok(writes.every(r=>r.status===200));const first=(await writes[0].json())[0];await new Promise(r=>setTimeout(r,150));assert.ok(received.every(n=>n>=10),JSON.stringify(received));
 console.log('Ten concurrent writes and WebSocket deliveries:',Math.round(performance.now()-start),'ms ('+mode+' storage)');
 const patch={...first.data,date:first.date,participants:first.participants,id:first.id,version:first.version};
 const conflict=await Promise.all([req('/records/intervention',{cookie:cookies[0],method:'POST',body:{rows:[{...patch,detail:'new A'}]}}),req('/records/intervention',{cookie:cookies[1],method:'POST',body:{rows:[{...patch,detail:'new B'}]}})]);
 assert.deepEqual(conflict.map(r=>r.status).sort(),[200,409]);
 const cell={pharmacist:'DS0',date:'2026-12-21',value:1,version:0};const cc=await req('/cells/attendance',{cookie:cookies[0],method:'PUT',body:cell});assert.equal(cc.status,200);assert.equal((await req('/cells/attendance',{cookie:cookies[1],method:'PUT',body:cell})).status,409);
 const cells=[['patients',{month:'2026-12',code:'Khoa Nội',value:100,version:0}],['prescriptions',{month:'2026-12',code:'Nội',value:200,version:0}]];for(const [k,body] of cells)assert.equal((await req('/cells/'+k,{cookie:cookies[0],method:'PUT',body})).status,200);
 const write=async(kind,rows)=>{const r=await req('/records/'+kind,{cookie:cookies[0],method:'POST',body:{rows}});assert.equal(r.status,200,await r.clone().text());return r.json();};
 const common={date:'2026-12-21',participants:['DS0']};await write('activity',[{...common,workType:'Đi khoa',wards:['Khoa Nội'],hours:2}]);await write('activity',[{...common,workType:'Pha chế/Hỗ trợ pha chế',wards:[],hours:1}]);await write('crossReview',[{...common,endDate:'2026-12-23',reviewed:'DS1',ward:'Khoa Nội',patientCount:10,issueCount:2,details:[]}]);await write('prescription',[{month:'2026-12',participants:['DS0'],patientCode:'TEST-DRP',specialty:'Nội',drp:'Liều'}]);await write('counseling',[{...common,patientCode:'TEST-TV',detail:'Test tư vấn'}]);
 const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iP94AAAAASUVORK5CYII=','base64');
 const uploaded=await fetch(base+'/api/media',{method:'POST',headers:{Cookie:cookies[0],'Content-Type':'image/png'},body:image});assert.equal(uploaded.status,200);const mediaId=(await uploaded.json()).id;
 const check=(await write('checklist',[{...common,ward:'Khoa Nội',results:[{id:'tc1',status:'KHÔNG ĐẠT',note:'Test không đạt',images:[mediaId]}]}]))[0];
 assert.deepEqual(Buffer.from(await (await req('/media/'+mediaId,{cookie:cookies[1]})).arrayBuffer()),image);
 const report=await (await req('/reports/dls?month=2026-12',{cookie:cookies[0]})).json();const s=report.rows.find(r=>r.id==='DS0');assert.equal(s.gioLam,7);assert.equal(s.gioDiKhoa,2);assert.equal(s.soLuotBN,100);assert.equal(s.rscTyLe,20);assert.equal(s.soDRP,1);assert.equal(report.total.soDonRa,200);
 for(const [url,signature] of [['/exports/dls.xlsx?month=2026-12','PK'],['/exports/checklist.docx?month=2026-12','PK'],['/exports/checklist.pdf?id='+check.id,'%PDF']]){const r=await req(url,{cookie:cookies[0]});assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());assert.ok(b.toString('ascii',0,signature.length)===signature,url);}
 const viewer=await login('viewer');assert.equal((await req('/records/activity',{cookie:viewer,method:'POST',body:{rows:[]}})).status,403);assert.equal((await req('/users',{cookie:cookies[0]})).status,403);assert.equal((await req('/records')).status,401);assert.equal((await req('/cells/attendance',{cookie:cookies[0],method:'PUT',body:cell,headers:{Origin:'https://example.org'}})).status,403);
 const count=Object.keys((await app.store.snapshot()).state.records).length;await app.close();app=await createServer({mode,dir,pool});assert.equal(Object.keys((await app.store.snapshot()).state.records).length,count);await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 }finally{for(const w of sockets)w.terminate();if(app)await app.close();if(pool)await pool.end();await fs.rm(dir,{recursive:true,force:true});}
});
