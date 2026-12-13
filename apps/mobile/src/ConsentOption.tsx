import React, { useState } from "react";
import { Pressable, View } from "react-native";
import type { Language, Terms } from "../../../packages/domain";
import { Icon, Row, Txt, useColors } from "./ui";
import { useSignupPalette } from "./SignupUI";

export function ConsentOption({ title, document, checked, onChange, lang, optional = false, disabled = false, description, appearance = "default" }: {
  title: string; document?: Terms; checked: boolean; onChange: () => void;
  lang: Language; optional?: boolean; disabled?: boolean; description?: string; appearance?: "default" | "street";
}) {
  const c = useColors();
  const p = useSignupPalette();
  const [open, setOpen] = useState(false);
  const marker = lang === "ko" ? (optional ? "선택" : "필수") : lang === "ja" ? (optional ? "任意" : "必須") : optional ? "Optional" : "Required";
  const view = lang === "ko" ? "내용 보기" : lang === "ja" ? "内容を読む" : "Read terms";
  const close = lang === "ko" ? "내용 접기" : lang === "ja" ? "閉じる" : "Hide terms";
  if (appearance === "street") return <View style={{borderWidth:1,borderColor:checked?p.accent:p.border,borderRadius:10,overflow:"hidden",backgroundColor:checked?p.soft:p.panel}}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={`[${marker}] ${title}`} accessibilityState={{checked,disabled}} aria-checked={checked} disabled={disabled} onPress={onChange}
      style={({pressed})=>({padding:16,flexDirection:"row",alignItems:"center",gap:13,opacity:disabled?.55:pressed?.75:1})}>
      <View style={{width:26,height:26,borderRadius:4,borderWidth:1.5,borderColor:checked?p.accent:p.muted,backgroundColor:checked?p.accent:p.panel,alignItems:"center",justifyContent:"center"}}>{checked&&<Icon name="check" color={p.bg==="#151D29"?"#17243A":"#FFFFFF"} size={18}/>}</View>
      <View style={{flex:1,minWidth:0,gap:5}}>
        <Txt size={12} bold style={{color:optional?p.muted:p.accent}}>{marker}</Txt>
        <Txt size={15} bold style={{lineHeight:23,fontWeight:"600"}}>{title}</Txt>
      </View>
    </Pressable>
    {description&&<Txt size={13} muted style={{paddingHorizontal:16,paddingBottom:14,lineHeight:21}}>{description}</Txt>}
    {document&&<Pressable accessibilityRole="button" accessibilityLabel={`${title} · ${open?close:view}`} accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)}
      style={({pressed})=>({minHeight:46,paddingHorizontal:16,paddingVertical:10,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12,borderTopWidth:1,borderTopColor:p.border,backgroundColor:pressed?p.soft:"transparent"})}>
      <Txt size={14} bold style={{color:p.accent}}>{open?close:view}</Txt><Icon name={open?"up":"down"} size={17} color={p.accent}/>
    </Pressable>}
    {open&&document&&<View style={{padding:18,gap:20,backgroundColor:p.soft,borderTopWidth:1,borderTopColor:p.border}}>
      {document.sections.map(section=><View key={section.title} style={{gap:8}}><Txt size={14} bold>{section.title}</Txt><Txt size={14} style={{lineHeight:24}}>{section.body}</Txt></View>)}
    </View>}
  </View>;
  return <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 12, overflow: "hidden" }}>
    <View style={{ paddingHorizontal: 16, paddingVertical: 2 }}>
      <View pointerEvents={disabled ? "none" : "auto"} accessibilityState={{ disabled }}>
        <Row choice="checkbox" title={`[${marker}] ${title}`} selected={checked} disabled={disabled} onPress={onChange} />
      </View>
      {description && <Txt size={13} muted style={{ paddingBottom: 12 }}>{description}</Txt>}
      {document && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`${title} · ${open ? close : view}`} onPress={() => setOpen(v => !v)}
        style={({pressed})=>({ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: c.border, opacity:pressed?.65:1 })}>
        <Txt size={14} muted>{open ? close : view}</Txt><Icon name={open ? "up" : "down"} size={16} color={c.muted} />
      </Pressable>}
    </View>
    {open && document && <View style={{ padding: 16, gap: 20, backgroundColor: c.soft, borderTopWidth: 1, borderTopColor: c.border }}>
      {document.sections.map(section => <View key={section.title} style={{ gap: 8 }}>
        <Txt size={14} bold>{section.title}</Txt>
        <Txt size={14} style={{ lineHeight: 23 }}>{section.body}</Txt>
      </View>)}
    </View>}
  </View>;
}
