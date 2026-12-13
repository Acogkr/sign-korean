import React,{useEffect,useState} from "react";
import QRCode from "qrcode";
import type {Dashboard,Shop} from "../../../packages/domain";
import "./public-guide.css";

export function ExposureStats({data}:{data:Dashboard|null}){
 const largeValues=[data?.uniqueReach,data?.qualifiedImpressions,data?.uniqueActions?.detail,data?.uniqueActions?.save].some(value=>Number(value||0).toLocaleString().length>8);
 return <div className="exposure-summary"><div className={largeValues?"stats large-values":"stats"}>{[["도달 계정",data?.uniqueReach,"계정"],["학습 노출",data?.qualifiedImpressions,"회"],["상세를 본 계정",data?.uniqueActions?.detail,"계정"],["저장한 계정",data?.uniqueActions?.save,"계정"]].map(([label,value,unit])=><div className="stat" key={String(label)}><span>{label}</span><strong>{Number(value||0).toLocaleString()}<small style={{fontSize:13,fontWeight:400,marginLeft:8}}>{unit}</small></strong></div>)}</div><details className="reach-note"><summary>집계 기준</summary><p>사진이 2초 이상 표시된 학습만 집계합니다. 같은 계정·가게·학습 회차·화면의 반복 노출은 제외합니다. 도달 계정은 선택한 기간 전체에서 중복을 제외한 수입니다.</p></details></div>;
}
export function MeaningfulActions({data}:{data:Dashboard}){
 return <section className="panel"><h2>관심으로 이어진 활동</h2><div className="surface-list">{[["메뉴 확인",data.uniqueActions?.menu],["지도 열기",data.uniqueActions?.map],["웹사이트 열기",data.uniqueActions?.website]].map(([label,count])=><span key={label}><small>{label}</small><strong>{count||0}<small style={{fontSize:13,fontWeight:400,marginLeft:6}}>계정</small></strong></span>)}</div><div className="surface-list">{[["새 간판",data.bySurface?.new],["복습",data.bySurface?.review],["자유 연습",data.bySurface?.practice]].map(([label,count])=><span key={label}><small>{label}</small><b>{count||0}회</b></span>)}</div><p className="reach-note">화면별 학습 노출입니다. 메뉴·지도 확인은 실제 방문·구매를 의미하지 않습니다. 통계 공유에 동의한 계정만 포함합니다.</p></section>;
}
function ShareRow({shop,language}:{shop:Shop;language:"en"|"ja"}){
 const base=import.meta.env.VITE_PUBLIC_WEB_URL||location.origin;
 let url:URL;try{url=new URL(base);if(!["https:","http:"].includes(url.protocol))throw Error()}catch{url=new URL(location.origin)}
 url.search="";url.hash="";url.searchParams.set("guide",shop.id);url.searchParams.set("lang",language);
 const link=url.toString(),local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
 const [qr,setQR]=useState(""),[message,setMessage]=useState("");
 useEffect(()=>{let active=true;setQR("");setMessage("");QRCode.toDataURL(link,{width:360,margin:4,errorCorrectionLevel:"M"}).then(q=>{if(active)setQR(q)}).catch(()=>{if(active)setMessage("QR을 만들지 못했습니다. 링크로 열어 주세요.")});return()=>{active=false}},[link]);
 return <div className="share-row"><div><h3>{shop.name}</h3><p>{local?"이 컴퓨터에서 확인하는 시연 링크입니다. 외부 배포용 주소를 연결하면 방문자에게 공유할 수 있습니다.":"가입 없이 메뉴·위치를 보고, 이 지역의 간판을 체험할 수 있습니다."}</p><div className="share-actions"><a href={link} target="_blank" rel="noopener noreferrer">소개 페이지 열기 ↗</a><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMessage("링크를 복사했습니다.")}catch{setMessage("복사하지 못했습니다. 소개 페이지를 열어 주소를 복사해 주세요.")}}}>링크 복사</button>{qr&&<a href={qr} download={`sign-korean-${shop.id}-${language}.png`}>QR 저장</a>}</div>{message&&<p role="status" className="share-message">{message}</p>}</div>{qr&&<img src={qr} alt={`${shop.name} ${language==="ja"?"일본어":"영어"} 소개 페이지 QR`}/>}</div>;
}
export function SharingPanel({shops,onEdit}:{shops:Shop[];onEdit:(shop:Shop)=>void}){
 const [language,setLanguage]=useState<"en"|"ja">("en");const [selected,setSelected]=useState("");const visible=shops.filter(s=>s.status==="approved");
 if(!visible.length)return null;const chosen=visible.find(s=>s.id===selected)||visible[0];
 return <section className="panel share-links"><div className="panel-heading"><div><h2>가게 소개 공유</h2><p>영어·일본어 소개와 간판 체험</p></div><div className="share-selects"><label>가게<select value={chosen.id} onChange={e=>setSelected(e.target.value)}>{visible.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>페이지 언어<select value={language} onChange={e=>setLanguage(e.target.value as "en"|"ja")}><option value="en">English</option><option value="ja">日本語</option></select></label></div></div><ShareRow key={chosen.id} shop={chosen} language={language}/><h3>다음으로 다듬을 내용</h3>{[chosen].map(s=>{const suggestion=!s.menu_items?.some(m=>m.available)?"대표 메뉴와 가격을 추가해 주세요.":s.menu_items.some(m=>!m.nameEn||!m.nameJa)?"메뉴의 영어·일본어 이름을 채워 주세요.":!s.hours?"영업시간을 추가하면 방문 계획을 세우기 쉬워집니다.":"사진과 영업 정보가 최신인지 확인해 주세요.";return <div className="profile-action" key={s.id}><div><b>{s.name}</b><p>{suggestion}</p></div><button className="secondary" onClick={()=>onEdit(s)}>정보 수정</button></div>})}<p className="reach-note">소개 페이지 체험은 계정 통계에 합산하지 않습니다. 유료 노출과 결제는 제공하지 않습니다.</p></section>;
}
