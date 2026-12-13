import React from "react";
import {ActivityIndicator,Image,Pressable,View,useWindowDimensions,type ImageSourcePropType} from "react-native";
import {statusText,type Dashboard,type Shop} from "../../../packages/domain";
import {Button,Card,Icon,IconButton,MetricCard,Page,Row,RowGroup,Txt,useColors} from "./ui";
import {Bars} from "./ActivityPanels";

export function BusinessHome({tab,title,dashboard,shops,onRefresh,onEdit,onWeb,photo,loadFailed=false}:{tab:string;title:string;dashboard:Dashboard|null;shops:Shop[];onRefresh:()=>void;onEdit:(shop:Shop|null)=>void;onWeb:()=>void;photo:(shop:Shop)=>ImageSourcePropType|null;loadFailed?:boolean}){
 const c=useColors();
 const {width}=useWindowDimensions();
 const metricRows=[[["reach","도달 계정"],["qualified","학습 노출"]],[["detail","상세를 본 계정"],["save","저장한 계정"]]];
 const metricValue=(key:string)=>(key==="reach"?dashboard?.uniqueReach:key==="qualified"?dashboard?.qualifiedImpressions:dashboard?.uniqueActions?.[key])||0;
 const wideMetrics=width<420 && metricRows.flat().some(([key])=>metricValue(key).toLocaleString().length>8);
 if(!dashboard)return <Page title={title}><Card>{loadFailed?<><Txt bold>정보를 불러오지 못했습니다</Txt><Txt muted size={14}>연결 상태를 확인한 뒤 다시 시도해 주세요.</Txt><Button title="다시 불러오기" onPress={onRefresh}/></>:<><ActivityIndicator color={c.accent}/><Txt muted size={14}>가게와 성과 정보를 불러오는 중입니다.</Txt></>}</Card></Page>;
 return <Page title={title} subtitle={tab==="home"?"최근 30일 · 한국 표준시":undefined} headerAction={<IconButton name="review" label="새로고침" onPress={onRefresh}/>}>
  {loadFailed&&<Card><Txt muted size={14}>최신 정보를 불러오지 못해 이전에 불러온 내용을 표시합니다.</Txt><Button title="다시 불러오기" kind="secondary" onPress={onRefresh}/></Card>}
  {tab==="home"&&<>
   <Card style={{padding:4,gap:0}}>
    {(wideMetrics?metricRows.flat().map(metric=>[metric]):metricRows).map((row,i)=><View key={i} style={{flexDirection:"row",borderTopWidth:i?1:0,borderTopColor:c.border}}>
     {row.map(([key,label],index)=><View key={key} style={{flex:1,minWidth:0,borderLeftWidth:wideMetrics?0:1,borderLeftColor:index?c.border:"transparent"}}><MetricCard label={label} value={metricValue(key)} horizontal={wideMetrics}/></View>)}
    </View>)}
   </Card>
   <Card><Txt bold>일별 활동</Txt><Bars daily={dashboard?.daily||[]}/><Txt size={12} muted>통계 공유에 동의한 사용자의 활동만 반영합니다. 실제 방문이나 매출을 뜻하지 않습니다.</Txt></Card>
  </>}
  <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12}}><Txt size={18} bold style={{flex:1,minWidth:0}}>등록한 가게</Txt><Button title="가게 등록" kind="secondary" icon="plus" onPress={()=>onEdit(null)}/></View>
  {shops.length?<Card style={{paddingVertical:0,gap:0}}>{shops.map((s,index)=>{
   const image=photo(s);
   return <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={s.name+" 정보 관리"} onPress={()=>onEdit(s)} style={({pressed})=>({paddingVertical:16,borderTopWidth:index?1:0,borderTopColor:c.border,flexDirection:"row",gap:14,alignItems:"center",opacity:pressed?.65:1})}>
    {image?<Image source={image} style={{width:60,height:64,borderRadius:4}}/>:<View style={{width:60,height:64,borderRadius:4,backgroundColor:c.coralSoft,alignItems:"center",justifyContent:"center"}}><Icon name="store" size={24} color={c.coralInk}/></View>}
    <View style={{flex:1,minWidth:0,gap:6}}><Txt bold>{s.name}</Txt><Txt size={13} muted>{s.city} · {statusText[s.status]}</Txt></View><Icon name="next"/>
   </Pressable>;
  })}</Card>:<Card><Txt bold>등록한 가게가 없습니다</Txt><Txt muted size={14}>가게 정보와 간판 사진을 등록해 보세요.</Txt></Card>}
  <RowGroup><Row title="웹 관리 화면" subtitle="가게 정보 · 성과 분석" icon="globe" onPress={onWeb}/></RowGroup>
 </Page>;
}
