import React,{useEffect,useState} from 'react';
import {Pencil,Trash2,Plus,Save,X} from 'lucide-react';
import {Field,Input,Textarea,Select,Multi,Panel,Table,Empty,ErrorBox,GridEditor} from '../components/ui.jsx';
import {api,cat,label,query,today,thisMonth,fmt} from '../lib/api.js';
import {useData} from '../lib/useData.js';
import {canCreateRecord,canEditRecord,recordKey} from '../../../shared/permissions.js';
import {useEditLease,lockFor,releaseLease} from '../lib/useEditLease.js';
const interventionTypes=['Can thiệp DLS','Hội chẩn DLS','Thông tin thuốc','Thông tin thuốc ngoại trú'];
const filled=r=>Object.values(r).some(v=>String(v||'').trim());
const blankRows=()=>Array.from({length:5},()=>({}));
const titles={intervention:'Can thiệp DLS',activity:'Hoạt động DLS',crossReview:'Rà soát chéo',prescription:'Rà đơn ngoại trú',counseling:'Tư vấn ngoại trú'};
export function Records({kind,meta,user,revision,refresh,notify,locks}){
  const session=useEditLease();
  const initial=()=>({date:today(),month:thisMonth(),participants:user.pharmacist?[user.pharmacist]:[],endDate:today(),patientCount:'',issueCount:'',interventionType:[],drugInfo:[],wards:[]});
  const [period,setPeriod]=useState(thisMonth),[pharmacist,setPharmacist]=useState(''),[search,setSearch]=useState(''),[form,setForm]=useState(initial),[grid,setGrid]=useState(blankRows),[editing,setEditing]=useState(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const {data,error:listError,busy:loading}=useData('/records'+query({kind,month:period,pharmacist,search}),revision);
  const opts=t=>cat(meta,t).map(x=>({code:x.code,label:x.label}));
  const isBulk=['prescription','counseling'].includes(kind),canWrite=canCreateRecord(user),isCT=kind==='intervention',clinical=interventionTypes.slice(0,2).includes(form.workType);
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const make=(key,title,type='text',options,required=false,wide=false)=> <Field key={key} label={title} required={required} wide={wide}>{type==='multiselect'?<Multi options={options} value={Array.isArray(form[key])?form[key]:[]} onChange={v=>change(key,v)}/>:type==='select'?<Select options={options} value={form[key]||''} onChange={v=>change(key,v)} required={required}/>:type==='textarea'?<Textarea value={form[key]} onChange={v=>change(key,v)} required={required}/>:<Input type={type} value={form[key]} onChange={v=>change(key,v)} required={required} {...(type==='number'?{min:0,step:key==='hours'?.25:1}:{})}/>}</Field>;
  const close=()=>{setOpen(false);setEditing(null);void session.close();};
  const start=()=>{if(session.acquiring||open)return;setEditing(null);setForm(initial());setGrid(blankRows());setError('');setOpen(true);};
  const edit=async r=>{if(open||!canEditRecord(user,r))return;try{if(!await session.acquire({type:'record',id:r.id}))return;}catch(e){notify(e.message,true);return;}setEditing(r);setForm({...r.data,date:r.date,month:r.month,participants:r.participants});setGrid(kind==='crossReview'?r.data.details.length?r.data.details:[{}]:isBulk?[{...r.data}]:blankRows());setError('');setOpen(true);window.scrollTo({top:0,behavior:'smooth'});};
  const cols=kind==='prescription'?[{key:'specialty',label:'Chuyên khoa',options:opts('specialty')},{key:'doctor',label:'Bác sĩ'},{key:'patientName',label:'Tên BN'},{key:'patientCode',label:'Mã BN *'},{key:'drug',label:'Tên thuốc'},{key:'detail',label:'Nội dung'},{key:'drp',label:'Loại DRP',options:opts('classification')},{key:'reference',label:'TLTK'}]:kind==='counseling'?[{key:'patientName',label:'Tên BN'},{key:'patientCode',label:'Mã BN'},{key:'drugInfo',label:'Phân loại',options:opts('drugInfo')},{key:'detail',label:'Nội dung tư vấn'}]:[{key:'patientName',label:'Tên BN'},{key:'patientCode',label:'Mã BN'},{key:'detail',label:'Nội dung'}];
  const save=async e=>{e.preventDefault();setError('');setBusy(true);try{
    const base={...form,...(editing?{id:editing.id,version:editing.version,editToken:session.lease?.token}:{})};
    let rows=isBulk?grid.filter(filled).map(r=>({...base,...r})):kind==='crossReview'?[{...base,details:grid.filter(filled),patientCount:form.patientCount===''?grid.filter(filled).length:form.patientCount}]:[base];
    if(!rows.length)throw Error('Chưa có dòng dữ liệu');if(editing&&isBulk&&rows.length!==1)throw Error('Chỉ sửa một bản ghi mỗi lần');
    await api('/records/'+kind,{method:'POST',body:{rows}});setPeriod(kind==='prescription'?form.month:form.date.slice(0,7));close();refresh();notify('Đã lưu '+rows.length+' bản ghi');
  }catch(e){setError(e.message);}finally{setBusy(false);}};
  const remove=async r=>{if(open||!canEditRecord(user,r)||!confirm('Xóa bản ghi này?'))return;let lease;try{lease=await api('/edit-locks',{method:'POST',body:{type:'record',id:r.id}});await api('/records/'+r.id,{method:'DELETE',body:{version:r.version,editToken:lease.token}});refresh();notify('Đã xóa');}catch(e){notify(e.message,true);}finally{void releaseLease(lease);}};
  const tableCols=[{key:'date',label:kind==='prescription'?'Tháng':'Ngày',render:r=>r.date||r.month},{key:'person',label:'Dược sĩ',render:r=>r.participants.map(x=>label(meta,'pharmacist',x)).join(', ')}];
  const addCol=(k,l,fn)=>tableCols.push({key:k,label:l,render:r=>fn?fn(r.data,r):r.data[k]||'—'});
  if(isCT){addCol('workType','Loại công việc');addCol('ward','Khoa');addCol('patientCode','Mã BN');addCol('drug','Thuốc');addCol('detail','Nội dung');addCol('outcome','Kết quả');}
  if(kind==='activity'){addCol('workType','Công việc');addCol('wards','Khoa',d=>d.wards.join(', '));addCol('hours','Giờ');addCol('detail','Chi tiết');}
  if(kind==='crossReview'){addCol('endDate','Đến ngày');addCol('reviewed','DS được rà soát',d=>label(meta,'pharmacist',d.reviewed));addCol('ward','Khoa');addCol('patientCount','Số BN',d=>d.patientCount);addCol('issueCount','Vấn đề',d=>d.issueCount);addCol('rate','Tỷ lệ',d=>d.patientCount?fmt(Math.round(d.issueCount/d.patientCount*1000)/10)+'%':'—');}
  if(isBulk)cols.forEach(c=>addCol(c.key,c.label));
  const suggestions=(key)=>[...new Set((data||[]).map(r=>r.data[key]).filter(Boolean))];
  return <>
    <div className="page-heading"><div><h1>{titles[kind]}</h1><p>{kind==='crossReview'?'Rà soát hồ sơ giữa các dược sĩ':kind==='activity'?'Theo dõi thời gian và công việc thực hiện':kind==='prescription'?'Ghi nhận các vấn đề liên quan đến thuốc (DRP)':'Quản lý nhật ký nghiệp vụ dược lâm sàng'}</p></div>{canWrite&&<button className="primary" disabled={open||session.acquiring} onClick={start}><Plus size={18}/> Ghi nhận mới</button>}</div>
    {open&&<Panel title={editing?'Chỉnh sửa bản ghi':'Ghi nhận mới'} actions={<button onClick={close}><X size={16}/> Đóng</button>}>
    <form onSubmit={save}><ErrorBox message={session.lost?'Phiên chỉnh sửa đã hết hạn. Hãy sao chép nội dung chưa lưu và mở lại bản ghi.':error}/><div className="form-grid">
    {kind==='prescription'?make('month','Tháng rà soát','month',null,true):make('date',kind==='crossReview'?'Từ ngày':'Ngày','date',null,true)}
    <Field label="Dược sĩ thực hiện" required>{['intervention','activity'].includes(kind)?<Multi options={opts('pharmacist')} value={form.participants} lockedValues={user.role==='admin'?[]:[user.pharmacist]} onChange={v=>change('participants',v)}/>:<Select options={opts('pharmacist')} value={form.participants[0]||''} disabled={user.role!=='admin'} onChange={v=>change('participants',[v])} required/>}</Field>
    {isCT&&<>{make('workType','Loại công việc','select',opts('workType').filter(x=>interventionTypes.includes(x.code)),true)}{make('ward','Khoa','select',opts('ward'))}{make('healthWorker','Nhân viên y tế','text',null,form.workType===interventionTypes[0])}{make('patientName','Tên bệnh nhân')}{make('patientCode','Mã bệnh nhân','text',null,form.workType===interventionTypes[0])}{make('drug','Thuốc liên quan')}{clinical&&make('interventionType','Loại can thiệp/hội chẩn','multiselect',opts('interventionType'),true)}{form.workType===interventionTypes[0]&&make('classification','Phân loại can thiệp','select',opts('classification'))}{clinical&&make('outcome','Kết quả','select',opts('outcome'),true)}{interventionTypes.slice(2).includes(form.workType)&&make('drugInfo','Loại thông tin thuốc','multiselect',opts('drugInfo'),form.workType===interventionTypes[2])}{make('detail','Nội dung chi tiết','textarea',null,clinical,true)}</>}
    {kind==='activity'&&<>{make('workType','Công việc','select',opts('workType').filter(x=>!interventionTypes.includes(x.code)),true)}{make('wards','Khoa','multiselect',opts('ward'))}{make('start','Giờ bắt đầu','time')}{make('hours','Thời gian (giờ)','number')}{make('detail','Chi tiết công việc','textarea',null,false,true)}</>}
    {kind==='crossReview'&&<>{make('endDate','Đến ngày','date',null,true)}{make('reviewed','Dược sĩ được rà soát','select',opts('pharmacist'),true)}{make('ward','Khoa rà soát','select',opts('ward'),true)}<Field label="Số BN rà soát"><Input type="number" min="0" value={form.patientCount===''?grid.filter(filled).length:form.patientCount} onChange={v=>change('patientCount',v)}/></Field>{make('issueCount','Số vấn đề phát hiện','number',null,true)}</>}
    </div>{(isBulk||kind==='crossReview')&&<><h3>Chi tiết {isBulk?'('+grid.filter(filled).length+' dòng)':''}</h3><GridEditor columns={cols} rows={grid} setRows={setGrid} duplicate={kind==='prescription'&&!editing}/></>}
    <div className="form-footer"><button type="button" onClick={()=>setOpen(false)}>Hủy</button><button className="primary" disabled={busy||session.lost||!!editing&&!session.lease}><Save size={16}/>{busy?'Đang lưu…':'Lưu dữ liệu'}</button></div></form></Panel>}
    <Panel title="Danh sách" description={(data?.length||0)+' bản ghi'} actions={<div className="filters"><input type="month" value={period} onChange={e=>setPeriod(e.target.value)} aria-label="Tháng"/><Select options={opts('pharmacist')} value={pharmacist} onChange={setPharmacist} placeholder="Tất cả dược sĩ"/><input placeholder="Tìm nội dung, mã BN…" value={search} onChange={e=>setSearch(e.target.value)} /></div>}>
      <ErrorBox message={listError}/>{loading&&!data?<Empty message="Đang tải…"/>:<Table columns={tableCols} rows={data||[]} renderActions={r=>{const lock=lockFor(locks,recordKey(r.id));return lock?<span className="edit-lock-label">{lock.name} đang sửa</span>:canEditRecord(user,r)?<><button className="icon-btn" disabled={open||session.acquiring} title="Sửa" onClick={()=>edit(r)}><Pencil size={16}/></button><button className="icon-btn danger" disabled={open||session.acquiring} title="Xóa" onClick={()=>remove(r)}><Trash2 size={16}/></button></>:null;}}/>}
    </Panel>
  </>;
}
