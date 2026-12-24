import pg from 'pg';
import fs from 'node:fs';
export function openPostgres(env=process.env){
  if(!env.DATABASE_URL)throw Error('DATABASE_URL is required');
  const u=new URL(env.DATABASE_URL);
  if(!['postgres:','postgresql:'].includes(u.protocol))throw Error('Invalid PostgreSQL connection string');
  const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
  if(env.PG_SSL==='false'&&!local)throw Error('TLS can only be disabled for a local PostgreSQL server');
  for(const k of ['sslmode','sslrootcert','sslcert','sslkey'])u.searchParams.delete(k);
  const ca=env.DATABASE_CA|| (env.DATABASE_CA_FILE?fs.readFileSync(env.DATABASE_CA_FILE,'utf8'):undefined);
  return new pg.Pool({connectionString:u.toString(),ssl:env.PG_SSL==='false'?false:{rejectUnauthorized:true,...(ca?{ca}: {})},max:Math.max(1,Math.min(10,Number(env.PG_POOL_MAX)||5)),connectionTimeoutMillis:10000,idleTimeoutMillis:20000,application_name:'dls-workspace'});
}
