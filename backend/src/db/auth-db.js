import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function openAuth(file){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, pharmacist TEXT UNIQUE, role TEXT NOT NULL CHECK(role IN ('admin','pharmacist','viewer')), hash TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);`);
  return {
    findUserByUsername:username=>db.prepare('SELECT * FROM users WHERE username=? COLLATE NOCASE').get(username),
    findUser:id=>db.prepare('SELECT * FROM users WHERE id=?').get(id),
    count:()=>db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    list:()=>db.prepare('SELECT * FROM users ORDER BY username').all(),
    insert:u=>db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run(u.id,u.username,u.name,u.pharmacist,u.role,u.hash,+u.enabled),
    resolveSession:(hash,now)=>db.prepare('SELECT u.*,s.hash AS session_hash FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>? AND u.enabled=1').get(hash,now)||null,
    createSession:(hash,id,expires,now)=>{db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash,id,expires);},
    revokeSession:hash=>db.prepare('DELETE FROM sessions WHERE hash=?').run(hash),
    changePassword:(id,hash,session)=>{db.exec('BEGIN');try{db.prepare('UPDATE users SET hash=? WHERE id=?').run(hash,id);db.prepare('DELETE FROM sessions WHERE user_id=? AND hash<>?').run(id,session);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}},
    updateUser:(id,{hash,enabled})=>{db.exec('BEGIN');try{if(hash)db.prepare('UPDATE users SET hash=? WHERE id=?').run(hash,id);if(typeof enabled==='boolean')db.prepare('UPDATE users SET enabled=? WHERE id=?').run(+enabled,id);if(hash||enabled===false)db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}},
    bootstrap:async u=>{if(db.prepare('SELECT COUNT(*) AS n FROM users').get().n>0)return false;db.prepare('INSERT INTO users VALUES (?,?,?,?,?,?,?)').run(u.id,u.username,u.name,u.pharmacist,u.role,u.hash,+u.enabled);return true;},
    close:()=>db.close()
  };
}
export function postgresAuth(pool){
  const q=(sql,args=[])=>pool.query(sql,args),one=async(sql,args)=>(await q(sql,args)).rows[0]||null;
  const insert=(db,u)=>db.query('insert into dls_private.users(id,username,name,pharmacist,role,hash,enabled) values($1,$2,$3,$4,$5,$6,$7)',[u.id,u.username,u.name,u.pharmacist,u.role,u.hash,!!u.enabled]);
  const txn=async fn=>{const c=await pool.connect();try{await c.query('begin');const result=await fn(c);await c.query('commit');return result;}catch(e){await c.query('rollback').catch(()=>{});throw e;}finally{c.release();}};
  return {
    findUserByUsername:username=>one('select * from dls_private.users where lower(username)=lower($1)',[username]),
    findUser:id=>one('select * from dls_private.users where id=$1',[id]),
    count:async()=>Number((await one('select count(*) as n from dls_private.users')).n),
    list:async()=>(await q('select * from dls_private.users order by lower(username)')).rows,
    insert:u=>insert(pool,u),
    resolveSession:(hash,now)=>one('select u.*,s.hash as session_hash from dls_private.sessions s join dls_private.users u on u.id=s.user_id where s.hash=$1 and s.expires>$2 and u.enabled',[hash,now]),
    createSession:(hash,id,expires,now)=>txn(async c=>{await c.query('delete from dls_private.sessions where expires<=$1',[now]);await c.query('insert into dls_private.sessions(hash,user_id,expires) values($1,$2,$3)',[hash,id,expires]);}),
    revokeSession:hash=>q('delete from dls_private.sessions where hash=$1',[hash]),
    changePassword:(id,hash,session)=>txn(async c=>{await c.query('update dls_private.users set hash=$1 where id=$2',[hash,id]);await c.query('delete from dls_private.sessions where user_id=$1 and hash<>$2',[id,session]);}),
    updateUser:(id,{hash,enabled})=>txn(async c=>{if(hash)await c.query('update dls_private.users set hash=$1 where id=$2',[hash,id]);if(typeof enabled==='boolean')await c.query('update dls_private.users set enabled=$1 where id=$2',[enabled,id]);if(hash||enabled===false)await c.query('delete from dls_private.sessions where user_id=$1',[id]);}),
    bootstrap:u=>txn(async c=>{await c.query('select pg_advisory_xact_lock(237823014)');if(Number((await c.query('select count(*) as n from dls_private.users')).rows[0].n)!==0)return false;await insert(c,u);return true;}),
    close:async()=>{}
  };
}
