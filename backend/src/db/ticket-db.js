import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function ticketDatabase(pool,file){
 if(pool)return {
  query:(sql,args=[])=>pool.query(sql,args),
  transaction:async fn=>{const c=await pool.connect();try{await c.query('begin');const v=await fn(c);await c.query('commit');return v;}catch(e){await c.query('rollback').catch(()=>{});throw e;}finally{c.release();}},
  lock:' for update',close:()=>{}
 };
 fs.mkdirSync(path.dirname(file),{recursive:true});
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS support_tickets(id INTEGER PRIMARY KEY AUTOINCREMENT,requester_id TEXT NOT NULL,requester_name TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,priority TEXT NOT NULL,module TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'new',assignee_id TEXT,assignee_name TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
 CREATE INDEX IF NOT EXISTS support_requester ON support_tickets(requester_id,updated_at);
 CREATE INDEX IF NOT EXISTS support_queue ON support_tickets(status,updated_at);
 CREATE TABLE IF NOT EXISTS support_ticket_entries(id INTEGER PRIMARY KEY AUTOINCREMENT,ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,actor_id TEXT NOT NULL,actor_name TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',details TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS support_entries ON support_ticket_entries(ticket_id,id);
 CREATE TABLE IF NOT EXISTS support_ticket_attachments(id TEXT PRIMARY KEY,ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,uploader_id TEXT NOT NULL,name TEXT NOT NULL,mime_type TEXT NOT NULL,content BLOB NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS support_attachments ON support_ticket_attachments(ticket_id);`);
 let pending=Promise.resolve();
 const serial=fn=>{const next=pending.then(fn);pending=next.catch(()=>{});return next;};
 const query=(sql,args=[])=>{
  const ordered=[];sql=sql.replace(/dls_private\./g,'').replace(/\$(\d+)/g,(_,n)=>{ordered.push(args[Number(n)-1]);return '?';});
  return {rows:db.prepare(sql).all(...ordered)};
 };
 return {query:(sql,args)=>serial(()=>query(sql,args)),transaction:fn=>serial(async()=>{db.exec('BEGIN IMMEDIATE');try{const v=await fn({query});db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}}),lock:'',close:()=>db.close()};
}
