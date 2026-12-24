export const IDLE_LIMIT=12*60*1000;
export const isIdle=(last,now=Date.now())=>now-last>=IDLE_LIMIT;
let enabled=false,lastAction=Date.now(),lastContact=Date.now(),reason='',listen=()=>{},checking=false;
const pause=value=>{if(enabled&&!reason){reason=value;listen(reason);window.dispatchEvent(new Event('workspace-paused'));}};
export const noteContact=()=>{lastContact=Date.now();};
export const noteFailure=()=>pause('connection');
export function ensureWritable(path,method){
  if(!enabled||!method||['GET','HEAD','OPTIONS'].includes(method.toUpperCase())||path==='/logout'||path==='/edit-locks'&&method==='DELETE')return;
  if(isIdle(lastAction))pause('idle');
  if(reason)throw new Error('Kết nối đã tạm dừng. Vui lòng làm mới trang để tiếp tục.');
}
export function monitorConnection(onPause){
  enabled=true;reason='';lastAction=Date.now();lastContact=Date.now();listen=onPause;let disconnectedAt=0;
  const check=()=>{if(isIdle(lastAction))pause('idle');else if(disconnectedAt&&Date.now()-disconnectedAt>=15000)pause('connection');};
  const touch=e=>{if(!e.isTrusted)return;if(!reason&&isIdle(lastAction)){pause('idle');if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();return;}if(!reason)lastAction=Date.now();};
  const activeCheck=async()=>{check();if(reason||checking||Date.now()-lastAction>60000||Date.now()-lastContact<10*60*1000)return;checking=true;try{const r=await fetch('/api/health',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok||!(await r.json()).ok)throw Error('Unavailable');noteContact();}catch{noteFailure();}finally{checking=false;}};
  const events=['pointerdown','keydown','input','wheel','touchstart'];
  for(const event of events)window.addEventListener(event,touch,true);
  document.addEventListener('visibilitychange',check);window.addEventListener('focus',check);
  const timer=setInterval(activeCheck,5000);
  return {setOnline:online=>{if(online)disconnectedAt=0;else if(!disconnectedAt)disconnectedAt=Date.now();},stop:()=>{enabled=false;listen=()=>{};clearInterval(timer);for(const event of events)window.removeEventListener(event,touch,true);document.removeEventListener('visibilitychange',check);window.removeEventListener('focus',check);}};
}
