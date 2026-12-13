import React from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import type { Draft, Language, Terms } from "../../../packages/domain";
import { registrationDetailsValid, resolveLearnerLanguage } from "../../../packages/domain/onboarding";
import { Colors, Icon, Page, Txt, useColors } from "./ui";
import { Brand } from "./Brand";
import { HangulRain } from "./HangulRain";
import { ConsentOption } from "./ConsentOption";
import { SignupArt, SignupButton, SignupField, SignupProgress, signupPalette, useSignupPalette } from "./SignupUI";

type Props = {
  draft: Draft; language: Language; entryLanguage: Language;
  setDraft: (next: Draft) => void; onRole: (role: "learner" | "merchant") => void; onLanguage: (language: "en" | "ja") => void;
  onEntryLanguage: (language: Language) => void;
  onBack: () => void; onContinue: () => void; onComplete: () => void;
  privacy: Terms | null; businessTerms: Terms | null;
  accepted: boolean; businessAccepted: boolean; analytics: boolean;
  onPrivacy: () => void; onBusiness: () => void; onAnalytics: () => void;
  disabled: boolean; busy?: boolean; saving: boolean; error: string; storeSearch?: React.ReactNode; notice?: React.ReactNode; footer?: React.ReactNode;
};

function RoleOption({kind,title,subtitle,onPress,disabled}: {kind:"learn"|"shop";title:string;subtitle:string;onPress:()=>void;disabled:boolean}) {
  const c=useSignupPalette(), shop=kind==="shop", compact=useWindowDimensions().width<360;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={subtitle} accessibilityState={{disabled}} onPress={onPress} disabled={disabled}
    style={({pressed})=>({paddingVertical:18,paddingHorizontal:compact?12:14,borderWidth:1,borderColor:pressed?(shop?c.coral:c.accent):c.border,borderRadius:10,
      backgroundColor:pressed?c.soft:c.panel,flexDirection:"row",alignItems:"center",gap:compact?10:12,opacity:disabled?.5:1})}>
    <View style={{position:"absolute",left:-1,top:20,bottom:20,width:3,backgroundColor:shop?c.coral:c.accent}}/>
    <SignupArt kind={kind} size={compact?56:70}/>
    <View style={{flex:1,minWidth:0,gap:6}}>
      <Txt size={19} bold style={{lineHeight:27}}>{title}</Txt>
      <Txt size={14} muted style={{lineHeight:21}}>{subtitle}</Txt>
    </View>
    <Icon name="next" size={20} color={c.muted}/>
  </Pressable>;
}

export function RegistrationScreen(p: Props) {
  const base=useColors();
  return <Colors.Provider value={signupPalette(base.bg)}><SignupContent {...p}/></Colors.Provider>;
}

