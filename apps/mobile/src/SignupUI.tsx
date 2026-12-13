import React, { useState } from "react";
import { Pressable, View, type TextInputProps } from "react-native";
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";
import { brandLight, brandDark } from "../../../packages/brand/theme";
import { Field, Icon, Txt, useColors } from "./ui";

export const signupPalette=(background:string)=>background===brandDark.bg?brandDark:brandLight;
export const useSignupPalette=()=>signupPalette(useColors().bg);

/** Flat architectural sign drawings. No mascot, glossy highlights, or reward tokens. */
export function SignupArt({kind,size=100}:{kind:"learn"|"shop"|"terms";size?:number}) {
 const c=useSignupPalette();
 return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{width:size,height:size,flexShrink:0}}>
  <Svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
   {kind==="learn"?<>
    <Rect x="16" y="23" width="88" height="74" rx="3" fill="#3556C4"/>
    <Path d="M23 43V30h15M82 30h15v13M23 78v12h15M82 90h15V78" stroke="#B9C8F2" strokeWidth="2" fill="none"/>
    <SvgText x="60" y="72" fontSize="32" fontWeight="600" textAnchor="middle" fill="#FFFFFF">읽다</SvgText>
    <Rect x="76" y="89" width="30" height="12" fill="#D96B53"/>
   </>:kind==="shop"?<>
    <Path d="M29 28V14h52v14" stroke={c.muted} strokeWidth="3" fill="none"/>
    <Rect x="16" y="27" width="88" height="50" rx="3" fill="#D96B53"/>
    <SvgText x="60" y="61" fontSize="27" fontWeight="600" textAnchor="middle" fill="#FFFFFF">가게</SvgText>
    <Path d="M26 83v22h68V83M61 83v22" stroke={c.muted} strokeWidth="3" fill="none"/>
    <Path d="M34 91h18M70 91h16" stroke={c.border} strokeWidth="3"/>
   </>:<>
    <Rect x="28" y="14" width="64" height="90" rx="3" fill={c.panel} stroke={c.border} strokeWidth="2"/>
    <Rect x="28" y="14" width="64" height="16" fill="#3556C4"/>
    <Path d="M40 45h40M40 57h30M40 69h20" stroke={c.muted} strokeWidth="2"/>
    <Path d="m67 84 7 7 17-19" stroke={c.success} strokeWidth="4" fill="none"/>
    <Rect x="20" y="85" width="26" height="5" fill="#D96B53"/>
   </>}
  </Svg>
 </View>;
}

export function StreetScene(){
 const c=useSignupPalette();
 return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{width:"100%",height:138}}>
 <Svg width="100%" height="138" viewBox="0 0 340 138" aria-hidden>
  <Path d="M4 125h332M28 123V35h94v88M135 123V14h72v109M220 123V43h88v80" stroke={c.border} strokeWidth="2" fill="none"/>
  <Rect x="18" y="47" width="114" height="43" rx="2" fill="#3556C4"/>
  <SvgText x="75" y="77" fontSize="25" fontWeight="600" textAnchor="middle" fill="#FFFFFF">간판</SvgText>
  <Path d="M35 58v-4h14M102 54h13v7M35 79v5h14M102 84h13v-5" stroke="#B4C5F7" strokeWidth="1.5" fill="none"/>
  <Rect x="150" y="24" width="42" height="77" rx="2" fill="#D96B53"/>
  <SvgText x="171" y="55" fontSize="25" fontWeight="500" textAnchor="middle" fill="#FFFFFF">오</SvgText>
  <SvgText x="171" y="84" fontSize="25" fontWeight="500" textAnchor="middle" fill="#FFFFFF">늘</SvgText>
  <Rect x="215" y="62" width="101" height="29" rx="2" fill="#E6C36E"/>
  <SvgText x="265" y="83" fontSize="18" fontWeight="600" textAnchor="middle" fill="#403526">식당</SvgText>
  <Path d="M43 96h28v28M85 96h27v28M232 97h29v27M273 97h22v27M146 106h48" stroke={c.muted} strokeWidth="1.5" fill="none"/>
 </Svg></View>;
}

export function SignupButton({title,onPress,disabled=false,business=false,busy=false}:{title:string;onPress:()=>void;disabled?:boolean;business?:boolean;busy?:boolean}){
 const c=useSignupPalette(),ink=c===brandDark?"#17243A":"#FFFFFF";
 return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled,busy}} disabled={disabled} onPress={onPress}
  style={({pressed})=>({minHeight:54,paddingHorizontal:18,paddingVertical:13,borderRadius:9,backgroundColor:disabled?c.border:c.accent,
   flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:14,opacity:pressed?.85:1})}>
  <Txt size={16} bold style={{color:disabled?c.muted:ink,flexShrink:1}}>{title}</Txt>{!busy&&<Icon name="arrow" size={20} color={disabled?c.muted:ink}/>}
 </Pressable>;
}
export function SignupField(props:TextInputProps&{label:string;business?:boolean}){
 const c=useSignupPalette(),[focused,setFocused]=useState(false);const{business,...field}=props;
 return <Field {...field} onFocus={e=>{setFocused(true);props.onFocus?.(e);}} onBlur={e=>{setFocused(false);props.onBlur?.(e);}}
  style={[{minHeight:54,borderRadius:8,borderWidth:1.5,backgroundColor:c.panel,borderColor:focused?c.accent:c.border,fontSize:16,lineHeight:24},props.style]}/>;
}
export function SignupProgress({step,onBack,label,business,disabled=false}:{step:number;onBack:()=>void;label:string;business:boolean;disabled?:boolean}){
 const c=useSignupPalette();
 return <View style={{flexDirection:"row",gap:16,alignItems:"center",minHeight:44}}>
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onBack} hitSlop={4}
   style={({pressed})=>({width:44,height:44,borderRadius:8,backgroundColor:pressed?c.soft:"transparent",alignItems:"center",justifyContent:"center",opacity:disabled?.5:1})}><Icon name="back"/></Pressable>
  <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:2,now:step}} style={{flex:1,flexDirection:"row",gap:6}}>
   {[1,2].map(n=><View key={n} style={{flex:1,height:3,backgroundColor:step>=n?(business?c.coral:c.accent):c.border}}/>)}</View>
  <Txt size={13} muted style={{fontVariant:["tabular-nums"]}}>{step} / 2</Txt>
 </View>;
}
