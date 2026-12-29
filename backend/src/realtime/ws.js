import {WebSocketServer,WebSocket} from 'ws';
export function realtime(server,auth,store,locks,allowedOrigin,tickets){
  let closing=false,checking=false;
  const wss=new WebSocketServer({noServer:true,maxPayload:4096});
  const send=(ws,p)=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(p));};
  const reject=socket=>{if(!socket.destroyed){socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');socket.destroy();}};
  server.on('upgrade',async(req,socket,head)=>{
    const origin=req.headers.origin;
    if(req.url!=='/ws'||(origin&&origin!==allowedOrigin&&origin!==('http://'+req.headers.host)&&origin!==('https://'+req.headers.host)))return reject(socket);
    socket.on('error',()=>{});
    try{const user=await auth.resolve(req);if(!user||closing||socket.destroyed)return reject(socket);
      wss.handleUpgrade(req,socket,head,ws=>{ws.request=req;ws.user=user;wss.emit('connection',ws);});
    }catch{return reject(socket);}
  });
  const presence=()=>{if(closing)return;const count=new Set([...wss.clients].map(c=>c.user?.id).filter(Boolean)).size;for(const ws of wss.clients)send(ws,{type:'presence',count});};
  wss.on('connection',ws=>{ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('close',presence);ws.on('error',()=>{});send(ws,{type:'ready',revision:store.revision});presence();});
  const broadcast=e=>{for(const ws of wss.clients)send(ws,e);};store.listeners.add(broadcast);locks.listeners.add(broadcast);
  const ticketUpdate=({requesterId})=>{for(const ws of wss.clients)if(ws.user.role==='admin'||ws.user.id===requesterId)send(ws,{type:'tickets'});};tickets?.listeners.add(ticketUpdate);
  const revoke=condition=>{for(const ws of wss.clients){if((condition.session&&ws.user.session_hash===condition.session)||(condition.userId&&ws.user.id===condition.userId&&ws.user.session_hash!==condition.except))ws.close(4001,'Session expired');}};auth.revokeListeners.add(revoke);
  const timer=setInterval(async()=>{if(closing||checking)return;checking=true;
    try{for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}const user=await auth.resolve(ws.request);if(!user){ws.terminate();continue;}ws.user=user;ws.alive=false;ws.ping();}presence();}catch{}finally{checking=false;}
  },20000);timer.unref();
  const poll=setInterval(()=>{if(!closing){store.checkRevision().catch(()=>{});locks.changed().catch(()=>{});}},2500);poll.unref();
  return ()=>{closing=true;clearInterval(timer);clearInterval(poll);auth.revokeListeners.delete(revoke);store.listeners.delete(broadcast);locks.listeners.delete(broadcast);tickets?.listeners.delete(ticketUpdate);for(const ws of wss.clients)ws.terminate();wss.close();};
}
