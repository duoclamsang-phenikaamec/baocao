import test from 'node:test';
import assert from 'node:assert/strict';
import {IDLE_LIMIT,isIdle,monitorConnection,ensureWritable} from '../../frontend/src/lib/connection.js';
test('idle cutoff blocks writes only after twelve minutes without interaction',()=>{
 const now=Date.now,win=globalThis.window,doc=globalThis.document;let time=1000000,paused='',monitor;
 const listeners=new Map();globalThis.window={addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:()=>{},dispatchEvent:()=>{}};
 globalThis.document={addEventListener:(k,v)=>listeners.set(k,v),removeEventListener:()=>{}};
 Date.now=()=>time;
 try{
  assert.equal(isIdle(time,time+IDLE_LIMIT-1),false);assert.equal(isIdle(time,time+IDLE_LIMIT),true);
  monitor=monitorConnection(v=>paused=v);monitor.setOnline(true);
  time+=IDLE_LIMIT-1;assert.doesNotThrow(()=>ensureWritable('/records/activity','POST'));
  listeners.get('pointerdown')({isTrusted:true});time+=IDLE_LIMIT-1;
  assert.doesNotThrow(()=>ensureWritable('/cells/attendance','PUT'));assert.equal(paused,'');
  time+=1;assert.throws(()=>ensureWritable('/cells/attendance','PUT'));assert.equal(paused,'idle');
  assert.doesNotThrow(()=>ensureWritable('/edit-locks','DELETE'));assert.throws(()=>ensureWritable('/records/activity','POST'));
 }finally{monitor?.stop();Date.now=now;globalThis.window=win;globalThis.document=doc;}
});
