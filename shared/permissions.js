export const canCreateRecord=user=>user?.role==='admin'||user?.role==='pharmacist'&&!!user.pharmacist;
export const canEditRecord=(user,record)=>user?.role==='admin'||user?.role==='pharmacist'&&!!user.pharmacist&&record?.participants?.includes(user.pharmacist);
export const canEditAttendance=(user,code)=>user?.role==='admin'||user?.role==='pharmacist'&&user.pharmacist===code;
export const canEditMetric=(user,kind,code,assignments)=>user?.role==='admin'||user?.role==='pharmacist'&&!!user.pharmacist&&Object.values(assignments||{}).some(a=>a.active!==false&&a.pharmacist===user.pharmacist&&a.type===(kind==='patients'?'ward':'specialty')&&a.code===code);
export const recordKey=id=>JSON.stringify(['record',id]);
export const metricKey=(kind,month,code)=>JSON.stringify(['metric',kind,month,code]);
