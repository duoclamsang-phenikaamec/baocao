export const attendanceStatuses=['off','work','consultation'];
export function attendanceShifts(entry){
  if(attendanceStatuses.includes(entry?.morningStatus)&&attendanceStatuses.includes(entry?.afternoonStatus))return {morningStatus:entry.morningStatus,afternoonStatus:entry.afternoonStatus};
  const value=Number(entry?.value||0);
  return {morningStatus:value>=.5?'work':'off',afternoonStatus:value===1?'work':'off'};
}
export function attendanceValue(entry){
  const {morningStatus,afternoonStatus}=attendanceShifts(entry);
  return ((morningStatus==='work'?1:0)+(afternoonStatus==='work'?1:0))/2;
}
export const nextAttendanceStatus=status=>attendanceStatuses[(attendanceStatuses.indexOf(status)+1)%attendanceStatuses.length];
