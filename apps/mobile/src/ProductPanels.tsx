import React,{useEffect,useState} from "react";
import {AppState,View} from "react-native";
import type {Dashboard,Language,Shop} from "../../../packages/domain";
import {errorText} from "../../../packages/domain";
import type {MenuItem,ReviewPage} from "../../../packages/domain/product";
import {Button,Card,Dialog,Field,Row,Txt,useColors} from "./ui";
import {ApiError,request} from "./api";
export const copy=(lang:Language,en:string,ja:string,ko:string)=>lang==="ja"?ja:lang==="ko"?ko:en;

export function MenuEditor({items,onChange,disabled}:{items:MenuItem[];onChange:(items:MenuItem[])=>void;disabled:boolean}) {
 const change=(i:number,k:keyof MenuItem,v:string|number|boolean)=>onChange(items.map((item,n)=>n===i?{...item,[k]:v}:item));
 return <Card><Txt bold size={17}>메뉴·상품</Txt><Txt muted size={13}>선택 · 최대 20개</Txt>
 {items.map((m,i)=><View key={i} style={{gap:12,paddingVertical:12}} pointerEvents={disabled?"none":"auto"}><Txt bold>메뉴 {i+1}</Txt>
 <Field label="메뉴 이름 · 한국어" value={m.nameKo} maxLength={80} onChangeText={v=>change(i,"nameKo",v)}/>
 <Field label="가격 · 원" keyboardType="number-pad" value={Number.isNaN(m.priceKrw)?"":String(m.priceKrw)} maxLength={8} onChangeText={v=>change(i,"priceKrw",/^\d+$/.test(v)?Number(v):NaN)}/>
 <Field label="English (선택)" value={m.nameEn} maxLength={100} onChangeText={v=>change(i,"nameEn",v)}/>
 <Field label="日本語 (선택)" value={m.nameJa} maxLength={100} onChangeText={v=>change(i,"nameJa",v)}/>
 <Row choice="checkbox" title="판매 중" selected={m.available} onPress={()=>change(i,"available",!m.available)}/>
 <Button title={`메뉴 ${i+1} 삭제`} kind="text" onPress={()=>onChange(items.filter((_,n)=>n!==i))}/>
 </View>)}
 <Button title="메뉴 추가" kind="secondary" disabled={disabled||items.length>=20} onPress={()=>onChange([...items,{nameKo:"",nameEn:"",nameJa:"",priceKrw:0,available:true}])}/></Card>;
}
export function MenuList({shop,lang}:{shop:Shop;lang:Language}) {
 const t=(en:string,ja:string,ko:string)=>copy(lang,en,ja,ko);
 return <Card><Txt bold size={17}>{t("Menu & prices","メニュー・料金","메뉴·가격")}</Txt>
 {!shop.menu_items?.length?<Txt muted size={14}>{t("This shop hasn’t added a menu yet.","このお店のメニューはまだ登録されていません。","아직 등록된 메뉴가 없습니다.")}</Txt>:shop.menu_items.map((m,i)=><View key={i} style={{gap:4,paddingVertical:8}}>
 <View style={{flexDirection:"row",gap:12,justifyContent:"space-between",alignItems:"flex-start"}}><Txt bold style={{flex:1}}>{lang==="ja"?m.nameJa||m.nameKo:lang==="en"?m.nameEn||m.nameKo:m.nameKo}</Txt><Txt>{`₩${m.priceKrw.toLocaleString()}`}</Txt></View>
 {lang!=="ko"&&<Txt muted size={13}>{m.nameKo}</Txt>}{!m.available&&<Txt muted size={13}>{t("Currently unavailable","現在提供していません","현재 판매하지 않음")}</Txt>}
 </View>)}
 {!!shop.menu_items?.length&&<Txt muted size={12}>{t("Prices in Korean won, provided by the shop. Confirm when ordering.","料金は韓国ウォン表示です。注文時にお店でご確認ください。","가게가 제공한 원화 가격입니다. 주문 시 확인해 주세요.")}</Txt>}</Card>;
}
export function Reviews({shopId,lang}:{shopId:string;lang:Language}) {
 const [data,setData]=useState<ReviewPage|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[editing,setEditing]=useState(false),[deleting,setDeleting]=useState(false);
 const [rating,setRating]=useState(0),[body,setBody]=useState(""),[accepted,setAccepted]=useState(false),[notice,setNotice]=useState("");
 const t=(en:string,ja:string,ko:string)=>copy(lang,en,ja,ko);
 const base=`/shops/${shopId}/reviews`;
 const reload=async()=>{setData(await request<ReviewPage>(base));setNotice("")};
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError("");try{await fn()}catch(e){setError(errorText(e instanceof ApiError?e.code:"network",lang))}finally{setBusy(false)}};
 useEffect(()=>{let active=true;request<ReviewPage>(base).then(d=>{if(active)setData(d)}).catch(e=>{if(active)setError(errorText(e instanceof ApiError?e.code:"network",lang))});return()=>{active=false}},[shopId]);
 const begin=()=>{setRating(data?.mine?.rating||0);setBody(data?.mine?.body||"");setAccepted(false);setEditing(true);setNotice("")};
 return <Card><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8}}><Txt bold size={17}>{t("Reviews","口コミ","이용자 후기")}</Txt>{data&&!editing&&<Button title={t("Refresh","更新","새로고침")} kind="text" disabled={busy} onPress={()=>run(reload)}/>}</View>
 <Txt muted size={13}>{t("Submitted by learners. Visits are not verified.","学習者からの投稿です。来店の確認は行っていません。","학습자가 작성한 후기이며 방문 여부는 확인하지 않습니다.")}</Txt>
 {error?<><Txt size={14}>{error}</Txt><Button title={t("Try again","再試行","다시 시도")} kind="secondary" disabled={busy||editing} onPress={()=>run(reload)}/></>:!data?<Txt muted>{t("Loading…","読み込み中…","불러오는 중…")}</Txt>:null}
 {data&&<><Txt bold>{data.count?`${data.average?.toFixed(1)} / 5 · ${data.count}`:t("No reviews yet","まだ口コミはありません","아직 후기가 없습니다")}</Txt>
 {!!notice&&<Txt size={14} accessibilityLiveRegion="polite">{notice}</Txt>}
 {data.mine&&<View style={{gap:8}}><Txt bold size={14}>{t("Your review","自分の口コミ","내 후기")} · {data.mine.status==="approved"?t("Published","公開中","공개 중"):data.mine.status==="rejected"?t("Needs changes","修正が必要です","수정 필요"):t("In review","確認中","검토 중")}</Txt><Txt size={14}>{data.mine.body}</Txt>{!!data.mine.moderation_note&&<Txt muted size={13}>{data.mine.moderation_note}</Txt>}</View>}
 {!editing?<Button title={data.mine?t("Edit your review","口コミを編集","후기 수정"):t("Write a review","口コミを書く","후기 작성")} kind="secondary" disabled={busy} onPress={begin}/>:<View style={{gap:14}}>
 <Txt bold size={14}>{t("Your rating","評価","별점")}</Txt><View style={{flexDirection:"row",gap:6}}>{[1,2,3,4,5].map(n=><Button key={n} title={String(n)} selected={rating===n} kind="secondary" style={{flex:1,paddingHorizontal:4}} disabled={busy} onPress={()=>setRating(n)}/>)}</View>
 <Field label={t("Your experience (5–1,000 characters)","感想（5〜1,000文字）","경험을 적어 주세요 (5~1,000자)")} multiline value={body} maxLength={1000} editable={!busy} onChangeText={setBody}/>
 <Txt muted size={13}>{t("Your nickname, rating, text and update date will be public after review. Don’t include personal details. You can edit or delete it anytime.","ニックネーム・評価・本文・更新日を確認後に公開します。個人情報は書かないでください。投稿は編集・削除できます。","닉네임·별점·본문·수정일은 검토 후 공개됩니다. 개인정보를 적지 마세요. 직접 수정·삭제할 수 있습니다.")}</Txt>
 <Row choice="checkbox" title={t("I agree to publish this review","上記の内容で公開することに同意します","후기 공개에 동의합니다")} selected={accepted} onPress={()=>{if(!busy)setAccepted(!accepted)}}/>
 <Button title={t("Submit for review","確認を依頼","검토 요청")} disabled={busy||!accepted||!rating||body.trim().length<5} onPress={()=>run(async()=>{const result=await request<ReviewPage>(base+"/mine","PUT",{rating,body,language:lang,revision:data.mine?.revision||0,reviewId:data.mine?.id||null,noticeAccepted:accepted});setData(result);setEditing(false);setNotice(t("Submitted. Your review will appear after moderation.","送信しました。確認後に公開されます。","제출했습니다. 검토 후 공개됩니다."))})}/>
 <Button title={t("Cancel","キャンセル","취소")} kind="text" disabled={busy} onPress={()=>setEditing(false)}/></View>}
 {data.mine&&!editing&&<Button title={t("Delete your review","口コミを削除","후기 삭제")} kind="text" disabled={busy} onPress={()=>setDeleting(true)}/>}
 {data.items.filter(r=>r.id!==data.mine?.id).map(r=><View key={r.id} style={{gap:6,paddingVertical:12}}><Txt bold size={14}>{r.nickname} · {r.rating}/5</Txt><Txt muted size={12}>{new Date(r.updated_at).toLocaleDateString(lang==="ja"?"ja-JP":"en-US")}</Txt><Txt size={15}>{r.body}</Txt><Button title={t("Report review","口コミを通報","후기 신고")} kind="text" disabled={busy} onPress={()=>run(async()=>{await request(`/reviews/${r.id}/report`,"POST");setNotice(t("Report sent.","通報しました。","신고를 접수했습니다."))})}/></View>)}
 {data.count>20&&<Txt muted size={12}>{t("Showing the 20 most recent reviews.","最新の20件を表示しています。","최근 후기 20개를 표시합니다.")}</Txt>}</>}
 <Dialog visible={deleting} title={t("Delete your review?","口コミを削除しますか？","후기를 삭제할까요?")} message={t("This removes your review and rating.","口コミと評価が削除されます。","후기와 별점이 삭제됩니다.")} onDismiss={()=>{if(!busy)setDeleting(false)}} actions={[{title:t("Cancel","キャンセル","취소"),kind:"secondary",onPress:()=>setDeleting(false)},{title:t("Delete","削除","삭제"),kind:"danger",onPress:()=>{if(!busy)run(async()=>{await request(base+"/mine","DELETE",{revision:data?.mine?.revision,reviewId:data?.mine?.id});setDeleting(false);await reload();setNotice(t("Your review was deleted.","口コミを削除しました。","후기를 삭제했습니다."))})}}]}/>
 </Card>;
}
export function Analytics({shops}:{shops:Shop[]}) {
 const c=useColors();const [days,setDays]=useState(30),[sid,setSid]=useState(""),[data,setData]=useState<Dashboard|null>(null),[error,setError]=useState(false),[refresh,setRefresh]=useState(0);
 // Keep the current report mounted while polling so its scroll position is preserved.
 useEffect(()=>{setData(null);setError(false)},[days,sid]);
 useEffect(()=>{let active=true;setError(false);request<Dashboard>(`/business/dashboard?days=${days}&shopId=${encodeURIComponent(sid)}`).then(d=>{if(active)setData(d)}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[days,sid,refresh]);
 useEffect(()=>{const timer=setInterval(()=>{if(AppState.currentState==="active")setRefresh(v=>v+1)},30000);const sub=AppState.addEventListener("change",state=>{if(state==="active")setRefresh(v=>v+1)});return()=>{clearInterval(timer);sub.remove()}},[]);
 return <><Button title="통계 새로고침" kind="secondary" onPress={()=>setRefresh(v=>v+1)}/><View style={{flexDirection:"row",gap:8}}>{[7,30,90].map(d=><Button key={d} title={`${d}일`} selected={days===d} kind="secondary" style={{flex:1}} onPress={()=>setDays(d)}/>)}</View>
 <Card><Txt bold size={14}>가게 선택</Txt><Row title="모든 가게" choice="radio" selected={!sid} onPress={()=>setSid("")}/>{shops.map(s=><Row key={s.id} title={s.name} choice="radio" selected={sid===s.id} onPress={()=>setSid(s.id)}/>)}</Card>
 {error&&!data?<><Txt>통계를 불러오지 못했습니다.</Txt><Button title="다시 시도" onPress={()=>setRefresh(v=>v+1)}/></>:!data?<Txt muted>통계를 불러오는 중…</Txt>:<>
 {error&&<Txt muted size={13}>통계를 갱신하지 못했습니다. 이전 통계를 표시합니다.</Txt>}
 <Txt muted size={13}>{data.periodStart} — {data.periodEnd} · 한국 표준시</Txt>
 <Card>{[["도달 계정",data.uniqueReach,"계정"],["학습 노출",data.qualifiedImpressions,"회"],["상세를 본 계정",data.uniqueActions?.detail,"계정"],["메뉴를 본 계정",data.uniqueActions?.menu,"계정"],["저장한 계정",data.uniqueActions?.save,"계정"],["지도를 연 계정",data.uniqueActions?.map,"계정"]].map(([label,value,unit])=><View key={String(label)} style={{flexDirection:"row",justifyContent:"space-between",gap:12,paddingVertical:8}}><Txt size={15}>{label}</Txt><Txt bold>{Number(value||0).toLocaleString()} {unit}</Txt></View>)}<Txt muted size={13}>사진을 2초 이상 본 학습 노출입니다. 같은 계정·가게·학습 회차·화면의 반복은 제외합니다.</Txt></Card>
 <Card><Txt bold size={17}>학습 화면별 노출</Txt>{[["새 간판",data.bySurface?.new],["복습",data.bySurface?.review],["자유 연습",data.bySurface?.practice]].map(([label,count])=><View key={String(label)} style={{flexDirection:"row",justifyContent:"space-between",gap:12}}><Txt size={15}>{label}</Txt><Txt>{count||0}회</Txt></View>)}</Card>
 <Card><Txt bold>일별 활동</Txt>
 {data.daily.some(d=>d.count>0)?<>
 <Txt muted size={13}>총 {data.daily.reduce((sum,d)=>sum+d.count,0).toLocaleString()}회 · 일 최대 {Math.max(...data.daily.map(d=>d.count)).toLocaleString()}회</Txt>
 <View style={{height:100,flexDirection:"row",alignItems:"flex-end",gap:2}}>{data.daily.map(d=><View key={d.date} accessible accessibilityLabel={`${d.date} 활동 ${d.count.toLocaleString()}회`} style={{flex:1,height:d.count/Math.max(1,...data.daily.map(x=>x.count))*100,backgroundColor:c.accent}}/>)}</View>
 <View style={{flexDirection:"row",justifyContent:"space-between",gap:8}}><Txt muted size={12}>{data.periodStart}</Txt><Txt muted size={12}>{data.periodEnd}</Txt></View>
 </>:<Txt muted size={14}>이 기간에 집계된 활동이 없습니다.</Txt>}
 <Txt muted size={12}>동의한 사용자의 활동 횟수이며 방문자 수나 매출을 뜻하지 않습니다.</Txt></Card>
 <Txt bold size={17}>가게별 활동</Txt>{data.byShop?.map(s=><Card key={s.id}><Txt bold>{s.name}</Txt><Txt size={14}>도달 {s.uniqueReach||0}계정 · 학습 노출 {s.qualifiedImpressions||0}회</Txt><Txt muted size={13}>메뉴 {s.totals.menu||0}회 · 지도 {s.totals.map||0}회 · 저장 {s.totals.save||0}회</Txt></Card>)}
 </>}
 </>;
}
