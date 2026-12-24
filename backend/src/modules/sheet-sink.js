import {GoogleAuth} from 'google-auth-library';
import {layouts} from './sheet-projection.js';

const norm=s=>String(s??'').trim().normalize('NFC').toLowerCase().replace(/[\s_]+/g,'');
const blank=v=>v===undefined||v===null||v==='';
function day(v){
 if(typeof v==='number'&&Number.isFinite(v)&&v>20000&&v<100000)return new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000).toISOString().slice(0,10);
 const s=String(v??'').trim(),iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/),local=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/),p=n=>String(n).padStart(2,'0');
 if(iso)return iso[1]+'-'+p(iso[2])+'-'+p(iso[3]);
 if(local)return local[3]+'-'+p(local[2])+'-'+p(local[1]);
 return s;
}
function period(v){
 if(typeof v==='number')return day(v).slice(0,7);
 const s=String(v??'').trim(),a=s.match(/^(\d{4})-(\d{1,2})/),b=s.match(/^(\d{1,2})\/(\d{4})$/);
 if(a)return a[1]+'-'+a[2].padStart(2,'0');if(b)return b[2]+'-'+b[1].padStart(2,'0');return day(s).slice(0,7);
}
const keyValue=(column,v)=>norm(column)==='ngay'?day(v):norm(column)==='thang'?period(v):String(v??'').trim().normalize('NFC');
const safeError=(code)=>Object.assign(Error(code),{code});
export function planTable(tab,input,commands){
 const spec=layouts[tab];if(!spec)throw safeError('UNKNOWN_TAB');
 const rows=input.map(r=>[...r]);if(!rows.length)throw safeError('HEADER_MISSING_'+tab);
 const header=rows[0],index=new Map();
 for(let i=0;i<header.length;i++){const k=norm(header[i]);if(!k)continue;if(index.has(k))throw safeError('DUPLICATE_HEADER_'+tab);index.set(k,i);}
 for(const h of spec.headers)if(!index.has(norm(h)))throw safeError('HEADER_MISMATCH_'+tab);
 const patches=new Map();
 function set(row,col,value){
  if(typeof value==='string'&&value.length>45000)throw safeError('CELL_TOO_LONG_'+tab);
  if(!rows[row])rows[row]=[];if((rows[row][col]??'')===(value??''))return;rows[row][col]=value??'';patches.set(row+':'+col,{row,col,value:value??''});
 }
 for(const h of spec.extra)if(!index.has(norm(h))){const col=Math.max(...rows.map(r=>r.length));index.set(norm(h),col);set(0,col,h);}
 const owned=[...spec.headers,...spec.extra].map(h=>index.get(norm(h)));
 const keyCols=spec.key.map(h=>index.get(norm(h)));
 function readKey(row){return spec.key.map((h,i)=>keyValue(h,row[keyCols[i]]));}
 function find(key){const wanted=spec.key.map((h,i)=>keyValue(h,key[i]));if(wanted.some(x=>!x))throw safeError('EMPTY_KEY_'+tab);return rows.slice(1).flatMap((r,i)=>readKey(r).every((x,j)=>x===wanted[j])?[i+1]:[]);}
 function clear(row){for(const c of owned)set(row,c,'');}
 function update(c){
  const found=find(c.key);if(found.length>1&&!spec.dedup)throw safeError('DUPLICATE_KEY_'+tab);
  if(c.remove){for(const row of found)clear(row);return;}
  const row=found.length?found.at(-1):rows.length;
  for(const old of found.slice(0,-1))clear(old);
  if(!found.length)for(const [h,v] of Object.entries(c.insert||{})){const col=index.get(norm(h));if(col!==undefined)set(row,col,v);}
  for(const [h,v] of Object.entries(c.values||{})){const col=index.get(norm(h));if(col===undefined)throw safeError('HEADER_MISMATCH_'+tab);if(!owned.includes(col))throw safeError('UNMANAGED_COLUMN_'+tab);set(row,col,v);}
 }
 for(const cmd of commands){
  if(cmd.group){const col=index.get(norm(cmd.group.column));if(col===undefined)throw safeError('HEADER_MISMATCH_'+tab);const group=keyValue(cmd.group.column,cmd.group.value),desired=new Set(cmd.rows.map(r=>JSON.stringify(spec.key.map((h,i)=>keyValue(h,r.key[i])))));
   for(let i=1;i<rows.length;i++)if(keyValue(cmd.group.column,rows[i][col])===group&&!desired.has(JSON.stringify(readKey(rows[i]))))clear(i);
   for(const r of cmd.rows)update(r);
  }else update(cmd);
 }
 return {patches:[...patches.values()],rowCount:rows.length,columnCount:Math.max(...rows.map(r=>r.length))};
}
const cell=value=>blank(value)?{}:{userEnteredValue:typeof value==='number'?{numberValue:value}:typeof value==='boolean'?{boolValue:value}:{stringValue:String(value)}};
function cellRequests(sheetId,patches){
 const sorted=[...patches].sort((a,b)=>a.row-b.row||a.col-b.col),requests=[];
 for(let i=0;i<sorted.length;){const start=sorted[i],values=[cell(start.value)];i++;while(i<sorted.length&&sorted[i].row===start.row&&sorted[i].col===start.col+values.length){values.push(cell(sorted[i].value));i++;}requests.push({updateCells:{start:{sheetId,rowIndex:start.row,columnIndex:start.col},rows:[{values}],fields:'userEnteredValue'}});}
 return requests;
}
export function googleSheetSink(env=process.env){
 const options={scopes:['https://www.googleapis.com/auth/spreadsheets']};
 if(env.GOOGLE_SERVICE_ACCOUNT_JSON)options.credentials=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);else if(env.GOOGLE_APPLICATION_CREDENTIALS)options.keyFile=env.GOOGLE_APPLICATION_CREDENTIALS;else throw safeError('GOOGLE_CREDENTIALS_MISSING');
 const auth=new GoogleAuth(options);
 return {async apply(spreadsheetId,commands){
  const client=await auth.getClient(),base='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(spreadsheetId),request=async(url,method='GET',data)=>(await client.request({url:base+url,method,data,timeout:30000})).data;
  const m=await request('?fields=sheets(properties(sheetId,title,gridProperties))'),sheets=new Map((m.sheets||[]).map(x=>[x.properties.title,x.properties])),ids=new Set([...sheets.values()].map(x=>x.sheetId)),tabs=[...new Set(commands.map(c=>c.tab))];
  const existing=tabs.filter(t=>sheets.has(t));
  const ranges=existing.map(t=>'ranges='+encodeURIComponent("'"+t+"'")).join('&');
  const values=existing.length?await request('/values:batchGet?'+ranges+'&valueRenderOption=FORMULA&dateTimeRenderOption=SERIAL_NUMBER'):{valueRanges:[]};
  const current=new Map(existing.map((t,i)=>[t,values.valueRanges?.[i]?.values||[]])),requests=[];
  for(const tab of tabs){
   let prop=sheets.get(tab),rows=current.get(tab),added=false;
   if(!prop){if(tab!=='TTTHUOC_NGOAITRU')throw safeError('TAB_MISSING_'+tab);if(commands.filter(c=>c.tab===tab).every(c=>c.remove))continue;let id=100;while(ids.has(id))id++;ids.add(id);prop={sheetId:id,gridProperties:{rowCount:1000,columnCount:26}};rows=[layouts[tab].headers];requests.push({addSheet:{properties:{sheetId:id,title:tab,gridProperties:{rowCount:1000,columnCount:26,frozenRowCount:1}}}});added=true;}
   const plan=planTable(tab,rows,commands.filter(c=>c.tab===tab)),grid=prop.gridProperties,sheetId=prop.sheetId;
   if(plan.rowCount>grid.rowCount)requests.push({appendDimension:{sheetId,dimension:'ROWS',length:plan.rowCount-grid.rowCount+100}});
   if(plan.columnCount>grid.columnCount)requests.push({appendDimension:{sheetId,dimension:'COLUMNS',length:plan.columnCount-grid.columnCount}});
   if(added)requests.push(...cellRequests(sheetId,layouts[tab].headers.map((value,col)=>({row:0,col,value}))));
   requests.push(...cellRequests(sheetId,plan.patches));
  }
  if(requests.length)await request(':batchUpdate','POST',{requests});
  return {requests:requests.length};
 }};
}
