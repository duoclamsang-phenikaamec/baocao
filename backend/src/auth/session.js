import {randomBytes,randomUUID,scryptSync,scrypt,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {DomainError} from '../db/store.js';
export const cleanUser=u=>({id:u.id,username:u.username,name:u.name,pharmacist:u.pharmacist,role:u.role,enabled:!!u.enabled});
const hashToken=t=>createHash('sha256').update(t).digest('hex');
const asyncScrypt=promisify(scrypt);
export function passwordHash(password){if(typeof password!=='string'||password.length<1||password.length>256)throw new DomainError('Mật khẩu không được để trống và tối đa 256 ký tự');const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
const dummy=passwordHash(randomBytes(24).toString('hex'));
export async function verifyPassword(password,hash){
  if(typeof password!=='string'||password.length>256||typeof hash!=='string')return false;
  const [s,h]=hash.split(':');if(!/^[a-f0-9]{32}$/.test(s)||!/^[a-f0-9]{128}$/.test(h))return false;
  return timingSafeEqual(Buffer.from(h,'hex'),await asyncScrypt(password,s,64));
}
export function makeUser({username,name,pharmacist,role,password}){
  username=String(username||'').trim();name=String(name||'').trim();
  if(!/^[a-zA-Z0-9._-]{3,40}$/.test(username)||!name||name.length>200||!['admin','pharmacist','viewer'].includes(role))throw new DomainError('Tài khoản hoặc vai trò không hợp lệ');
  if(role==='pharmacist'&&!pharmacist)throw new DomainError('Cần liên kết mã dược sĩ');
  return {id:randomUUID(),username,name,pharmacist:pharmacist||null,role,hash:passwordHash(password),enabled:true};
}
export async function createUser(db,input){
  const u=makeUser(input);
  try{await db.insert(u);}catch(e){if(e.code==='23505'||e.code?.includes('CONSTRAINT')||e.message.includes('UNIQUE'))throw new DomainError('Tài khoản hoặc mã dược sĩ đã tồn tại',409);throw e;}
  return cleanUser(u);
}
export function createAuth(db,secure=false){
  const TTL=12*60*60*1000;const attempts=new Map();const revokeListeners=new Set();
  const resolve=async req=>{
    const cookie=(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith('dls_session='));
    if(!cookie)return null;const token=cookie.slice(12);
    if(!/^[a-f0-9]{64}$/.test(token))return null;
    return await db.resolveSession(hashToken(token),Date.now());
  };
  const requireAuth=async(req,res,next)=>{const u=await resolve(req);if(!u)return res.status(401).json({error:'Phiên đăng nhập hết hạn'});req.user=u;next();};
  const login=async(req,res)=>{
    const key=req.ip;const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);
    const entry=attempts.get(key)||{count:0,until:now+600000};if(entry.count>=15)throw new DomainError('Quá nhiều lần đăng nhập. Thử lại sau.',429);
    entry.count++;attempts.set(key,entry);
    const u=await db.findUserByUsername(String(req.body.username||''));
    if(!await verifyPassword(req.body.password,u?.hash||dummy)||!u?.enabled)throw new DomainError('Tên đăng nhập hoặc mật khẩu không đúng',401);
    attempts.delete(key);
    const token=randomBytes(32).toString('hex');await db.createSession(hashToken(token),u.id,now+TTL,now);
    res.cookie('dls_session',token,{httpOnly:true,sameSite:'strict',secure,maxAge:TTL,path:'/'}).json(cleanUser(u));
  };
  const revoke=condition=>{for(const fn of revokeListeners)try{fn(condition);}catch{}};
  const logout=async(req,res)=>{await db.revokeSession(req.user.session_hash);revoke({session:req.user.session_hash});res.clearCookie('dls_session',{httpOnly:true,sameSite:'strict',secure,path:'/'}).json({ok:true});};
  return {resolve,requireAuth,login,logout,revoke,revokeListeners};
}
export const writer=(req,res,next)=>req.user.role==='viewer'?res.status(403).json({error:'Bạn chỉ có quyền xem'}):next();
export const admin=(req,res,next)=>req.user.role!=='admin'?res.status(403).json({error:'Chỉ quản trị viên được thực hiện'}):next();
