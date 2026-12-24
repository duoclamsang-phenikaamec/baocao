import {attendanceShifts,attendanceValue} from '../../../shared/attendance.js';

export const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay();

export function attendanceDayClasses(date,currentDay,entry){
  const value=attendanceValue(entry);
  return [[0,6].includes(weekday(date))?'weekend':'',date===currentDay?'current-day':'',value===.5?'day-half':value===1?'day-full':''].filter(Boolean).join(' ');
}

export function summarizeAttendanceDay(entries){
  let morning=0,afternoon=0;
  for(const entry of entries){
    const shifts=attendanceShifts(entry);
    if(shifts.morningStatus==='work')morning++;
    if(shifts.afternoonStatus==='work')afternoon++;
  }
  return {morning,afternoon,workDays:(morning+afternoon)/2};
}
