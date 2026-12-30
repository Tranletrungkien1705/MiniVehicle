import React,{useEffect,useRef,useState} from 'react';
import { Link,useLocation } from 'react-router-dom';
import { Search,ScanLine,ArrowUpRight } from 'lucide-react';
import { fetchPublicVin,LatestVinLookup,newLookupId,normalizeVin,publicVinExact,validVin,type VinRecord } from './vehiclePublicLookupModel';
import './vehicle-public-lookup.css';

type Outcome={kind:'idle'|'loading'|'unavailable'|'error'|'held'}|{kind:'record',record:VinRecord};
const liveExact=()=>publicVinExact(window.location.pathname,window.location.search,window.location.hash);
const displayDate=(v:string|null)=>v?v.split('-').reverse().join('/'):'Chưa có dữ liệu';

export function PublicLookupPage(){
 const loc=useLocation(),exact=publicVinExact(loc.pathname,loc.search,loc.hash)&&liveExact();
 const job=useRef(new LatestVinLookup());
 const [input,setInput]=useState(''),[outcome,setOutcome]=useState<Outcome>({kind:'idle'});
 const vin=normalizeVin(input),valid=validVin(vin);
 const cancel=()=>{job.current.invalidate();setOutcome({kind:'idle'})};
 useEffect(()=>{
  const check=()=>{if(!liveExact()){job.current.invalidate();setOutcome(previous=>previous.kind==='held'?previous:{kind:'held'})}};
  const hide=()=>{if(document.hidden){job.current.invalidate();setOutcome({kind:'idle'})}else check()};
  const leave=()=>{job.current.invalidate();setOutcome({kind:'idle'});setInput('')};
  const timer=window.setInterval(check,250);
  check();document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',leave);window.addEventListener('hashchange',check);window.addEventListener('popstate',check);
  return()=>{job.current.invalidate();clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);window.removeEventListener('hashchange',check);window.removeEventListener('popstate',check)};
 },[loc.key,loc.pathname,loc.search,loc.hash]);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(!exact||!liveExact()||document.hidden||!valid||outcome.kind==='loading')return;
  const current=job.current.begin();setOutcome({kind:'loading'});
  const timeout=window.setTimeout(()=>{if(current.valid()){job.current.invalidate();setOutcome({kind:'error'})}},15000);
  try{
   const result=await fetchPublicVin(vin,newLookupId(),current.signal);
   if(!current.valid()||!liveExact()||document.hidden)return;
   setOutcome(result.state==='record'?{kind:'record',record:result.record}:{kind:'unavailable'});
  }catch{if(current.valid()&&liveExact()&&!document.hidden)setOutcome({kind:'error'})}
  finally{clearTimeout(timeout)}
 }
 const primary=(e:React.PointerEvent<HTMLButtonElement>)=>{
  if(e.pointerType==='touch'||e.currentTarget.disabled||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const r=e.currentTarget.getBoundingClientRect();e.currentTarget.style.setProperty('--vpl-x',(e.clientX-r.left)+'px');e.currentTarget.style.setProperty('--vpl-y',(e.clientY-r.top)+'px');
 };
 const shown:Outcome=exact?outcome:{kind:'held'};
 const status=shown.kind==='loading'?'Đang tra cứu hồ sơ…':shown.kind==='record'?'Đã tìm thấy một hồ sơ phù hợp.':shown.kind==='unavailable'?'Chưa thể xác định hồ sơ duy nhất.':shown.kind==='error'?'Chưa thể tra cứu lúc này.':shown.kind==='held'?'Đường dẫn tra cứu chưa hợp lệ.':'Kết quả sẽ xuất hiện sau khi tra cứu.';
 return <main className="vpl" data-public-lookup="customer" aria-label="Tra cứu VIN dành cho khách hàng">
  <header className="vpl-top">
   <div className="vpl-brand"><span className="vpl-brand-mark"><ScanLine aria-hidden="true" size={24}/></span><strong>MiniVehicle</strong><span className="vpl-brand-caption">Dịch vụ khách hàng</span></div>
   <Link to="/" className="vpl-staff">Trang làm việc <ArrowUpRight size={16} aria-hidden="true"/></Link>
  </header>
  <div className="vpl-content">
   <div className="vpl-intro">
    <p className="vpl-overline">Thông tin theo số khung</p>
    <h1>Tra cứu số khung <span>VIN</span></h1>
    <p>Xem thông tin dòng xe, ngày hết hạn bảo hành và số bản ghi triệu hồi chưa hoàn tất trong hệ thống.</p>
   </div>
   <div className="vpl-workspace">
    <section className="vpl-search" aria-labelledby="vpl-search-title">
     <div className="vpl-search-head"><h2 id="vpl-search-title">Số khung xe</h2><span>17 ký tự</span></div>
     {shown.kind==='held'?<div className="vpl-hold"><p>Không dùng đường dẫn có thông tin bổ sung để tra cứu.</p><Link to="/lookup" replace>Mở trang tra cứu</Link></div>:<form className="vpl-form" onSubmit={submit} noValidate>
      <label htmlFor="vpl-vin">Nhập VIN</label>
      <div className="vpl-input-wrap">
       <ScanLine size={20} aria-hidden="true"/>
       <input id="vpl-vin" value={input} onChange={e=>{cancel();setInput(e.target.value)}} autoComplete="off" autoCapitalize="characters" inputMode="text" spellCheck={false} maxLength={24} aria-describedby="vpl-help vpl-validation" placeholder="Nhập số khung xe" aria-invalid={input.length>0&&!valid}/>
      </div>
      <div className="vpl-input-meta"><span id="vpl-validation">{input.trim().length>0&&!valid?'VIN cần đúng 17 chữ và số, không có I, O, Q.':valid?'Định dạng VIN hợp lệ.':'Nhập đủ 17 ký tự.'}</span><span className="vpl-count">{input.trim().length}/17</span></div>
      <button className="vpl-submit" type="submit" disabled={!valid||shown.kind==='loading'} onPointerMove={primary}><span className="vpl-wave" aria-hidden="true"/>{shown.kind==='loading'?<span className="vpl-spinner" aria-hidden="true"/>:<Search size={19} aria-hidden="true"/>}{shown.kind==='loading'?'Đang tra cứu…':'Tra cứu VIN'}</button>
      <p id="vpl-help" className="vpl-help">Bạn có thể tìm VIN trên giấy đăng ký xe hoặc ở vị trí ghi số khung trên xe. Không cần tên, số điện thoại hay thông tin chủ xe.</p>
     </form>}
     <div className="vpl-note"><span className="vpl-note-line" aria-hidden="true"/><p>Tra cứu công khai chỉ dựa vào số khung bạn nhập, không đăng nhập và không gửi hồ sơ cá nhân.</p></div>
    </section>
    <section className="vpl-result" aria-labelledby="vpl-result-title" aria-busy={shown.kind==='loading'}>
     <header className="vpl-result-head"><h2 id="vpl-result-title">Kết quả tra cứu</h2><span className="vpl-record-tag">Dữ liệu ghi nhận</span></header>
     <p className="vpl-status" role="status">{status}</p>
     <div className="vpl-result-body">
      {shown.kind==='record'?<div className="vpl-record" aria-label="Thông tin ghi nhận">
       <div className="vpl-identity"><span>VIN kết thúc {shown.record.vinSuffix}</span><strong>{shown.record.model??'Dòng xe chưa xác định'}</strong><span>{shown.record.modelYear!==null?'Năm mẫu xe '+shown.record.modelYear:'Chưa ghi nhận năm mẫu xe'}</span></div>
       <dl className="vpl-facts">
        <div><dt>Ngày hết hạn bảo hành ghi nhận</dt><dd>{displayDate(shown.record.warrantyEnd)}</dd><p>Ngày trên hồ sơ, không xác nhận quyền bảo hành.</p></div>
        <div><dt>Bản ghi triệu hồi chưa hoàn tất</dt><dd>{shown.record.openRecallRows===null?'Chưa xác định':shown.record.openRecallRows.toLocaleString('vi-VN')}</dd><p>{shown.record.openRecallRows===null?'Dữ liệu liên kết không đầy đủ.':shown.record.openRecallRows===0?'Không thấy bản ghi đang mở trong dữ liệu này.':'Số bản ghi có trạng thái mở hoặc đã thông báo.'}</p></div>
       </dl>
      </div>:<div className="vpl-placeholder">
       {shown.kind==='loading'?<span className="vpl-scan-mark scanning" aria-hidden="true"><ScanLine size={55}/></span>:<span className="vpl-scan-mark" aria-hidden="true"><ScanLine size={55}/></span>}
       <h3>{shown.kind==='loading'?'Đang đối chiếu số khung':shown.kind==='unavailable'?'Không có hồ sơ duy nhất':shown.kind==='error'?'Tra cứu gián đoạn':shown.kind==='held'?'Chưa thể tra cứu':'Sẵn sàng tra cứu'}</h3>
       <p>{shown.kind==='unavailable'?'Kiểm tra lại 17 ký tự. Nếu số khung đúng mà vẫn chưa có kết quả, hãy hỏi điểm dịch vụ của bạn.':shown.kind==='error'?'Bạn có thể thử tra cứu lại bằng nút bên cạnh.':shown.kind==='loading'?'Đang đợi kết quả ghi nhận.':shown.kind==='held'?'Mở đường dẫn tra cứu ban đầu.':'Nhập VIN để bắt đầu đối chiếu hồ sơ xe.'}</p>
      </div>}
     </div>
     <footer className="vpl-result-foot">Kết quả không thay cho xác nhận an toàn, thông báo của hãng hoặc điều kiện bảo hành thực tế.</footer>
    </section>
   </div>
   <div className="vpl-footer"><span>MiniVehicle</span><span>Thông tin hỗ trợ tra cứu · Không thực hiện thay đổi hồ sơ</span></div>
  </div>
 </main>
}
