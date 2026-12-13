import React,{useEffect,useRef,useState} from "react";
import {Brand} from "./Brand";
import {learningCatalog,type LearningSign,type Shop} from "../../../packages/domain";
import {availableRegions,regionCatalog,regionLabel} from "../../../packages/domain/learning-growth";
import {photoCredits} from "../../../packages/domain/photo-credits";
import "./public-guide.css";
import {restorePublicTrial,hintPublicTrial,answerPublicTrial,type PublicTrial as Trial} from "../../../packages/domain/public-trial";
import {loadPublicShopPages,shopIdsForSigns} from "../../../packages/domain/public-shops";

type Lang="en"|"ja";
const STORAGE="sign-korean-public-trial-v1";
function restore():Trial|null {try{return restorePublicTrial(localStorage.getItem(STORAGE));}catch{return null;}}
function Photo({sign,shop,lang,onReady}:{sign:LearningSign;shop?:Shop;lang:Lang;onReady?:(ready:boolean)=>void}) {
 const host=useRef<HTMLDivElement>(null);const [size,setSize]=useState({w:0,h:0});const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const credit=photoCredits[sign.photo||""];const src=credit?.url||(shop?.photo_id?"/api/v1/media/"+shop.photo_id:"");
 useEffect(()=>{setFailed(false);setAttempt(0);onReady?.(false)},[src,onReady]);
 useEffect(()=>{const el=host.current;if(!el)return;const observer=new ResizeObserver(([entry])=>setSize({w:entry.contentRect.width,h:entry.contentRect.height}));observer.observe(el);return()=>observer.disconnect()},[]);
 const r=credit?.region,scale=r?Math.min(size.w/r.width,size.h/r.height):0;
 return <div className="guide-photo" ref={host}>{failed||!src?<div className="guide-photo-error" role="status"><p>{lang==="ja"?"写真を表示できません":"Couldn’t load the photo"}</p>{src&&<button className="secondary" onClick={()=>{setAttempt(v=>v+1);setFailed(false)}}>{lang==="ja"?"もう一度試す":"Try again"}</button>}</div>:<img key={src+attempt} alt={lang==="ja"?"韓国語の看板":"Korean sign"} src={attempt?src+(src.includes("?")?"&":"?")+"retry="+attempt:src} onLoad={()=>onReady?.(true)} onError={()=>{setFailed(true);onReady?.(false)}} style={r&&scale?{position:"absolute",maxWidth:"none",width:r.sourceWidth*scale,height:r.sourceHeight*scale,left:(size.w-r.width*scale)/2-r.x*scale,top:(size.h-r.height*scale)/2-r.y*scale}:undefined}/>}</div>;
}
function Description({text,lang}:{text:string;lang:Lang}){
 return <div className="guide-description">{text.split("\n").map((line,i)=>{try{const url=new URL(line);if(url.protocol==="https:"&&!url.username&&!url.password)return <p key={i}><a target="_blank" rel="noopener noreferrer" href={url.toString()}>{url.hostname==="commons.wikimedia.org"?(lang==="ja"?"写真の出典":"Photo source"):url.hostname==="creativecommons.org"?(lang==="ja"?"写真のライセンス":"Photo license"):url.hostname}</a></p>}catch{}return <p key={i}>{line}</p>})}</div>;
}
export function PublicGuide(){
 const query=new URLSearchParams(location.search);const guide=query.get("guide");
 const [lang,setLang]=useState<Lang>(query.get("lang")==="ja"||(!query.has("lang")&&navigator.language.startsWith("ja"))?"ja":"en");
 const [shops,setShops]=useState<Shop[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(false),[retry,setRetry]=useState(0);
 const [trial,setTrial]=useState<Trial|null>(restore),[region,setRegion]=useState(query.get("city")||"All"),[started,setStarted]=useState(false),[message,setMessage]=useState("");
 const answerLock=useRef(false);
 const studyTop=useRef<HTMLDivElement>(null);
 const [photoReady,setPhotoReady]=useState(false);
 const say=(en:string,ja:string)=>lang==="ja"?ja:en;
 useEffect(()=>{document.documentElement.lang=lang;document.title=guide?say("Shop guide · Sign Korean","お店の案内 · Sign Korean"):say("Read Korean signs · Sign Korean","韓国の看板を読もう · Sign Korean");const q=new URLSearchParams(location.search);q.set("lang",lang);history.replaceState(null,"","?"+q)},[lang,guide]);
 useEffect(()=>{
  const controller=new AbortController();setError(false);setReady(false);
  const read=async(path:string):Promise<Shop[]>=>{const response=await fetch("/api/v1"+path,{credentials:"omit",signal:controller.signal});if(!response.ok)throw Error();return response.json()};
  const pending=guide?read("/shops?ids="+encodeURIComponent(guide)):loadPublicShopPages(read,shopIdsForSigns(trial?.ids||[]));
  pending.then(value=>{if(!controller.signal.aborted){setShops(value);setReady(true)}}).catch(()=>{if(!controller.signal.aborted){setError(true);setReady(true)}});
  return()=>controller.abort();
 },[guide,retry]);
 useEffect(()=>{try{if(trial)localStorage.setItem(STORAGE,JSON.stringify(trial));else localStorage.removeItem(STORAGE)}catch{setMessage(say("This browser cannot save progress.","このブラウザでは進み具合を保存できません。"))}},[trial]);
 useEffect(()=>()=>window.speechSynthesis?.cancel(),[]);
 const catalog=learningCatalog(shops).filter(s=>!!photoCredits[s.photo||""]||!!s.shopId);
 const regions=availableRegions(catalog);const chosen=regions.includes(region)?region:"All";
 const validTrial=trial&&trial.ids.every(id=>catalog.some(s=>s.id===id));
 const sign=started&&validTrial?catalog.find(s=>s.id===trial.ids[trial.answers.length]):undefined;
 useEffect(()=>{answerLock.current=false;setMessage("");window.speechSynthesis?.cancel()},[sign?.id]);
 useEffect(()=>{if(sign)studyTop.current?.scrollIntoView({block:"start",behavior:"auto"})},[sign?.id]);
 const speak=(text:string)=>{if(!("speechSynthesis" in window)){setMessage(say("Speech is not available in this browser.","このブラウザでは音声を再生できません。"));return;}window.speechSynthesis.cancel();const voice=new SpeechSynthesisUtterance(text);voice.lang="ko-KR";voice.rate=.8;voice.onerror=()=>setMessage(say("Could not play Korean audio. Check your device’s speech settings.","韓国語の音声を再生できませんでした。端末の音声設定を確認してください。"));window.speechSynthesis.speak(voice)};
 const start=()=>{const list=[...regionCatalog(catalog,chosen)];for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}setTrial({ids:list.slice(0,5).map(s=>s.id),answers:[],region:chosen,hinted:false});setStarted(true)};
 const answer=(known:boolean)=>{if(answerLock.current||!sign)return;answerLock.current=true;setTrial(t=>answerPublicTrial(t,known))};
 const credit=sign?photoCredits[sign.photo||""]:undefined;
 const shop=guide?shops.find(s=>s.id===guide):undefined;
 const shopSign=shop?catalog.find(s=>s.shopId===shop.id):undefined;
 const placeURL=(id:string)=>"?guide="+encodeURIComponent(id)+"&lang="+lang;
 return <div className="public-guide"><header className="guide-header"><a href={"?learn=1&lang="+lang} aria-label="Sign Korean"><Brand/></a><label className="guide-language"><span>{say("Language","言語")}</span><select aria-label={say("Language","言語")} value={lang} onChange={e=>setLang(e.target.value as Lang)}><option value="en">English</option><option value="ja">日本語</option></select></label></header>
 <main className="guide-main">
 {!ready?<p role="status">{say("Loading…","読み込み中…")}</p>:error?<section className="guide-section"><h1>{say("Couldn’t load the guide","読み込めませんでした")}</h1><button className="secondary" onClick={()=>setRetry(v=>v+1)}>{say("Try again","もう一度試す")}</button></section>:guide?shop&&shopSign?<>
 <section className="guide-heading"><p>{regionLabel(shop.city,lang)}</p><h1>{shop.name}</h1><p>{lang==="ja"?shop.offerings_ja:shop.offerings_en}</p>{shop.demo&&<p className="guide-note">{say("Demo listing · not a registered partner. Menus and prices are examples.","デモ掲載です。実際の登録店ではありません。メニュー・価格はサンプルです。")}</p>}</section>
 <Photo sign={shopSign} shop={shop} lang={lang}/><div className="guide-actions"><button className="secondary" onClick={()=>speak(shop.sign_text||shop.name)}>{say("Listen to the sign","看板の発音を聞く")}</button><a className="primary" href={"?learn=1&city="+encodeURIComponent(shop.city)+"&lang="+lang}>{say("Try signs from this area","この地域の看板で練習")}</a></div>
 <section className="guide-section"><h2>{say("Menu","メニュー")}</h2>{shop.menu_items?.filter(m=>m.available).map((m,i)=><div className="guide-menu-row" key={i}><span><strong>{m.nameKo}</strong><small>{(lang==="ja"?m.nameJa:m.nameEn)||m.nameKo}</small></span><span>₩{m.priceKrw.toLocaleString()}</span></div>)}{!shop.menu_items?.some(m=>m.available)&&<p>{say("The owner hasn’t added a menu yet.","メニューはまだ登録されていません。")}</p>}</section>
 <section className="guide-section"><h2>{say("Location","場所")}</h2><p>{shop.address}</p>{shop.hours&&<p>{shop.hours}</p>}<a className="guide-link" target="_blank" rel="noopener noreferrer" href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(shop.address+" "+shop.name.replace(" · DEMO",""))}>{say("Find on a map ↗","地図で探す ↗")}</a></section>
 <section className="guide-section"><h2>{say("About this place","お店について")}</h2><Description text={lang==="ja"?shop.description_ja:shop.description_en} lang={lang}/></section>
 </>:<section className="guide-section"><h1>{say("This listing is unavailable","この掲載は表示できません")}</h1><a className="guide-link" href={"?learn=1&lang="+lang}>{say("Try reading other signs","ほかの看板で練習する")}</a></section>:!started?<section className="guide-intro"><p className="guide-eyebrow">{say("Before your trip","旅に出る前に")}</p><h1>{say("Read the signs. Find your way.","看板が読めると、旅が広がる。")}</h1><p>{say("Try up to five real signs from Korea. No account needed.","韓国の実際の看板で、最大5枚の読み取り体験。登録は不要です。")}</p><label>{say("Choose an area","地域を選ぶ")}<select value={chosen} onChange={e=>setRegion(e.target.value)}>{regions.map(r=><option key={r} value={r}>{regionLabel(r,lang)}</option>)}</select></label><button className="primary" disabled={!catalog.length} onClick={start}>{say("Start reading","読んでみる")}</button>{validTrial&&trial.answers.length<trial.ids.length&&<button className="secondary" onClick={()=>setStarted(true)}>{say("Continue my set","途中から続ける")} · {trial.answers.length}/{trial.ids.length}</button>}<p className="guide-note">{say("Progress stays in this browser. It does not sync to the app.","進み具合はこのブラウザに保存されます。アプリとは同期されません。")}</p></section>:sign?<>
 <div className="guide-study-top" ref={studyTop}><button className="text-button" onClick={()=>setStarted(false)}>{say("Close","閉じる")}</button><span>{trial!.answers.length+1} / {trial!.ids.length}</span><button className="text-button" onClick={()=>{setTrial(hintPublicTrial);speak(sign.ko)}}>{say("Listen","発音")}</button></div>
 <Photo sign={sign} shop={shops.find(s=>s.id===sign.shopId)} lang={lang} onReady={setPhotoReady}/>
 {trial?.hinted&&<div className="guide-answer"><strong>{sign.ko}</strong><p>{sign[lang]}</p></div>}
 <div className="guide-answer-actions"><button className="secondary" disabled={!photoReady} onClick={()=>answer(false)}>{say("Don’t know","わからない")}</button><button className="primary" disabled={!photoReady} onClick={()=>answer(true)}>{say("Know it","わかる")}</button></div>
 <button className="text-button" onClick={()=>setTrial(hintPublicTrial)}>{say("Show reading and meaning","読み方・意味を見る")}</button>
 {credit&&<details className="guide-credit"><summary>{say("Photo details","写真情報")} · {credit.captured}</summary><p>{credit.author} · {credit.license}</p><a target="_blank" rel="noopener noreferrer" href={credit.sourcePage}>{say("Source","出典")}</a> · <a target="_blank" rel="noopener noreferrer" href={credit.licenseUrl}>{say("License","ライセンス")}</a><p>{say("The capture date does not confirm the shop is still open.","撮影日は、現在の営業状況を保証するものではありません。")}</p></details>}
 </>:validTrial?<section className="guide-section"><h1>{say("A little more familiar","少し見慣れてきましたね")}</h1><p>{say(`You marked ${trial.answers.filter(a=>a.known).length} of ${trial.ids.length} as familiar.`,`${trial.ids.length}枚中${trial.answers.filter(a=>a.known).length}枚を「わかる」にしました。`)}</p><p className="guide-note">{say(`${trial.answers.filter(a=>a.hinted).length} practised with help. These are self-reported results.`,`ヒント使用は${trial.answers.filter(a=>a.hinted).length}枚。自己申告による結果です。`)}</p><h2>{say("Places you just read","読んだお店を見てみよう")}</h2>{catalog.filter(s=>trial.ids.includes(s.id)&&s.shopId).map(s=><a className="guide-place" key={s.id} href={placeURL(s.shopId!)}><strong>{s.shopName}</strong><span>{lang==="ja"?s.offerings_ja:s.offerings_en} →</span></a>)}{!catalog.some(s=>trial.ids.includes(s.id)&&s.shopId)&&<p>{say("This set has no merchant listings.","このセットには店舗の紹介ページがありません。")}</p>}<button className="primary" onClick={()=>setStarted(false)}>{say("Choose another area","ほかの地域で練習")}</button><button className="text-button" onClick={()=>{setTrial(null);setStarted(false)}}>{say("Clear this browser’s progress","このブラウザの記録を消去")}</button></section>:<section className="guide-section"><h1>{say("This set has changed","看板の内容が更新されました")}</h1><button className="primary" onClick={()=>{setTrial(null);setStarted(false)}}>{say("Choose a new set","新しいセットを選ぶ")}</button></section>}
 {message&&<p role="status" className="guide-note">{message}</p>}
 </main><footer className="guide-footer">Sign Korean · {say("A guide to reading real Korean signs","韓国の実際の看板を読むために")}</footer></div>;
}
