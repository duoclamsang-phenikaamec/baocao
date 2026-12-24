import fs from 'node:fs/promises';
import path from 'node:path';
export class FileMedia {
  constructor(dir){this.dir=dir;}
  async init(){await fs.mkdir(this.dir,{recursive:true});}
  async put(id,owner,mime,content){await fs.writeFile(path.join(this.dir,id),content,{flag:'wx',mode:0o600});await fs.writeFile(path.join(this.dir,id+'.owner'),owner,{flag:'wx',mode:0o600});}
  async meta(id){try{return {id,owner_id:await fs.readFile(path.join(this.dir,id+'.owner'),'utf8'),mime_type:id.endsWith('.png')?'image/png':'image/jpeg'};}catch(e){if(e.code==='ENOENT')return null;throw e;}}
  async get(id){const meta=await this.meta(id);if(!meta)return null;try{return {...meta,content:await fs.readFile(path.join(this.dir,id))};}catch(e){if(e.code==='ENOENT')return null;throw e;}}
}
export class PostgresMedia {
  constructor(pool){this.pool=pool;}
  async init(){}
  async put(id,owner,mime,content){await this.pool.query('insert into dls_private.media(id,owner_id,mime_type,content) values($1,$2,$3,$4)',[id,owner,mime,content]);}
  async meta(id,client=this.pool){return (await client.query('select id,owner_id,mime_type from dls_private.media where id=$1',[id])).rows[0]||null;}
  async get(id){return (await this.pool.query('select id,owner_id,mime_type,content from dls_private.media where id=$1',[id])).rows[0]||null;}
}
