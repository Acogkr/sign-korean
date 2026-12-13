import React, {useState} from "react";
import { Image, Pressable, View, type ImageSourcePropType } from "react-native";
import type {Language} from "../../../packages/domain";
import {Button, Icon, IconButton, Txt, useColors} from "./ui";
import {tr, type TextKey} from "./i18n";
import type {PhotoRegion} from "../assets/photos";

export function StudyHero({image,category,title,place,action,disabled,onAction}:{image:ImageSourcePropType;category:string;title:string;place:string;action:string;disabled?:boolean;onAction:()=>void}){
 const c=useColors();
 return <View style={{borderWidth:1,borderColor:c.border,borderRadius:10,overflow:"hidden",backgroundColor:c.panel}}>
  <View style={{height:190,backgroundColor:c.ink}}>
   <Image source={image} accessibilityLabel={title} style={{width:"100%",height:"100%"}}/>
   <View style={{position:"absolute",top:12,left:12,paddingHorizontal:10,paddingVertical:5,backgroundColor:"#FFFFFFF2",borderRadius:3}}><Txt size={12} bold style={{color:"#222C3B"}}>{category}</Txt></View>
   <View pointerEvents="none" style={{position:"absolute",right:12,bottom:12,width:20,height:20,borderRightWidth:2,borderBottomWidth:2,borderColor:"#FFFFFF"}}/>
  </View>
  <View style={{padding:16,gap:16}}>
   <View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{width:3,height:36,backgroundColor:c.coral}}/><View style={{flex:1,minWidth:0,gap:3}}><Txt size={21} bold>{title}</Txt><Txt muted size={13}>{place}</Txt></View></View>
   <Button title={action} icon="arrow" disabled={disabled} onPress={onAction}/>
  </View>
 </View>;
}
export function ReviewHeader({count,lang,action,onAction}:{count:number;lang:Language;action:string;onAction:()=>void}){
 const label=lang==="ja"?`${count}枚の看板`:lang==="ko"?`복습할 간판 ${count}개`:`${count} ${count===1?"sign":"signs"} to review`;
 return <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
  <Txt size={14} muted style={{flex:1,minWidth:0}}>{label}</Txt>
  <Button title={action} style={{maxWidth:"58%",paddingHorizontal:16}} onPress={onAction}/>
 </View>;
}
export function ReviewSign({image,region,title,meaning,place,listenLabel,photoUnavailable,onListen,divider=true}:{
 image:ImageSourcePropType;region?:PhotoRegion;title:string;meaning:string;place:string;listenLabel:string;photoUnavailable:string;onListen:()=>void;divider?:boolean;
}){
 const c=useColors();
 const [failed,setFailed]=useState(false);
 const [photoWidth,setPhotoWidth]=useState(288);
 const photoHeight=Math.min(180,Math.round(photoWidth*.55));
 const scale=region?Math.min(photoWidth/region.width,photoHeight/region.height):1;
 // Keep the entire sign region visible, using the surrounding street photo to fill the frame.
 const offset=(frame:number,source:number,start:number,length:number)=>source*scale<frame?(frame-source*scale)/2:Math.min(0,Math.max(frame-source*scale,(frame-length*scale)/2-start*scale));
 return <View style={{gap:12,paddingBottom:24,borderBottomWidth:divider?1:0,borderBottomColor:c.border}}>
   <View onLayout={event=>setPhotoWidth(event.nativeEvent.layout.width)} accessibilityRole="image" accessibilityLabel={failed?photoUnavailable:title} style={{width:"100%",height:photoHeight,borderRadius:3,overflow:"hidden",backgroundColor:c.bg,alignItems:"center",justifyContent:"center"}}>
    {failed?<Txt size={12} muted style={{padding:10,textAlign:"center"}}>{photoUnavailable}</Txt>:region?
     <Image accessible={false} source={image} onError={()=>setFailed(true)} resizeMode="stretch" style={{position:"absolute",width:region.sourceWidth*scale,height:region.sourceHeight*scale,left:offset(photoWidth,region.sourceWidth,region.x||0,region.width),top:offset(photoHeight,region.sourceHeight,region.y||0,region.height)}}/>:
     <Image accessible={false} source={image} onError={()=>setFailed(true)} resizeMode="contain" style={{width:"100%",height:"100%"}}/>}
   </View>
  <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
   <View style={{flex:1,minWidth:0,gap:4}}>
    {!!place&&<Txt size={13} muted>{place}</Txt>}
    <Txt size={18} bold>{title.replace(/\s+/,"\n")}</Txt>
   </View>
   <IconButton name="speaker" label={listenLabel} onPress={onListen}/>
  </View>
  <Txt muted size={14}>{meaning}</Txt>
 </View>;
}
export function AppTabs({business,tab,lang,onChange}:{business:boolean;tab:string;lang:Language;onChange:(tab:string)=>void}){
 const c=useColors();
 const label=(id:string)=>business?({home:"대시보드",discover:"가게 관리",history:"성과 분석",settings:"설정"} as Record<string,string>)[id]:tr(lang,id as TextKey);
 return <View style={{flexDirection:"row",paddingTop:7,paddingHorizontal:8,backgroundColor:c.panel}}>
  {(business?["home","discover","history","settings"]:["home","review","history","discover","settings"]).map(id=><Pressable key={id} accessibilityRole="tab" accessibilityLabel={label(id)} accessibilityState={{selected:tab===id}} aria-selected={tab===id} onPress={()=>onChange(id)}
   style={({pressed})=>({flex:1,minHeight:56,alignItems:"center",justifyContent:"center",gap:4,opacity:pressed?.65:1})}>
   <View style={{position:"absolute",top:0,width:20,height:2,backgroundColor:tab===id?c.coral:"transparent"}}/>
   <Icon name={id} size={21} color={tab===id?c.accent:c.muted}/><Txt size={12} bold={tab===id} style={{color:tab===id?c.accent:c.muted,textAlign:"center"}}>{label(id)}</Txt>
  </Pressable>)}
 </View>;
}
