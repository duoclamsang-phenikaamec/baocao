import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import {attendanceShifts,attendanceValue} from '../../../shared/attendance.js';

const collections = ['records','attendance','metrics','catalog','assignments','criteria'];
export const emptyState = () => Object.fromEntries(collections.map(k=>[k,{}]));
export const compound = (...xs) => JSON.stringify(xs);
export class DomainError extends Error {
  constructor(message,status=400){super(message);this.status=status;}
}
export function apply(state, ops){
  for(const {collection,id,value} of ops){
    if(!collections.includes(collection)) throw new Error('Invalid collection');
    if(value===null) delete state[collection][id]; else if(collection==='attendance'){const shifts=attendanceShifts(value);state[collection][id]={...value,...shifts,value:attendanceValue(shifts)};}else state[collection][id]=value;
  }
}
export class FileJournal {
  constructor(file){this.file=file;}
  async load(){await fs.mkdir(path.dirname(this.file),{recursive:true});try{return (await fs.readFile(this.file,'utf8')).split('\n').filter(Boolean).map(JSON.parse);}catch(e){if(e.code==='ENOENT')return [];throw e;}}
  async append(event){await fs.appendFile(this.file,JSON.stringify(event)+'\n',{mode:0o600,flush:true});}
}
export class GoogleJournal {
  constructor({sheetId,credentials,tab='DLS_EVENTS'}){
    if(!sheetId || !credentials) throw new Error('GOOGLE_SHEET_ID and GOOGLE_APPLICATION_CREDENTIALS are required');
    this.auth=new GoogleAuth({keyFile:credentials,scopes:['https://www.googleapis.com/auth/spreadsheets']});
    this.base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(sheetId);
    this.tab=tab;this.range=encodeURIComponent("'"+tab.replaceAll("'","''")+"'!A:F");
  }
  async request(url,method='GET',data){const c=await this.auth.getClient();const r=await c.request({url:this.base+url,method,data,timeout:30000});return r.data;}
  async load(){
    const meta=await this.request('?fields=sheets.properties.title');
    if(!meta.sheets.some(s=>s.properties.title===this.tab))throw new Error('Missing app-owned sheet tab: '+this.tab);
    const d=await this.request('/values/'+this.range);
    const rows=d.values||[];
    if(!rows.length) return [];
    if(rows[0][0]!=='event_id')throw new Error('Invalid event sheet header');
    const groups=new Map();
    for(const [id,at,actor,index,total,chunk] of rows.slice(1)){
      if(!id)continue;
      if(!groups.has(id))groups.set(id,{id,at,actor,parts:[],total:Number(total)});
      const g=groups.get(id);g.parts[Number(index)]=chunk;
    }
    return [...groups.values()].map(g=>{
      if(g.parts.length!==g.total||Array.from({length:g.total},(_,i)=>g.parts[i]).some(v=>v===undefined))throw new Error('Incomplete event '+g.id);
      return {id:g.id,at:g.at,actor:g.actor,ops:JSON.parse(g.parts.join(''))};
    });
  }
  async append(e){
    const chars=Array.from(JSON.stringify(e.ops)), size=18000, rows=[];
    for(let i=0;i<chars.length;i+=size)rows.push([e.id,e.at,e.actor,i/size,Math.ceil(chars.length/size),chars.slice(i,i+size).join('')]);
    await this.request('/values/'+this.range+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:rows});
  }
}
export class Store {
  constructor(journal){this.journal=journal;this.state=emptyState();this.tail=Promise.resolve();this.revision=0;this.blocked=false;this.listeners=new Set();this.events=[];}
  async init(){const events=await this.journal.load();const seen=new Set();for(const event of events){if(seen.has(event.id))continue;seen.add(event.id);apply(this.state,event.ops);this.events.push(event);}this.revision=this.events.length;}
  async snapshot(){return {state:this.state,revision:this.revision};}
  async audit(limit=200){return this.events.slice(-limit).reverse();}
  async checkRevision(){return this.revision;}
  values(c){return Object.values(this.state[c]);}
  get(c,id){return this.state[c][id];}
  transact(actor,fn){
    const run=async()=>{
      if(this.blocked)throw new DomainError('Lưu trữ cần được kiểm tra và kết nối lại',503);
      const {ops,result}=await fn(this.state);
      if(!ops.length)return result;
      const event={id:randomUUID(),at:new Date().toISOString(),actor,ops};
      try{await this.journal.append(event);}catch(e){this.blocked=true;console.error('Storage write failed',e.code||e.name);throw new DomainError('Không xác nhận được kết quả lưu. Vui lòng liên hệ quản trị viên; không gửi lại.',503);}
      apply(this.state,ops);this.events.push(event);this.revision++;
      for(const listener of this.listeners){try{listener({type:'changed',revision:this.revision,collections:[...new Set(ops.map(o=>o.collection))]});}catch{}}
      return result;
    };
    const promise=this.tail.then(run);this.tail=promise.catch(()=>{});return promise;
  }
}
