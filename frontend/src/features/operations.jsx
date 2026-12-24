import React,{useState} from 'react';
import {ChevronLeft,ChevronRight,Save} from 'lucide-react';
import {Panel,Empty,ErrorBox,Table,Select,Input} from '../components/ui.jsx';
import {api,cat,label,thisMonth,today,query,fmt} from '../lib/api.js';
import {useData} from '../lib/useData.js';
import {attendanceShifts,attendanceValue,nextAttendanceStatus} from '../../../shared/attendance.js';
import {canEditAttendance,canEditMetric,metricKey} from '../../../shared/permissions.js';
import {useEditLease,lockFor} from '../lib/useEditLease.js';
import {attendanceDayClasses,summarizeAttendanceDay,weekday} from '../lib/attendance-display.js';
const iso=d=>d.toISOString().slice(0,10);
function daysFor(month){const [y,m]=month.split('-').map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate();return Array.from({length:n},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));}
function weekDays(date){const t=new Date(date+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);return Array.from({length:7},(_,i)=>{const d=new Date(t);d.setUTCDate(t.getUTCDate()+i);return iso(d);});}
function shift(day,n){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return iso(d);}
const shiftLabels={morning:'Sáng',afternoon:'Chiều'};
const statusLabels={off:'Nghỉ',work:'Làm việc',consultation:'Tư vấn'};
const statusSymbols={off:'·',work:'✓',consultation:'TV'};
export function Attendance({meta,user,revision,refresh,notify}){
  const [view,setView]=useState('month'),[day,setDay]=useState(today),[pending,setPending]=useState({}),[confirmed,setConfirmed]=useState({});
  const [currentDay,setCurrentDay]=useState(today);
  React.useEffect(()=>{const update=()=>setCurrentDay(today());const timer=setInterval(update,30000);window.addEventListener('focus',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update);};},[]);
  const locks=React.useRef(new Set()),period=day.slice(0,7);
  const {data,error}=useData('/attendance',revision),days=view==='month'?daysFor(period):weekDays(day),people=cat(meta,'pharmacist'),map=new Map((data||[]).map(x=>[x.pharmacist+'|'+x.date,x]));
  for(const [k,row] of Object.entries(confirmed))if((map.get(k)?.version||0)<row.version)map.set(k,row);
  React.useEffect(()=>{if(!data)return;const versions=new Map(data.map(x=>[x.pharmacist+'|'+x.date,x.version]));setConfirmed(prev=>{const next=Object.fromEntries(Object.entries(prev).filter(([k,row])=>(versions.get(k)||0)<row.version));return Object.keys(next).length===Object.keys(prev).length?prev:next;});},[data]);
  const totals=days.map(date=>summarizeAttendanceDay(people.map(p=>map.get(p.code+'|'+date))));
  const next=n=>{if(view==='week')setDay(shift(day,n*7));else{const d=new Date(period+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);setDay(iso(d));}};
  const toggle=async(code,date,shiftName)=>{
    const k=code+'|'+date;if(!canEditAttendance(user,code)||locks.current.has(k))return;
    const old=map.get(k),shifts=attendanceShifts(old),status=nextAttendanceStatus(shifts[shiftName==='morning'?'morningStatus':'afternoonStatus']);
    locks.current.add(k);setPending(p=>({...p,[k]:true}));
    try{const saved=await api('/cells/attendance',{method:'PUT',body:{pharmacist:code,date,shift:shiftName,status,version:old?.version||0}});setConfirmed(p=>({...p,[k]:saved}));refresh();}
    catch(e){notify(e.message,true);refresh();}
    finally{locks.current.delete(k);setPending(p=>{const n={...p};delete n[k];return n;});}
  };
  return <><div className="page-heading"><div><h1>Chấm công</h1><p>Theo dõi theo ca sáng và chiều</p></div></div><Panel title={view==='month'?'Tháng '+period:days[0]+' → '+days.at(-1)} actions={<><div className="segmented"><button className={view==='week'?'active':''} onClick={()=>setView('week')}>Tuần</button><button className={view==='month'?'active':''} onClick={()=>setView('month')}>Tháng</button></div><button onClick={()=>next(-1)}><ChevronLeft size={16}/></button><button onClick={()=>setDay(today())}>Hôm nay</button><button onClick={()=>next(1)}><ChevronRight size={16}/></button></>}>
    <ErrorBox message={error}/><div className="legend attendance-legend"><span><i className="dot half"/> Nửa ngày (0,5 công)</span><span><i className="dot work"/> Cả ngày (1 công)</span><span><i className="dot consultation"/> Tư vấn (0 công)</span><span><i className="dot off"/> Nghỉ</span></div>
    <div className="table-scroll"><table className="attendance attendance-shifts"><thead><tr><th>Dược sĩ</th>{days.map(d=><th key={d} className={attendanceDayClasses(d,currentDay)} aria-current={d===currentDay?'date':undefined}><small>{['CN','T2','T3','T4','T5','T6','T7'][weekday(d)]}</small><br/>{d.slice(8)}<div className="attendance-pair attendance-shift-labels"><span>Sáng</span><span>Chiều</span></div></th>)}<th>Công</th><th>Giờ T2–T6</th></tr></thead><tbody>{people.map(p=>{const work=days.reduce((a,d)=>a+attendanceValue(map.get(p.code+'|'+d)),0),hours=days.filter(d=>![0,6].includes(weekday(d))).reduce((a,d)=>a+attendanceValue(map.get(p.code+'|'+d))*8,0);return <tr key={p.code}><td>{p.label}</td>{days.map(d=>{const k=p.code+'|'+d,entry=map.get(k),shifts=attendanceShifts(entry);return <td key={d} className={attendanceDayClasses(d,currentDay,entry)}><div className="attendance-pair">{['morning','afternoon'].map(shiftName=>{const v=shifts[shiftName==='morning'?'morningStatus':'afternoonStatus'],caption=p.label+' '+d+' — '+shiftLabels[shiftName]+': '+statusLabels[v];return <button key={shiftName} className={'attendance-cell '+v} disabled={!canEditAttendance(user,p.code)||!data||pending[k]} onClick={()=>toggle(p.code,d,shiftName)} title={caption} aria-label={caption+'; chuyển sang '+statusLabels[nextAttendanceStatus(v)]}>{statusSymbols[v]}</button>})}</div></td>})}<td>{fmt(work)}</td><td>{fmt(hours)}</td></tr>})}</tbody><tfoot><tr><th scope="row">Số người</th>{days.map((date,i)=>{const total=totals[i];return <td key={date} className={attendanceDayClasses(date,currentDay)} title={'Sáng: '+fmt(total.morning)+' người · Chiều: '+fmt(total.afternoon)+' người'} aria-label={date+': '+fmt(total.workDays)+' công quy đổi'}>{data?(total.workDays?fmt(total.workDays):''):'—'}</td>})}<td></td><td></td></tr></tfoot></table></div><p className="muted">Công chuẩn: {fmt(days.reduce((n,d)=>n+(weekday(d)===6?.5:weekday(d)===0?0:1),0))} ngày. Báo cáo tỷ lệ chỉ tính giờ T2–T6.</p>{!people.length&&<Empty message="Chưa có danh mục dược sĩ"/>}</Panel></>;
}
function MetricRow({entry,kind,period,code,name,canWrite,refresh,notify,locks}){const [value,setValue]=useState(entry?.value??''),[base,setBase]=useState(entry?.version||0),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false);const current=entry?.version||0,session=useEditLease(),lock=lockFor(locks,metricKey(kind,period,code));
  const start=async()=>{try{await session.acquire({type:'metric',kind,month:period,code});}catch(e){notify(e.message,true);}};
  const cancel=()=>{setDirty(false);void session.close();};
  React.useEffect(()=>{if(!dirty){setValue(entry?.value??'');setBase(current);}},[current,dirty]);
  const save=async()=>{setBusy(true);try{await api('/cells/'+kind,{method:'PUT',body:{month:period,code,value,version:base,editToken:session.lease?.token}});cancel();refresh();}catch(e){notify(e.message,true);}finally{setBusy(false);}};
  return <tr><td>{name}</td><td><input disabled={!canWrite||!session.lease||session.lost} type="number" min="0" step="1" value={value} onChange={e=>{if(!dirty)setBase(current);setValue(e.target.value);setDirty(true);}}/></td><td>{dirty&&current!==base?<span className="conflict">Đã được cập nhật</span>:null}{session.lease?<><button className="small primary" disabled={!dirty||busy||session.lost||current!==base||value===''} onClick={save}><Save size={14}/> Lưu</button><button onClick={cancel}>Hủy</button>{session.lost&&<span className="conflict">Phiên đã hết hạn</span>}</>:lock?<span className="edit-lock-label">{lock.name} đang sửa</span>:canWrite&&<button disabled={session.acquiring} onClick={start}>Sửa</button>}</td></tr>;
}
export function Metrics({kind,meta,user,revision,refresh,notify,locks}){const [period,setPeriod]=useState(thisMonth);const {data,error}=useData('/metrics'+query({kind,month:period}),revision);const type=kind==='patients'?'ward':'specialty',name=kind==='patients'?'Số bệnh nhân nội trú':'Số đơn ngoại trú';const assigned=new Set(meta.assignments.filter(a=>a.type===type&&a.active!==false).map(a=>a.code));const items=cat(meta,type).filter(c=>assigned.has(c.code));
  return <><div className="page-heading"><div><h1>{name}</h1><p>Nhập mẫu số theo tháng để tính tỷ lệ báo cáo</p></div></div><Panel title="Số liệu tháng" actions={<input type="month" value={period} onChange={e=>setPeriod(e.target.value)}/>}><ErrorBox message={error}/>{items.length?<div className="table-scroll"><table><thead><tr><th>{type==='ward'?'Khoa':'Chuyên khoa'}</th><th>{name}</th><th>Thao tác</th></tr></thead><tbody>{items.map(c=><MetricRow key={period+c.code} entry={data?.find(x=>x.month===period&&x.code===c.code)} kind={kind} period={period} code={c.code} name={c.label} canWrite={canEditMetric(user,kind,c.code,meta.assignments)} locks={locks} refresh={refresh} notify={notify}/>)}</tbody></table></div>:<Empty message="Chưa có phân công khoa/chuyên khoa. Quản trị viên cần thiết lập danh mục."/>}</Panel></>;
}
