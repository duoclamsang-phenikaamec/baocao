import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceDayClasses,summarizeAttendanceDay} from '../../frontend/src/lib/attendance-display.js';

test('attendance colors preserve half days, full days, weekends and today',()=>{
  const today='2026-12-24';
  assert.equal(attendanceDayClasses(today,today),'current-day');
  assert.equal(attendanceDayClasses(today,today,{morningStatus:'work',afternoonStatus:'off'}),'current-day day-half');
  assert.equal(attendanceDayClasses('2026-12-23',today,{morningStatus:'consultation',afternoonStatus:'work'}),'day-half');
  assert.equal(attendanceDayClasses('2026-12-25',today,{morningStatus:'work',afternoonStatus:'work'}),'day-full');
  assert.equal(attendanceDayClasses('2026-12-26',today,{value:1}),'weekend day-full');
  assert.equal(attendanceDayClasses('2026-12-27','2026-12-27',{value:.5}),'weekend current-day day-half');
  assert.equal(attendanceDayClasses('2026-12-23',today,{morningStatus:'consultation',afternoonStatus:'consultation'}),'');
});

test('daily staffing total counts worked shifts only',()=>{
  assert.deepEqual(summarizeAttendanceDay([
    {morningStatus:'work',afternoonStatus:'work'},
    {morningStatus:'work',afternoonStatus:'consultation'},
    {morningStatus:'off',afternoonStatus:'work'},
    {value:.5},
    {morningStatus:'consultation',afternoonStatus:'consultation'},
    undefined,
  ]),{morning:3,afternoon:2,workDays:2.5});
  assert.deepEqual(summarizeAttendanceDay([]),{morning:0,afternoon:0,workDays:0});
});
