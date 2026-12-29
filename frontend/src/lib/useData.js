import {useEffect,useState,useRef} from 'react';
import {api} from './api.js';
export function useData(path,revision=0){
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),seq=useRef(0);
  useEffect(()=>{let alive=true;const n=++seq.current;setBusy(true);setError('');api(path).then(d=>{if(alive&&seq.current===n)setData(d);}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setBusy(false);});return()=>{alive=false;};},[path,revision]);
  return {data,error,busy};
}
export function useRealtime(enabled){
  const [revision,setRevision]=useState(0),[online,setOnline]=useState(false),[presence,setPresence]=useState(0),[lockRevision,setLockRevision]=useState(0),[ticketRevision,setTicketRevision]=useState(0);
  useEffect(()=>{if(!enabled)return;let ws,timer,done=false,delay=500;const connect=()=>{ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/ws');ws.onopen=()=>{delay=500;setOnline(true);setRevision(v=>v+1);setLockRevision(v=>v+1);setTicketRevision(v=>v+1);};ws.onmessage=e=>{try{const x=JSON.parse(e.data);if(x.type==='changed')setRevision(v=>v+1);if(x.type==='tickets')setTicketRevision(v=>v+1);if(x.type==='locks')setLockRevision(v=>v+1);if(x.type==='presence')setPresence(x.count);}catch{}};ws.onclose=()=>{setOnline(false);if(!done){timer=setTimeout(connect,delay);delay=Math.min(10000,delay*2);}};ws.onerror=()=>ws.close();};connect();return()=>{done=true;clearTimeout(timer);ws?.close();setOnline(false);};},[enabled]);
  return {revision,online,presence,lockRevision,ticketRevision,refreshTickets:()=>setTicketRevision(v=>v+1),refresh:()=>setRevision(v=>v+1)};
}
