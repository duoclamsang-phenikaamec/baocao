import {randomUUID} from 'node:crypto';
import {DomainError} from '../db/store.js';

export class EditLeases {
  constructor(pool){this.pool=pool;this.rows=new Map();this.listeners=new Set();this.signature='';}
  error(name){return new DomainError(name?'Đang được '+name+' chỉnh sửa. Vui lòng chờ.':'Phiên chỉnh sửa đã hết hạn. Vui lòng mở lại.',423);}
  publicRow(r){return {key:r.resource_key,userId:r.user_id,name:r.user_name};}
  active(r){return r&&new Date(r.expires_at).getTime()>Date.now();}
  matches(r,user,token){return this.active(r)&&r.user_id===user.id&&r.session_hash===user.session_hash&&r.token===token;}
  async list(){if(this.pool)return (await this.pool.query('select resource_key,user_id,user_name from dls_private.edit_leases where expires_at>clock_timestamp() order by resource_key')).rows.map(r=>this.publicRow(r));return [...this.rows.values()].filter(r=>this.active(r)).sort((a,b)=>a.resource_key.localeCompare(b.resource_key)).map(r=>this.publicRow(r));}
  async changed(){const rows=await this.list(),signature=JSON.stringify(rows);if(signature!==this.signature){this.signature=signature;for(const fn of this.listeners){try{fn({type:'locks',rows});}catch{}}}return rows;}
  async acquire(key,user,client){
    const token=randomUUID(),row={resource_key:key,user_id:user.id,user_name:user.name,session_hash:user.session_hash,token,expires_at:new Date(Date.now()+90000)};
    if(this.pool){
      const result=await client.query("insert into dls_private.edit_leases(resource_key,user_id,user_name,session_hash,token,expires_at) values($1,$2,$3,$4,$5,clock_timestamp()+interval '90 seconds') on conflict(resource_key) do update set user_id=excluded.user_id,user_name=excluded.user_name,session_hash=excluded.session_hash,token=excluded.token,expires_at=excluded.expires_at where dls_private.edit_leases.expires_at<=clock_timestamp() returning token",[key,user.id,user.name,user.session_hash,token]);
      if(!result.rows.length){const old=(await client.query('select user_name from dls_private.edit_leases where resource_key=$1',[key])).rows[0];throw this.error(old?.user_name);}
    }else{const old=this.rows.get(key);if(this.active(old))throw this.error(old.user_name);this.rows.set(key,row);}
    return {key,token};
  }
  async assert(key,user,token,client){
    if(typeof token!=='string'||!/^[-0-9a-f]{36}$/i.test(token))throw this.error();
    if(this.pool){const r=(await client.query('select user_id,session_hash,token,expires_at,user_name from dls_private.edit_leases where resource_key=$1 and expires_at>clock_timestamp() for update',[key])).rows[0];if(!r||r.user_id!==user.id||r.session_hash!==user.session_hash||r.token!==token)throw this.error(r?.user_name);}
    else{const r=this.rows.get(key);if(!this.matches(r,user,token))throw this.error(this.active(r)?r.user_name:undefined);}
  }
  async renew(key,user,token){
    if(typeof key!=='string'||key.length>1000||typeof token!=='string'||!/^[-0-9a-f]{36}$/i.test(token))throw this.error();
    if(this.pool){const r=await this.pool.query("update dls_private.edit_leases set expires_at=clock_timestamp()+interval '90 seconds' where resource_key=$1 and user_id=$2 and session_hash=$3 and token::text=$4 and expires_at>clock_timestamp() returning token",[key,user.id,user.session_hash,token]);if(!r.rows.length)throw this.error();}
    else{const r=this.rows.get(key);if(!this.matches(r,user,token))throw this.error();r.expires_at=new Date(Date.now()+90000);}
    return {ok:true};
  }
  async release(key,user,token){
    if(typeof key!=='string'||key.length>1000||typeof token!=='string'||!/^[-0-9a-f]{36}$/i.test(token))return {ok:true};
    if(this.pool)await this.pool.query('delete from dls_private.edit_leases where resource_key=$1 and user_id=$2 and session_hash=$3 and token::text=$4',[key,user.id,user.session_hash,token]);
    else{const r=this.rows.get(key);if(r&&r.user_id===user.id&&r.session_hash===user.session_hash&&r.token===token)this.rows.delete(key);}
    await this.changed();return {ok:true};
  }
}
