import {ensureWritable,noteContact,noteFailure} from './connection.js';
export async function api(path,options={}){
  const {body,headers,...rest}=options;const raw=body instanceof Blob;
  ensureWritable(path,rest.method);let r;try{r=await fetch('/api'+path,{credentials:'same-origin',...rest,signal:rest.signal?AbortSignal.any([rest.signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000),headers:{...(body&&!raw?{'Content-Type':'application/json'}:{}),...(raw?{'Content-Type':body.type}:{}),...headers},...(body!==undefined?{body:raw?body:JSON.stringify(body)}:{})});}catch(e){noteFailure();throw Error(rest.method&&!['GET','HEAD'].includes(rest.method)?'Chưa xác nhận kết quả lưu. Hãy kiểm tra lại dữ liệu sau khi kết nối.':'Không thể kết nối máy chủ.');}
  if(r.status>=500){noteFailure();}else if((r.headers.get('content-type')||'').includes('application/json'))noteContact();else{noteFailure();throw Error('Máy chủ chưa sẵn sàng. Vui lòng làm mới trang.');}
  if(!r.ok){const j=await r.json().catch(()=>({}));const error=new Error(j.error||'Yêu cầu thất bại');error.status=r.status;throw error;}
  return r.json();
}
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
export const thisMonth=()=>today().slice(0,7);
export const fmt=v=>v===null||v===undefined?'—':typeof v==='number'?v.toLocaleString('vi-VN'):v;
export const pct=v=>v==null?'—':fmt(v)+'%';
export const cat=(meta,type,active=true)=>meta.catalog.filter(x=>x.type===type&&(!active||x.active!==false));
export const label=(meta,type,code)=>cat(meta,type,false).find(x=>x.code===code)?.label||code||'—';
export const query=o=>'?'+new URLSearchParams(Object.entries(o).filter(([,v])=>v!==undefined&&v!==null)).toString();
