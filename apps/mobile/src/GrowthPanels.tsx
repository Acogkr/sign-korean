import {photoCredits} from "../../../packages/domain/photo-credits";
import React, {useState} from "react";
import {Image, Linking, Modal, View, useWindowDimensions} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import type {Language, LearningSign, Shop, Study} from "../../../packages/domain";
import {availableRegions, cityOf, regionLabel, weeklySummary, type ReadingCheck} from "../../../packages/domain/learning-growth";
import {Button,Card,IconButton,Page,Row,RowGroup,Txt,useColors} from "./ui";
import {copy} from "./ProductPanels";
import {tr, type TextKey} from "./i18n";

export function RegionPicker({catalog,value,lang,onChange}:{catalog:LearningSign[];value:string;lang:Language;onChange:(v:string)=>void}) {
 const [open,setOpen]=useState(false);const c=useColors();
 const options=availableRegions(catalog);
 return <><RowGroup><Row title={copy(lang,"Location","地域","지역")} value={regionLabel(value,lang)} onPress={()=>setOpen(true)}/></RowGroup>
  <Modal visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><Page title={copy(lang,"Choose a place","行き先を選ぶ","지역 선택")} headerAction={<IconButton name="close" label={copy(lang,"Close","閉じる","닫기")} onPress={()=>setOpen(false)}/>}>
  <RowGroup>{options.map(id=><Row key={id} title={regionLabel(id,lang)} subtitle={copy(lang,`${catalog.filter(w=>id==="All"||cityOf(w)===id).length} ${catalog.filter(w=>id==="All"||cityOf(w)===id).length===1?"sign":"signs"}`,`${catalog.filter(w=>id==="All"||cityOf(w)===id).length}枚の看板`,`${catalog.filter(w=>id==="All"||cityOf(w)===id).length}개 간판`)} choice="radio" selected={value===id} onPress={()=>{onChange(id);setOpen(false)}}/>)}</RowGroup>
  </Page></SafeAreaView></Modal></>;
}
export function TopicPicker({topics,value,lang,onChange}:{topics:string[];value:string;lang:Language;onChange:(v:string)=>void}) {
 const [open,setOpen]=useState(false);const c=useColors();
 const label=(id:string)=>tr(lang,id==="All"?"random":id as TextKey);
 return <><RowGroup><Row title={copy(lang,"Category","ジャンル","분야")} value={label(value)} onPress={()=>setOpen(true)}/></RowGroup>
 <Modal visible={open} animationType="slide" onRequestClose={()=>setOpen(false)}><SafeAreaView style={{flex:1,backgroundColor:c.bg}}><Page title={copy(lang,"Category","ジャンル","분야")} headerAction={<IconButton name="close" label={tr(lang,"close")} onPress={()=>setOpen(false)}/>}>
 <RowGroup>{topics.map(id=><Row key={id} title={label(id)} choice="radio" selected={value===id} onPress={()=>{onChange(id);setOpen(false)}}/>)}</RowGroup>
 </Page></SafeAreaView></Modal></>;
}
export function WeekCard({study,lang,goal,onGoal}:{study:Study;lang:Language;goal:number;onGoal:(n:number)=>void}) {
 const summary=weeklySummary(study);const c=useColors();const [details,setDetails]=useState(false);
 return <Card><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"baseline",gap:12}}>
 <Txt bold size={17}>{copy(lang,"Past 7 days","この7日間","최근 7일")}</Txt>
 <Txt size={14} muted>{copy(lang,`${summary.days} / ${goal} days`,`${summary.days} / ${goal}日`,`${summary.days} / ${goal}일`)}</Txt></View>
 <View accessibilityLabel={copy(lang,`${summary.days} study ${summary.days===1?"day":"days"} in the past 7 days`,`${summary.days}日学習`,`최근 7일 중 ${summary.days}일 학습`)} style={{flexDirection:"row",gap:5}}>{Array.from({length:7},(_,i)=><View key={i} style={{flex:1,height:5,borderRadius:2,backgroundColor:i<summary.days?c.accent:c.border}}/>)}</View>
 <Txt muted size={14}>{copy(lang,`${summary.studied} practice attempts · ${summary.assisted} with help`,`${summary.studied}回学習・ヒント使用${summary.assisted}回`,`${summary.studied}회 학습 · 도움받은 학습 ${summary.assisted}회`)}</Txt>
 <View style={{gap:8}}><Txt muted size={13}>{copy(lang,"Weekly goal","週の学習目標","주간 학습 목표")}</Txt><View style={{flexDirection:"row",gap:8}}>{[3,5,7].map(n=><Button key={n} title={copy(lang,`${n} days`,`${n}日`,`${n}일`)} kind="secondary" selected={goal===n} style={{flex:1,minWidth:0,paddingHorizontal:8}} onPress={()=>onGoal(n)}/>)}</View></View>
 <Row title={copy(lang,"Memory checks","意味の確認結果","기억 확인 결과")} subtitle={summary.checked?copy(lang,`${summary.correct} of ${summary.checked} correct without hints`,`${summary.checked}問中${summary.correct}問正解（ヒントなし）`,`${summary.checked}문제 중 ${summary.correct}문제 힌트 없이 정답`):copy(lang,"No checks yet","まだ記録がありません","아직 확인 기록이 없습니다")} expanded={details} onPress={()=>setDetails(!details)}/>
 {details&&<Txt muted size={13}>{copy(lang,"Checks use signs studied on an earlier day. Hinted answers are recorded separately.","前日までに学んだ看板の結果です。ヒントを使った回答は別に記録します。","하루 이상 지난 간판의 뜻을 확인한 결과입니다. 힌트 사용 결과는 별도로 기록합니다.")}</Txt>}
 </Card>;
}
function CheckPhoto({image,photo,height}:{image:any;photo?:string;height:number}) {
 const {width}=useWindowDimensions();const r=photoCredits[photo||""]?.region;const fittedHeight=r?Math.min(height,Math.max(130,(width-40)*r.height/r.width)):height;const [size,setSize]=useState({width:0,height:fittedHeight});const scale=r?Math.min(size.width/r.width,size.height/r.height):1;
 return <View onLayout={e=>setSize(e.nativeEvent.layout)} style={{height:fittedHeight,width:"100%",backgroundColor:"#151817",borderRadius:10,overflow:"hidden",alignItems:"center",justifyContent:"center"}}>{r?<View style={{width:r.width*scale,height:r.height*scale,overflow:"hidden"}}><Image source={image} resizeMode="stretch" style={{width:r.sourceWidth*scale,height:r.sourceHeight*scale,marginLeft:-r.x*scale,marginTop:-r.y*scale}}/></View>:<Image source={image} resizeMode="contain" style={{width:"100%",height:"100%"}}/>}</View>;
}
export function ReadingCheckScreen({sign,image,question,feedback,hinted,index,count,lang,onChoose,onNext,onHint,onClose,onEnd}:{sign:LearningSign;image:any;question:ReadingCheck;feedback?:{choice:number;correct:boolean};hinted:boolean;index:number;count:number;lang:Language;onChoose:(n:number)=>void;onNext:()=>void;onHint:()=>void;onClose:()=>void;onEnd:()=>void}) {
 const c=useColors();const {height}=useWindowDimensions();const [showCredit,setShowCredit]=useState(false);const credit=photoCredits[question.photo||sign.photo||""];
 return <Page title={copy(lang,"Read the sign","看板を読んでみよう","간판 뜻 확인")} subtitle={`${index+1} / ${count}`} headerAction={<IconButton name="close" label={copy(lang,"Close","閉じる","닫기")} onPress={onClose}/>}>
  <CheckPhoto image={image} photo={question.photo||sign.photo} height={Math.max(170,Math.min(270,height*.32))}/>
  {question.photo&&question.photo!==sign.photo&&<Txt muted size={13}>{copy(lang,"The same sign, in another photo.","同じ看板を、別の写真で確認します。","같은 간판을 다른 사진으로 확인합니다.")}</Txt>}
  <Txt size={15}>{copy(lang,"Choose the matching meaning or name.","看板の意味や店名に合うものを選んでください。","간판에 맞는 뜻이나 이름을 고르세요.")}</Txt>
  {question.options.map((o,i)=><Button key={i} title={o[lang]} kind="secondary" selected={feedback?.choice===i} disabled={!!feedback} onPress={()=>onChoose(i)} style={{minHeight:52}}/>)}
  {feedback ? <Card><Txt bold size={17}>{copy(lang,feedback.correct?"That’s right":"Let’s look again",feedback.correct?"正解です":"もう一度見てみましょう",feedback.correct?"맞았어요":"다시 확인해 볼까요")}</Txt><Txt size={18} bold>{sign.ko}</Txt><Txt>{question.options[question.correct][lang]}</Txt><Txt muted size={13}>{hinted?copy(lang,"Practised with a hint. Kept separate from unaided results.","ヒントを使った練習として記録します。","힌트를 사용한 학습으로 따로 기록합니다."):copy(lang,"A meaning check, not a pronunciation score.","意味の確認です。発音の採点ではありません。","뜻 확인 결과이며 발음 점수는 아닙니다.")}</Txt><Button title={copy(lang,index+1===count?"See results":"Next sign",index+1===count?"結果を見る":"次の看板へ",index+1===count?"결과 보기":"다음 간판")} onPress={onNext}/></Card> : <Button title={copy(lang,"Listen for a hint","発音をヒントにする","발음 힌트 듣기")} icon="speaker" kind="text" onPress={onHint}/>}
  <Button title={copy(lang,"End this check","ここで確認を終える","여기까지 확인하기")} kind="text" onPress={onEnd}/>
  {credit&&<><Button title={copy(lang,"Photo details","写真情報","사진 정보")} kind="text" onPress={()=>setShowCredit(v=>!v)}/>{showCredit&&<View style={{gap:6}}><Txt muted size={12}>{credit.author} · {credit.license} · {credit.captured}</Txt><Button title={copy(lang,"Source & license","出典・ライセンス","출처·라이선스")} kind="text" onPress={()=>Linking.openURL(credit.sourcePage).catch(()=>{})}/></View>}</>}
 </Page>;
}
export function SessionPlaces({signs,shops,lang,onOpen}:{signs:LearningSign[];shops:Shop[];lang:Language;onOpen:(s:LearningSign)=>void}) {
 const places=[...new Map(signs.filter(s=>s.shopId&&shops.some(p=>p.id===s.shopId)).map(s=>[s.shopId,s])).values()].slice(0,3);
 if(!places.length)return null;
 return <Card><Txt bold size={17}>{copy(lang,"Places you just read","今日読んだお店","오늘 읽은 가게")}</Txt><Txt muted size={13}>{copy(lang,"See the menu or save a place for your trip.","メニューを見たり、旅行用に保存したりできます。","메뉴를 확인하고 여행 목록에 저장해 보세요.")}</Txt>{places.map(s=><Row key={s.id} title={s.shopName} subtitle={`${regionLabel(cityOf(s),lang)} · ${lang==="ja"?s.offerings_ja:lang==="ko"?s.offerings_ko:s.offerings_en}`} onPress={()=>onOpen(s)}/>)}</Card>;
}
