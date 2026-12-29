import express from 'express';
import helmet from 'helmet';
import http from 'node:http';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {Store,FileJournal,GoogleJournal,DomainError} from './db/store.js';
import {PostgresStore} from './db/postgres-store.js';
import {openPostgres} from './db/postgres-connection.js';
import {openAuth,postgresAuth} from './db/auth-db.js';
import {FileMedia,PostgresMedia} from './db/media.js';
import {createAuth,createUser,makeUser,cleanUser,passwordHash,verifyPassword,admin,writer} from './auth/session.js';
import {recordOps,removeRecord,upsertCell,catalogOp,month,kinds,validCatalog,interventions,excludedActivity} from './modules/domain.js';
import {dlsReport,checklistReport} from './modules/reports.js';
import {excel,word,pdf,checklistWord} from './modules/exports.js';
import {EditLeases} from './modules/edit-leases.js';
import {canEditRecord,canEditMetric,canCreateRecord,recordKey,metricKey} from '../../shared/permissions.js';
import {realtime} from './realtime/ws.js';
import {startSheetSync} from './modules/sheet-sync.js';
import {ticketDatabase} from './db/ticket-db.js';
import {Tickets} from './modules/tickets.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const validMediaId=id=>/^[-a-f0-9]{36}\.(jpg|png)$/.test(id);
const attached=(state,id)=>Object.values(state.records).some(r=>r.kind==='checklist'&&!r.deleted&&r.data.results.some(c=>c.images.includes(id)));
const list=(state,c)=>Object.values(state[c]);
export async function createServer(options={}){
  const dir=options.dir||process.env.DATA_DIR||path.join(root,'data'),mode=options.mode||process.env.DATA_PROVIDER||'postgres';
  if(!['postgres','google','demo'].includes(mode))throw Error('Unsupported DATA_PROVIDER');
  const pool=mode==='postgres'?(options.pool||openPostgres()):null;
  const journal=mode==='postgres'?null:options.journal||(mode==='google'?new GoogleJournal({sheetId:process.env.GOOGLE_SHEET_ID,credentials:process.env.GOOGLE_APPLICATION_CREDENTIALS,tab:process.env.GOOGLE_EVENT_TAB||'DLS_EVENTS'}):new FileJournal(path.join(dir,'demo.jsonl')));
  const store=pool?new PostgresStore(pool):new Store(journal);await store.init();
  const db=pool?postgresAuth(pool):openAuth(path.join(dir,'accounts.sqlite')),media=pool?new PostgresMedia(pool):new FileMedia(path.join(dir,'media'));await media.init();
  if(options.seed)await options.seed({store,db});
  if(pool&&!options.seed){
    if(await db.count()===0){
      if(!process.env.ADMIN_PASSWORD)throw Error('ADMIN_PASSWORD is required for first setup');
      await db.bootstrap(makeUser({username:process.env.ADMIN_USERNAME||'admin',name:process.env.ADMIN_NAME||'Quản trị viên',role:'admin',password:process.env.ADMIN_PASSWORD}));
    }
    const items=[...interventions,...excludedActivity,'Huỷ thuốc'];
    await store.transact('setup',s=>({ops:items.filter(code=>!Object.values(s.catalog).some(c=>c.type==='workType'&&c.code===code)).map(code=>{const id=randomUUID();return {collection:'catalog',id,value:{id,type:'workType',code,label:code,active:true,version:1}};}),result:null}),{metadataOnly:true});
  }
  const locks=new EditLeases(pool);
  const ticketDb=ticketDatabase(pool,path.join(dir,'tickets.sqlite')),tickets=new Tickets(ticketDb,db);
  const sheetSync=startSheetSync(pool,store,options.sheetSyncEnv||process.env);
  const app=express();app.disable('x-powered-by');
  if(process.env.TRUST_PROXY==='true')app.set('trust proxy',1);
  const secure=process.env.SECURE_COOKIE==='true'||process.env.NODE_ENV==='production';
  app.use(helmet({contentSecurityPolicy:{directives:{'img-src':["'self'",'data:','blob:'],'connect-src':["'self'","ws:","wss:"],'script-src':["'self'"],'style-src':["'self'","'unsafe-inline'"]}},crossOriginEmbedderPolicy:false,strictTransportSecurity:secure?undefined:false}));
  app.use(express.json({limit:'3mb'}));
  app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD','OPTIONS'].includes(req.method)){const origin=req.headers.origin;if(origin&&origin!==process.env.APP_ORIGIN&&origin!=='http://'+req.headers.host&&origin!=='https://'+req.headers.host)return res.status(403).json({error:'Nguồn yêu cầu không hợp lệ'});}next();});
  const auth=createAuth(db,secure);const api=express.Router();
  api.get('/health',async(req,res)=>{if(store.blocked)return res.status(503).json({ok:false});try{if(pool)await pool.query('select 1');res.json({ok:true});}catch{res.status(503).json({ok:false});}});
  api.post('/login',auth.login);api.use(auth.requireAuth);api.post('/logout',auth.logout);api.get('/me',(req,res)=>res.json(cleanUser(req.user)));
  api.post('/password',async(req,res)=>{if(!await verifyPassword(req.body.current,req.user.hash))throw new DomainError('Mật khẩu hiện tại không đúng');await db.changePassword(req.user.id,passwordHash(req.body.password),req.user.session_hash);auth.revoke({userId:req.user.id,except:req.user.session_hash});res.json({ok:true});});
  api.get('/users',admin,async(req,res)=>res.json((await db.list()).map(cleanUser)));
  api.post('/users',admin,async(req,res)=>{if(req.body.pharmacist){const {state}=await store.snapshot({metadataOnly:true});validCatalog(state,'pharmacist',req.body.pharmacist);}res.json(await createUser(db,req.body));});
  api.patch('/users/:id',admin,async(req,res)=>{if(!/^[a-f0-9-]{36}$/.test(req.params.id))throw new DomainError('Không tìm thấy tài khoản',404);const u=await db.findUser(req.params.id);if(!u)throw new DomainError('Không tìm thấy tài khoản',404);if(u.id===req.user.id&&req.body.enabled===false)throw new DomainError('Không thể vô hiệu hóa chính mình');const hash=req.body.password?passwordHash(req.body.password):undefined;await db.updateUser(u.id,{hash,enabled:req.body.enabled});if(hash||req.body.enabled===false)auth.revoke({userId:u.id});res.json({ok:true});});
  api.get('/tickets',async(req,res)=>res.json(await tickets.list(req.user)));
  api.get('/tickets/inbox',async(req,res)=>res.json(await tickets.inbox(req.user)));
  api.get('/tickets/agents',async(req,res)=>res.json(await tickets.agents(req.user)));
  api.post('/tickets',async(req,res)=>res.status(201).json(await tickets.create(req.user,req.body)));
  api.get('/tickets/:id',async(req,res)=>res.json(await tickets.detail(req.user,req.params.id)));
  api.patch('/tickets/:id',async(req,res)=>res.json(await tickets.update(req.user,req.params.id,req.body)));
  api.post('/tickets/:id/comments',async(req,res)=>res.status(201).json(await tickets.comment(req.user,req.params.id,req.body)));
  api.post('/tickets/:id/attachments',express.raw({type:['image/jpeg','image/png'],limit:'5mb'}),async(req,res)=>res.status(201).json(await tickets.attachment(req.user,req.params.id,req.body,req.get('Content-Type'),req.query.name)));
  api.get('/tickets/:id/attachments/:attachment',async(req,res)=>{const f=await tickets.file(req.user,req.params.id,req.params.attachment);res.type(f.mime_type).send(f.content);});
  api.get('/sheet-sync/status',admin,async(req,res)=>res.json(await sheetSync.status()));
  api.get('/audit',admin,async(req,res)=>res.json((await store.audit()).map(({id,at,actor,ops})=>({id,at,actor,changes:ops.map(o=>({collection:o.collection,id:o.id,operation:o.value?.deleted?'delete':o.value?.version>1?'update':'create'}))}))));
  api.get('/edit-locks',async(req,res)=>res.json(await locks.list()));
  api.post('/edit-locks',writer,async(req,res)=>{const o=req.body;if(!o||typeof o!=='object')throw new DomainError('Phiên chỉnh sửa không hợp lệ');const lease=await store.transact(req.user.id,async(s,client)=>{let key;if(o.type==='record'){const record=s.records[o.id];if(!record||record.deleted)throw new DomainError('Không tìm thấy bản ghi',404);if(!canEditRecord(req.user,record))throw new DomainError('Bạn không có quyền sửa bản ghi này',403);key=recordKey(record.id);}else if(o.type==='metric'&&['patients','prescriptions'].includes(o.kind)){const period=month(o.month),code=validCatalog(s,o.kind==='patients'?'ward':'specialty',o.code);if(!canEditMetric(req.user,o.kind,code,s.assignments))throw new DomainError('Bạn không được phân công khoa/chuyên khoa này',403);key=metricKey(o.kind,period,code);}else throw new DomainError('Phiên chỉnh sửa không hợp lệ');return {ops:[],result:await locks.acquire(key,req.user,client)};},o.type==='record'?{recordIds:[String(o.id)]}:{metadataOnly:true});await locks.changed().catch(()=>{});res.json(lease);});
  api.put('/edit-locks',writer,async(req,res)=>res.json(await locks.renew(req.body.key,req.user,req.body.token)));
  api.delete('/edit-locks',writer,async(req,res)=>res.json(await locks.release(req.body.key,req.user,req.body.token)));
  api.post('/records/:kind',writer,async(req,res)=>{
    const result=await store.transact(req.user.id,async(s,client)=>{
      const ret=recordOps(s,req.user,req.params.kind,req.body.rows);
      for(const r of ret.result)if(r.kind==='checklist')for(const c of r.data.results)for(const id of c.images||[]){
        const m=await media.meta(id,client),old=s.records[r.id];
        if(!m||(!old?.data.results.some(x=>x.images.includes(id))&&m.owner_id!==req.user.id))throw new DomainError('Không tìm thấy ảnh thuộc phiên nhập');
      }
      for(const input of req.body.rows)if(input.id)await locks.assert(recordKey(input.id),req.user,input.editToken,client);
      return ret;
    },{recordIds:Array.isArray(req.body.rows)?req.body.rows.map(x=>x.id).filter(Boolean):[]});for(const input of req.body.rows)if(input.id)await locks.release(recordKey(input.id),req.user,input.editToken).catch(()=>{});res.json(result);
  });
  api.delete('/records/:id',writer,async(req,res)=>{const key=recordKey(req.params.id),ret=await store.transact(req.user.id,async(s,client)=>{const result=removeRecord(s,req.user,req.params.id,req.body.version);await locks.assert(key,req.user,req.body.editToken,client);return result;},{recordIds:[req.params.id]});await locks.release(key,req.user,req.body.editToken).catch(()=>{});res.json(ret);});
  api.put('/cells/:kind',writer,async(req,res)=>{const kind=req.params.kind,body=req.body,key=kind==='attendance'?null:metricKey(kind,body.month,body.code);const ret=await store.transact(req.user.id,async(s,client)=>{const result=upsertCell(s,req.user,kind,body);if(key)await locks.assert(key,req.user,body.editToken,client);return result;});if(key)await locks.release(key,req.user,body.editToken).catch(()=>{});res.json(ret);});
  api.post('/catalog/:collection',admin,async(req,res)=>res.json(await store.transact(req.user.id,s=>catalogOp(s,req.params.collection,req.body),{metadataOnly:true})));
  api.post('/media',writer,express.raw({type:['image/jpeg','image/png'],limit:'5mb'}),async(req,res)=>{
    if(!canCreateRecord(req.user))throw new DomainError('Bạn không có quyền tải ảnh',403);
    const b=req.body;if(!Buffer.isBuffer(b)||b.length<12)throw new DomainError('Ảnh không hợp lệ');
    const jpg=b[0]===255&&b[1]===216&&b[2]===255,png=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));if(!jpg&&!png)throw new DomainError('Chỉ hỗ trợ JPEG và PNG');
    const id=randomUUID()+(jpg?'.jpg':'.png');await media.put(id,req.user.id,jpg?'image/jpeg':'image/png',b);res.json({id});
  });
  api.get('/media/:id',async(req,res)=>{const id=req.params.id;if(!validMediaId(id))throw new DomainError('Không tìm thấy',404);const m=await media.meta(id);if(!m)throw new DomainError('Không tìm thấy',404);if(m.owner_id!==req.user.id){const {state}=await store.snapshot();if(!attached(state,id))throw new DomainError('Không tìm thấy',404);}const file=await media.get(id);if(!file)throw new DomainError('Không tìm thấy',404);res.type(file.mime_type).send(file.content);});
  api.use(async(req,res,next)=>{if(req.method==='GET'){const scope={};if(req.path==='/state')scope.metadataOnly=true;else if(['/exports/checklist.pdf','/exports/checklist.docx'].includes(req.path)&&req.query.id)scope.recordIds=[String(req.query.id)];else if(req.query.month)scope.period=month(req.query.month);if(req.path==='/records'&&req.query.kind)scope.kind=String(req.query.kind);const {state,revision}=await store.snapshot(scope);req.state=state;req.revision=revision;}next();});
  api.get('/state',(req,res)=>res.json({mode,revision:req.revision,catalog:list(req.state,'catalog'),assignments:list(req.state,'assignments'),criteria:list(req.state,'criteria')}));
  api.get('/records',(req,res)=>{const {kind,month:period,pharmacist,search}=req.query;if(kind&&!kinds.includes(kind))throw new DomainError('Loại không hợp lệ');if(period)month(period);let rows=list(req.state,'records').filter(r=>!r.deleted&&(!kind||r.kind===kind)&&(!period||r.month===period)&&(!pharmacist||r.participants.includes(pharmacist)));if(search)rows=rows.filter(r=>JSON.stringify(r.data).toLowerCase().includes(String(search).toLowerCase()));res.json(rows.sort((a,b)=>(b.date||b.month).localeCompare(a.date||a.month)||b.updatedAt.localeCompare(a.updatedAt)));});
  api.get('/attendance',(req,res)=>res.json(list(req.state,'attendance').filter(x=>!req.query.month||x.date.startsWith(month(req.query.month)))));
  api.get('/metrics',(req,res)=>res.json(list(req.state,'metrics').filter(x=>(!req.query.month||x.month===month(req.query.month))&&(!req.query.kind||x.kind===req.query.kind))));
  api.get('/reports/dls',(req,res)=>res.json(dlsReport(req.state,req.query.month?month(req.query.month):'')));
  api.get('/reports/checklist',(req,res)=>res.json(checklistReport(req.state,req.query.month?month(req.query.month):'',req.query.ward||'')));
  api.get('/exports/dls.xlsx',async(req,res)=>res.attachment('BaoCao_DLS.xlsx').send(await excel(req.state,req.query.month?month(req.query.month):'')));
  api.get('/exports/checklist.docx',async(req,res)=>{
    const id=req.query.id;
    if(id){const r=req.state.records[id];if(!r||r.deleted||r.kind!=='checklist')throw new DomainError('Không tìm thấy phiếu',404);if(!r.data.templateVersion)throw new DomainError('Phiếu mẫu cũ chỉ hỗ trợ xuất PDF');return res.attachment('BangKiem_QuanLyThuoc.docx').send(await checklistWord(req.state,r));}
    res.attachment('BaoCao_TuTruc.docx').send(await word(req.state,req.query.month?month(req.query.month):'',req.query.ward||''));
  });
  api.get('/exports/checklist.pdf',async(req,res)=>{
    const {id,ward}=req.query,period=req.query.month?month(req.query.month):'';
    if(id&&(!req.state.records[id]||req.state.records[id].deleted||req.state.records[id].kind!=='checklist'))throw new DomainError('Không tìm thấy phiếu',404);
    const rows=id?[req.state.records[id]]:checklistReport(req.state,period,ward||'').rows;
    const mediaById=new Map();let totalBytes=0;
    if(req.query.images!=='0'){const files=[...new Set(rows.flatMap(r=>r.data.results.flatMap(c=>c.images)))];for(const file of files){const data=await media.get(file);if(data){totalBytes+=data.content.length;if(totalBytes>60*1024*1024)throw new DomainError('Vui lòng chọn kỳ nhỏ hơn hoặc xuất PDF không kèm ảnh',413);mediaById.set(file,data.content);}}}
    const doc=pdf(req.state,{month:period,ward,id,images:req.query.images!=='0',mediaById});res.type('application/pdf').attachment('BaoCao_TuTruc.pdf');doc.pipe(res);doc.end();
  });
  app.use('/api',api);app.use('/api',(req,res)=>res.status(404).json({error:'API không tồn tại'}));
  const dist=path.join(root,'frontend','dist');app.use(express.static(dist,{maxAge:'1h'}));app.get(/.*/,(req,res)=>res.sendFile(path.join(dist,'index.html')));
  app.use((err,req,res,next)=>{if(res.headersSent)return next(err);if(!err.status||err.status>=500)console.error('Request failed:',err.name,err.code||'');res.status(err.status||500).json({error:err.status?err.message:'Lỗi hệ thống'});});
  const server=http.createServer(app);const closeWs=realtime(server,auth,store,locks,process.env.APP_ORIGIN,tickets);
  return {app,server,store,db,close:async()=>{closeWs();await sheetSync.stop();await new Promise(resolve=>server.close(resolve));await ticketDb.close();await db.close();if(pool&&!options.pool)await pool.end();}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const instance=await createServer();const port=Number(process.env.PORT||8080),host=process.env.HOST||(process.env.NODE_ENV==='production'?'0.0.0.0':'127.0.0.1');instance.server.listen(port,host,()=>console.log('DLS server listening on '+host+':'+port));for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>instance.close().then(()=>process.exit(0)));
}
