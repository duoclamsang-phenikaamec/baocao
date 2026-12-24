import {useEffect,useRef,useState} from 'react';
import {api} from './api.js';
export const lockFor=(locks,key)=>locks?.find(x=>x.key===key);
export const releaseLease=lease=>lease?api('/edit-locks',{method:'DELETE',body:lease,keepalive:true}).catch(()=>{}):Promise.resolve();
export function useEditLease(){
  const current=useRef(null),requesting=useRef(false),mounted=useRef(true),[lease,setLease]=useState(null),[lost,setLost]=useState(false),[acquiring,setAcquiring]=useState(false);
  const close=()=>{const old=current.current;current.current=null;setLease(null);setLost(false);return releaseLease(old);};
  const acquire=async target=>{if(requesting.current||current.current)return null;requesting.current=true;setAcquiring(true);try{const next=await api('/edit-locks',{method:'POST',body:target});if(!mounted.current){await releaseLease(next);return null;}current.current=next;setLease(next);setLost(false);return next;}finally{requesting.current=false;if(mounted.current)setAcquiring(false);}};
  useEffect(()=>{mounted.current=true;const end=()=>{void releaseLease(current.current);current.current=null;};const pause=()=>{if(current.current){void releaseLease(current.current);current.current=null;setLost(true);}};window.addEventListener('pagehide',end);window.addEventListener('workspace-paused',pause);return()=>{mounted.current=false;window.removeEventListener('pagehide',end);window.removeEventListener('workspace-paused',pause);end();};},[]);
  useEffect(()=>{if(!lease||lost)return;let running=false;const renew=async()=>{if(running||current.current!==lease)return;running=true;try{await api('/edit-locks',{method:'PUT',body:lease});}catch(e){if(current.current===lease&&(e.status===423||e.status===401))setLost(true);}finally{running=false;}};const timer=setInterval(renew,25000);return()=>clearInterval(timer);},[lease,lost]);
  return {lease,lost,acquiring,acquire,close};
}
