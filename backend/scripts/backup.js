import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {backup,DatabaseSync} from 'node:sqlite';
import {GoogleJournal,FileJournal,Store} from '../src/db/store.js';
const mode=process.env.DATA_PROVIDER||'postgres',dir=process.env.DATA_DIR||path.resolve('data'),target=path.resolve(process.argv[2]||'backups',new Date().toISOString().replaceAll(':','-'));
fs.mkdirSync(target,{recursive:true,mode:0o700});
if(mode==='postgres'){
 if(!process.env.DATABASE_URL)throw Error('DATABASE_URL is required');
 const u=new URL(process.env.DATABASE_URL),local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
 if(process.env.PG_SSL==='false'&&!local)throw Error('TLS required for remote database');
 const env={...process.env,PGHOST:u.hostname.replace(/^\[|\]$/g,''),PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGDATABASE:decodeURIComponent(u.pathname.slice(1))||'postgres',PGSSLMODE:process.env.PG_SSL==='false'?'disable':'verify-full'};
 delete env.DATABASE_URL;
 if(process.env.DATABASE_CA_FILE)env.PGSSLROOTCERT=process.env.DATABASE_CA_FILE;
 else if(process.env.DATABASE_CA){const ca=path.join(target,'ca.pem');fs.writeFileSync(ca,process.env.DATABASE_CA,{mode:0o600});env.PGSSLROOTCERT=ca;}
 else env.PGSSLROOTCERT='system';
 const backupFile=path.join(target,'dls_private.dump');
 const r=spawnSync('pg_dump',['--schema=dls_private','--format=custom','--no-owner','--no-privileges','--file='+backupFile],{env,stdio:['ignore','ignore','pipe']});
 if(r.error||r.status!==0){fs.rmSync(backupFile,{force:true});throw Error('PostgreSQL backup failed; check pg_dump installation and TLS settings');}
 fs.chmodSync(backupFile,0o600);
}else{
 if(!['demo','google'].includes(mode))throw Error('Invalid DATA_PROVIDER');
 const journal=mode==='google'?new GoogleJournal({sheetId:process.env.GOOGLE_SHEET_ID,credentials:process.env.GOOGLE_APPLICATION_CREDENTIALS,tab:process.env.GOOGLE_EVENT_TAB||'DLS_EVENTS'}):new FileJournal(path.join(dir,'demo.jsonl'));
 const s=new Store(journal);await s.init();fs.writeFileSync(path.join(target,'events.json'),JSON.stringify(s.events),{mode:0o600});const db=new DatabaseSync(path.join(dir,'accounts.sqlite'),{readOnly:true});await backup(db,path.join(target,'accounts.sqlite'));db.close();const ticketFile=path.join(dir,'tickets.sqlite');if(fs.existsSync(ticketFile)){const tickets=new DatabaseSync(ticketFile,{readOnly:true});try{await backup(tickets,path.join(target,'tickets.sqlite'));}finally{tickets.close();}}if(fs.existsSync(path.join(dir,'media')))fs.cpSync(path.join(dir,'media'),path.join(target,'media'),{recursive:true});
}
console.log(target);
