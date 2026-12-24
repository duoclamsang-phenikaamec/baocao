import {openPostgres} from '../src/db/postgres-connection.js';
import {runSheetSync,sheetSyncConfig} from '../src/modules/sheet-sync.js';
import {googleSheetSink} from '../src/modules/sheet-sink.js';
if(!process.argv.includes('--apply'))throw Error('Explicit --apply is required');
const config=sheetSyncConfig(process.env);if(!config.enabled)throw Error(config.reason);
const pool=openPostgres(),sink=googleSheetSink();
try{let processed=0,synced=0;for(let i=0;i<100;i++){const r=await runSheetSync(pool,config,sink);processed+=r.processed;synced+=r.synced||0;if(!r.processed)break;}const pending=(await pool.query("select count(*)::int as n from dls_private.sheet_sync_jobs where target_key=$1 and status='pending'",[config.targetKey])).rows[0].n;console.log(JSON.stringify({processed,synced,pending}));if(pending)process.exitCode=2;}finally{await pool.end();}
