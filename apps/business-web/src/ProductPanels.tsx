import {ExposureStats,MeaningfulActions} from "./SharingPanel";
import React, { useEffect, useRef, useState } from "react";
import type { Dashboard, Shop } from "../../../packages/domain";
import type { MenuItem } from "../../../packages/domain/product";
import { createAccountRequest,ApiError } from "./api";

export function MenuEditor({items,onChange,disabled}:{items:MenuItem[];onChange:(v:MenuItem[])=>void;disabled:boolean}) {
 const change=(i:number,k:keyof MenuItem,v:string|number|boolean)=>onChange(items.map((item,n)=>n===i?{...item,[k]:v}:item));
 return <div className="full menu-editor"><h3>메뉴·상품 <small>선택 · 최대 20개</small></h3>
  {items.map((m,i)=><fieldset disabled={disabled} className="menu-item" key={i}><legend>메뉴 {i+1}</legend>
   <div className="form-grid">
    <label>메뉴 이름 · 한국어<input maxLength={80} value={m.nameKo} onChange={e=>change(i,"nameKo",e.target.value)}/></label>
    <label>가격 · 원<input type="number" min={0} max={10000000} step={1} value={Number.isNaN(m.priceKrw)?"":m.priceKrw} onChange={e=>change(i,"priceKrw",e.target.value===""?NaN:Number(e.target.value))}/></label>
    <label>English (선택)<input maxLength={100} value={m.nameEn} onChange={e=>change(i,"nameEn",e.target.value)}/></label>
    <label>日本語 (선택)<input maxLength={100} value={m.nameJa} onChange={e=>change(i,"nameJa",e.target.value)}/></label>
   </div>
   <div className="menu-actions"><label className="checkbox"><input type="checkbox" checked={m.available} onChange={e=>change(i,"available",e.target.checked)}/>판매 중</label><button type="button" className="text-button" onClick={()=>onChange(items.filter((_,n)=>n!==i))}>메뉴 {i+1} 삭제</button></div>
  </fieldset>)}
  <button type="button" className="secondary" disabled={disabled||items.length>=20} onClick={()=>onChange([...items,{nameKo:"",nameEn:"",nameJa:"",priceKrw:0,available:true}])}>메뉴 추가</button>
 </div>;
}
export function ShopComparison({data}:{data:Dashboard|null}) {
 return <section className="panel"><div className="panel-heading"><h2>가게별 활동</h2><p>도달은 계정 수, 나머지는 횟수입니다.</p></div>
 <div className="table-scroll"><table className="comparison"><thead><tr><th scope="col">가게</th><th scope="col">도달 계정</th><th scope="col">학습 노출</th><th scope="col">메뉴</th><th scope="col">상세</th><th scope="col">저장</th><th scope="col">지도</th><th scope="col">웹사이트</th></tr></thead>
 <tbody>{data?.byShop?.map(s=><tr key={s.id}><th scope="row">{s.name}</th><td>{s.uniqueReach||0}</td><td>{s.qualifiedImpressions||0}</td>{["menu","detail","save","map","website"].map(k=><td key={k}>{(s.totals[k]||0).toLocaleString()}</td>)}</tr>)}</tbody></table></div>
 {!data?.byShop?.length&&<p className="chart-note">등록한 가게가 없습니다.</p>}</section>;
}
export function AnalyticsPanel({accountId,shops}:{accountId:string;shops:Shop[]}) {
 const request=useRef(createAccountRequest(accountId)).current;
 const [days,setDays]=useState(30),[shopId,setShopId]=useState(""),[data,setData]=useState<Dashboard|null>(null),[error,setError]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{setData(null);setError(false)},[days,shopId]);
 useEffect(()=>{let active=true;setError(false);request<Dashboard>(`/business/dashboard?days=${days}&shopId=${encodeURIComponent(shopId)}`).then(d=>{if(active)setData(d)}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[days,shopId,refresh]);
 useEffect(()=>{const refreshVisible=()=>{if(!document.hidden)setRefresh(v=>v+1)};const timer=setInterval(refreshVisible,30000);document.addEventListener("visibilitychange",refreshVisible);return()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refreshVisible)}},[]);
 const max=Math.max(1,...(data?.daily.map(p=>p.count)||[]));
 return <><div className="analytics-filters"><label>기간<select value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,30,90].map(d=><option value={d} key={d}>최근 {d}일</option>)}</select></label><label>가게<select value={shopId} onChange={e=>setShopId(e.target.value)}><option value="">모든 가게</option>{shops.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><button className="secondary" onClick={()=>setRefresh(v=>v+1)}>통계 새로고침</button></div>
 {error&&!data?<p role="alert">통계를 불러오지 못했습니다. 다시 새로고침해 주세요.</p>:!data?<p role="status">통계를 불러오는 중…</p>:<>
 {error&&<p className="notice" role="status">통계를 갱신하지 못했습니다. 이전 통계를 표시합니다.</p>}
 <p>{data.periodStart} — {data.periodEnd} · 한국 표준시</p>
 <ExposureStats data={data}/><MeaningfulActions data={data}/>
 <section className="panel"><div className="panel-heading"><h2>일별 활동</h2><span>총 {data.daily.reduce((n,d)=>n+d.count,0).toLocaleString()}회</span></div>{data.daily.some(d=>d.count>0)?<><div className="analytics-bars" style={{gap:days>30?1:3}} role="img" aria-label={`최근 ${days}일 활동 ${data.daily.reduce((n,d)=>n+d.count,0)}회`}>{data.daily.map(d=><div key={d.date} title={`${d.date}: ${d.count}회`} style={{height:`${d.count/max*100}%`}}/>)}</div><div className="analytics-axis"><span>{data.periodStart}</span><span>{data.periodEnd}</span></div></>:<p className="chart-empty">이 기간에 집계된 활동이 없습니다.</p>}<p className="chart-note">동의한 사용자의 활동 횟수입니다. 방문자 수나 매출을 뜻하지 않습니다.</p></section>
 <ShopComparison data={data}/><section className="panel compact"><h2>웹사이트 열기</h2><p className="metric-inline">{(data.totals.website||0).toLocaleString()}<span>회 · 최근 {days}일</span></p><p>사업자에게 개인별 학습 기록이나 이메일을 제공하지 않습니다. 시간 기준은 한국 표준시입니다.</p></section></>}
 </>;
}
export function Moderation({accountId,onLogout,onBack,notes,setNotes,onConsentRequired}:{accountId:string;onLogout:()=>void;onBack?:()=>void;notes:Record<string,string>;setNotes:(notes:Record<string,string>)=>void;onConsentRequired:()=>Promise<void>}) {
 const request=useRef(createAccountRequest(accountId)).current;
 const [reports,setReports]=useState<any[]>([]);
 const [checked,setChecked]=useState<Record<string,boolean>>({});
 const [shops,setShops]=useState<Shop[]>([]),[reviews,setReviews]=useState<any[]>([]);
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 const reload=async()=>{const [s,r,reports]=await Promise.all([request<Shop[]>("/admin/shops"),request<any[]>("/admin/reviews"),request<any[]>("/admin/reports")]);setShops(s);setReviews(r);setReports(reports)};
 const run=async(fn:()=>Promise<unknown>)=>{setBusy(true);setError("");try{await fn()}catch(e){if(e instanceof ApiError&&["consent_required","business_consent_required","terms_changed"].includes(e.code)){try{await onConsentRequired()}catch{setError("동의 상태를 확인하지 못했습니다. 입력한 메모는 유지됩니다. 새로고침으로 다시 시도해 주세요.")}}else setError("처리하지 못했습니다. 새로고침 후 다시 확인해 주세요.")}finally{setBusy(false)}};
 useEffect(()=>{run(reload)},[]);
 const actions=(row:any,kind:"shops"|"reviews")=><div className="moderation-actions">{kind==="shops"&&<label className="checkbox"><input type="checkbox" checked={!!checked[row.id]} onChange={e=>setChecked({...checked,[row.id]:e.target.checked})}/>사진 사용 권한·현재 가게 정보·영어와 일본어 표현을 확인했습니다.</label>}<label>{kind==="shops"?"검토 근거 (사진 권한·가게 확인 출처, 10자 이상)":"검토 메모"}<input maxLength={500} value={notes[row.id]||""} onChange={e=>setNotes({...notes,[row.id]:e.target.value})}/></label>{[true,false].map(approved=><button key={String(approved)} className={approved?"primary":"secondary"} disabled={busy||(approved&&kind==="shops"&&(!checked[row.id]||(notes[row.id]||"").trim().length<10))} onClick={()=>run(async()=>{await request(`/admin/${kind}/${row.id}/${kind==="shops"?"review":"moderate"}`,"POST",{approved,revision:row.revision,note:notes[row.id]||"",contentChecked:kind==="shops"&&!!checked[row.id]});await reload()})}>{approved?"공개 승인":"수정 요청"}</button>)}</div>;
 return <main className="moderation-page"><header className="page-heading"><h1>콘텐츠 검토</h1>{onBack&&<button className="secondary" onClick={onBack}>대시보드로</button>}<button className="secondary" disabled={busy} onClick={()=>run(reload)}>새로고침</button><button className="text-button" onClick={onLogout}>로그아웃</button></header>
 {error&&<p role="alert">{error}</p>}
 <h2>가게 심사 · {shops.length}</h2>{shops.map(s=><section className="panel moderation-card" key={s.id}><h3>{s.name}</h3><p>{s.address}</p>{s.photo_id&&<img className="moderation-photo" src={`/api/v1/media/${s.photo_id}`} alt="심사할 간판"/>}<p>{s.sign_text}</p><p>간판 뜻 · English: {s.sign_meaning_en || "미입력"}</p><p>간판 뜻 · 日本語: {s.sign_meaning_ja || "미입력"}</p>{["ko","en","ja"].map(l=><p key={l}><strong>{l.toUpperCase()}</strong> · {(s as any)[`offerings_${l}`]}<br/>{(s as any)[`description_${l}`]}</p>)}<p>사진 권한: {s.rights_confirmed?"확인":"미확인"}</p><ul>{s.menu_items?.map((m,i)=><li key={i}>{m.nameKo} · {m.nameEn} · {m.nameJa} · {m.priceKrw.toLocaleString()}원 · {m.available?"판매 중":"판매 중지"}</li>)}</ul>{actions(s,"shops")}</section>)}
 {!shops.length&&<p>검토할 가게가 없습니다.</p>}
 <h2>후기 검토 · {reviews.length}</h2>{reviews.map(r=><section className="panel moderation-card" key={r.id}><h3>{r.shop_name} · {r.rating}/5</h3><p>{r.nickname} · {r.language.toUpperCase()} · 신고 {r.report_count}건</p><p className="review-body">{r.body}</p>{actions(r,"reviews")}</section>)}
 {!reviews.length&&<p>검토할 후기가 없습니다.</p>}
 <h2>가게 신고 · {reports.length}</h2>{reports.map(r=><section className="panel moderation-card" key={r.id}><h3>{r.name}</h3><p>신고 사유: {({incorrect:"잘못된 정보",inappropriate:"부적절한 내용",rights:"권리 침해",other:"기타"} as Record<string,string>)[r.reason]||r.reason}</p><p>{r.note}</p><label>조치 사유<input maxLength={500} value={notes[r.id]||""} onChange={e=>setNotes({...notes,[r.id]:e.target.value})}/></label><div className="moderation-actions"><button className="secondary" disabled={busy} onClick={()=>run(async()=>{await request(`/admin/reports/${r.id}/resolve`,"POST");await reload()})}>검토 완료 · 게시 유지</button><button className="primary" disabled={busy||r.status!=="approved"||!notes[r.id]?.trim()} onClick={()=>run(async()=>{await request(`/admin/shops/${r.shop_id}/suspend`,"POST",{approved:false,revision:r.revision,note:notes[r.id]});await reload()})}>가게 비공개 전환</button></div></section>)}
 {!reports.length&&<p>검토할 신고가 없습니다.</p>}</main>;
}