function SignupContent(p: Props) {
  const c=useSignupPalette(), d=p.draft, {width,height}=useWindowDimensions();
  const step=d.role?d.step||0:0, merchant=d.role==="merchant", ja=p.language==="ja";
  const learnerLanguage=resolveLearnerLanguage(p.entryLanguage);
  const title=step===0
    ?p.entryLanguage==="ko"?"어떻게 시작할까요?":p.entryLanguage==="ja"?"さあ、始めましょう":"Let’s get started"
    :step===1?merchant?"내 가게를 소개해요":ja?"プロフィール":"Your profile"
    :merchant?"시작 전, 확인해 주세요":ja?"ご利用にあたって":"Before you begin";
  const backLabel=p.language==="ko"?"뒤로":ja?"戻る":"Back";
  const nextLabel=merchant?"다음":ja?"次へ":"Continue";
  const completeLabel=merchant?"등록 완료":ja?"学習を始める":"Start learning";
  const valid=registrationDetailsValid(d);
  return <Page key={String(step)+String(d.role)}>
    {step>0?<SignupProgress step={step} onBack={p.onBack} label={backLabel} business={merchant} disabled={!!p.busy}/>:<View style={{minHeight:44,justifyContent:"center"}}><Brand/></View>}
    {step===0?<View style={{gap:22,paddingBottom:4}}>
      <HangulRain height={Math.min(220,Math.max(140,height*.23))} tone="brand"/>
      <Txt accessibilityRole="header" size={26} bold style={{lineHeight:35,letterSpacing:-.5}}>{title}</Txt>
    </View>:<View style={{gap:8,paddingBottom:4}}>
      <View style={{width:26,height:3,backgroundColor:merchant?c.coral:c.accent,marginBottom:6}}/>
      <Txt accessibilityRole="header" size={25} bold style={{lineHeight:34,letterSpacing:-.4}}>{title}</Txt>
      {step===1&&<Txt size={15} muted style={{lineHeight:23}}>{merchant?"가게 정보는 나중에도 바꿀 수 있어요.":ja?"表示言語とニックネームを設定してください。":"Choose your language and nickname."}</Txt>}
    </View>}
    {p.notice}
    <View pointerEvents={p.disabled?"none":"auto"} style={{gap:24}}>
      {step===0?<View style={{gap:16}}>
        <RoleOption kind="learn" title={learnerLanguage==="ja"?"韓国語を学ぶ":"Learn Korean"}
          subtitle={learnerLanguage==="ja"?"街の看板を読もう。":"Read the signs. Explore Korea."} onPress={()=>p.onRole("learner")} disabled={p.disabled}/>
        <RoleOption kind="shop" title="내 가게 알리기" subtitle="우리 가게를 한국 여행자에게." onPress={()=>p.onRole("merchant")} disabled={p.disabled}/>
        <View accessibilityRole="radiogroup" accessibilityLabel={p.entryLanguage==="ko"?"표시 언어":p.entryLanguage==="ja"?"表示言語":"Display language"}
          style={{flexDirection:"row",gap:4,padding:4,marginTop:4,borderWidth:1,borderColor:c.border,borderRadius:9}}>
          {([["ko","한국어"],["en","English"],["ja","日本語"]] as const).map(([language,label])=>{
            const selected=p.entryLanguage===language;
            return <Pressable key={language} accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected}
              accessibilityState={{checked:selected,disabled:p.disabled}} disabled={p.disabled} onPress={()=>p.onEntryLanguage(language)}
              style={({pressed})=>({flex:1,minWidth:0,minHeight:44,paddingVertical:10,paddingHorizontal:6,borderRadius:6,alignItems:"center",justifyContent:"center",backgroundColor:selected?c.soft:"transparent",opacity:pressed?.7:1})}>
              <Txt size={14} style={{fontWeight:selected?"600":"400",color:selected?c.accent:c.muted}}>{label}</Txt>
            </Pressable>;
          })}
        </View>
      </View>:step===1?<>
        {!merchant&&<View style={{gap:10}}>
          <Txt size={14} bold>{ja?"表示言語":"App language"}</Txt>
          <View accessibilityRole="radiogroup" accessibilityLabel={ja?"表示言語":"App language"} style={{flexDirection:width<340?"column":"row",gap:12}}>
            {([["en","English"],["ja","日本語"]] as const).map(([language,label])=>{
              const selected=p.language===language;
              return <Pressable key={language} accessibilityRole="radio" accessibilityLabel={label} aria-checked={selected} accessibilityState={{checked:selected,disabled:p.disabled}} disabled={p.disabled} onPress={()=>p.onLanguage(language)}
                style={({pressed})=>({flex:1,minHeight:62,paddingHorizontal:14,paddingVertical:14,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,borderRadius:8,borderWidth:1.5,
                  borderColor:selected?c.accent:c.border,backgroundColor:selected?c.soft:c.panel,opacity:pressed?.8:1})}>
                <Txt size={17} bold style={{fontWeight:selected?"600":"400",color:selected?c.accent:c.ink}}>{label}</Txt>
                <View style={{width:23,height:23,borderRadius:4,borderWidth:1,borderColor:selected?c.accent:c.border,backgroundColor:selected?c.accent:c.panel,alignItems:"center",justifyContent:"center"}}>{selected&&<Icon name="check" size={16} color={c.bg==="#151D29"?"#17243A":"#FFFFFF"}/>}</View>
              </Pressable>;
            })}
          </View>
        </View>}
        {merchant&&<View style={{gap:18}}>
          {p.storeSearch}
          <SignupField business label="가게 이름" value={d.name||""} maxLength={100} onChangeText={name=>p.setDraft({...d,name})} placeholder="가게 이름을 입력해 주세요" autoCorrect={false}/>
          <SignupField business label="지역" value={d.city||""} maxLength={60} onChangeText={city=>p.setDraft({...d,city})} placeholder="예: 경기도 평택시"/>
          <SignupField business label="가게 주소" value={d.address||""} maxLength={200} onChangeText={address=>p.setDraft({...d,address})} placeholder="도로명과 상세 주소"/>
        </View>}
        <SignupField business={merchant} label={merchant?"닉네임":ja?"ニックネーム":"Nickname"} value={d.nickname||""} maxLength={32} onChangeText={nickname=>p.setDraft({...d,nickname})}
          autoCorrect={false} autoCapitalize="none" returnKeyType="next" onSubmitEditing={()=>{if(valid&&!p.disabled)p.onContinue();}}/>
        <SignupButton title={nextLabel} business={merchant} disabled={p.disabled||!valid} onPress={p.onContinue}/>
      </>:<View style={{gap:14}}>
        {p.privacy&&<ConsentOption appearance="street" disabled={p.disabled} title={merchant?"개인정보 수집·이용 동의":ja?"個人情報の取り扱いに同意":"Consent to personal data use"} document={p.privacy} lang={p.language} checked={p.accepted} onChange={p.onPrivacy}/>}
        {merchant&&p.businessTerms&&<ConsentOption appearance="street" disabled={p.disabled} title="사업자 이용약관 동의" document={p.businessTerms} lang="ko" checked={p.businessAccepted} onChange={p.onBusiness}/>}
        <ConsentOption appearance="street" disabled={p.disabled} optional title={merchant?"가게 활동 통계 공유":ja?"お店の利用状況を共有":"Share shop activity"} lang={p.language} checked={p.analytics} onChange={p.onAnalytics}
          description={merchant?"동의하지 않아도 이용할 수 있어요.":ja?"同意しなくてもご利用いただけます。":"You can use the app without this."}/>
        <View style={{paddingTop:10}}><SignupButton title={p.busy?(merchant?"처리 중…":ja?"処理中…":"Please wait…"):completeLabel} business={merchant} busy={p.busy}
          disabled={p.disabled||!p.accepted||!p.privacy||p.privacy.language!==p.language||!valid||(merchant&&(!p.businessAccepted||!p.businessTerms))} onPress={p.onComplete}/></View>
      </View>}
    </View>
    {!!p.error&&<Txt size={14} style={{color:c.danger}}>{p.error}</Txt>}
    {p.saving&&<Txt size={12} muted>{merchant?"저장 중…":ja?"保存中…":"Saving…"}</Txt>}
    <View style={{paddingTop:4}}>{p.footer}</View>
  </Page>;
}
