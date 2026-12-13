import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Keyboard, View } from "react-native";
import * as Localization from "expo-localization";
import { type Draft, type Language, type Terms, type User, errorText } from "../../../packages/domain";
import { chooseAccountRole, registrationDraft, resolveLanguage, resolveLearnerLanguage, registrationDetailsValid } from "../../../packages/domain/onboarding";
import { finishRegistration } from "../../../packages/domain/registration";
import { ApiError, request } from "./api";
import { eraseLocal, readLocal, writeLocal } from "./storage";
import { tr, type TextKey } from "./i18n";
import { Button, Card, Field, IconButton, Page, Row, Txt } from "./ui";
import { RegistrationScreen } from "./RegistrationScreen";
import { StoreSearch } from "./StoreSearch";

type Choices = { privacyVersion?: string; privacy: boolean; businessVersion?: string; business: boolean; analytics: boolean };
type LocalDraft = { draft: Draft; baseRevision: number; dirty: boolean; choices?: Choices; entryLanguage?: Language; learnerLanguage?: "en" | "ja" };

export function Registration({ user, initialPreference, setUser, setLang, run, onLogout, developerAction }: any) {
  const deviceLanguage = Localization.getLocales()[0]?.languageCode;
  const [entryLanguage, setEntryLanguage] = useState(() => resolveLanguage(initialPreference, deviceLanguage));
  const learnerPreference = useRef(resolveLearnerLanguage(initialPreference, deviceLanguage));
  const [d, updateDraft] = useState<Draft>(() => registrationDraft(initialPreference, deviceLanguage));
  const [ready, setReady] = useState(false), [loadAttempt, setLoadAttempt] = useState(0);
  const [privacy, setPrivacy] = useState<Terms | null>(null), [business, setBusiness] = useState<Terms | null>(null);
  const [accepted, setAccepted] = useState(false), [bAccepted, setBAccepted] = useState(false), [analytics, setAnalytics] = useState(false);
  const [privacyGranted, setPrivacyGranted] = useState(false);
  const [revision, setRevision] = useState(0), [saving, setSaving] = useState(false), [finishing, setFinishing] = useState(false);
  const [saveError, setSaveError] = useState(""), [draftConflict, setDraftConflict] = useState(false);
  const finishingRef = useRef(false), revisionRef = useRef(0), queue = useRef(Promise.resolve()), cacheQueue = useRef(Promise.resolve());
  const remoteDraft = useRef<Draft>({});
  const details = (d.step || 0) > 0 && !!d.role;
  const uiLang: Language = !details ? entryLanguage : d.role === "merchant" ? "ko" : resolveLearnerLanguage(d.languagePreference, deviceLanguage);
  const t = (key: TextKey) => tr(uiLang, key);
  const latest = useRef<LocalDraft>({ draft: d, baseRevision: 0, dirty: true });
  latest.current = { draft: d, baseRevision: revisionRef.current, dirty: true, entryLanguage, learnerLanguage: learnerPreference.current, choices: {
    privacyVersion: privacy?.version, privacy: accepted, businessVersion: business?.version, business: bAccepted, analytics,
  } };
  const setD: typeof updateDraft = value => { if (!finishingRef.current) updateDraft(value); };
  const cache = (value: LocalDraft) => {
    cacheQueue.current = cacheQueue.current.catch(() => {}).then(() => writeLocal("onboard-" + user.id, value));
    return cacheQueue.current;
  };
  const back = () => { if (!finishingRef.current) { setD(v => ({ ...v, step: v.step === 2 ? 1 : 0 })); Keyboard.dismiss(); } };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (finishingRef.current) return true;
      if (details) { back(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [details, d.step]);
  useEffect(() => {
    let active = true;
    setSaveError(""); setReady(false);
    (async () => {
      const [remote, local, b] = await Promise.all([
        request("/onboarding"), readLocal<LocalDraft | null>("onboard-" + user.id, null), request<Terms>("/terms/business?language=ko"),
      ]);
      const hasLocal = !!local?.dirty;
      const draft = registrationDraft(initialPreference, deviceLanguage, hasLocal ? local!.draft : remote.draft);
      const restoredEntry = resolveLanguage(local?.entryLanguage || (draft.role === "learner" ? draft.languagePreference : initialPreference), deviceLanguage);
      const language = !draft.step ? restoredEntry : draft.role === "merchant" ? "ko" : resolveLearnerLanguage(draft.languagePreference, deviceLanguage);
      const p = await request<Terms>("/terms/privacy?language=" + language);
      if (!active) return;
      setEntryLanguage(restoredEntry);
      learnerPreference.current = resolveLearnerLanguage(local?.learnerLanguage || (draft.role === "learner" ? draft.languagePreference : restoredEntry), deviceLanguage);
      remoteDraft.current = registrationDraft(initialPreference, deviceLanguage, remote.draft);
      setDraftConflict(hasLocal && local!.baseRevision !== remote.revision);
      setD(draft); setRevision(remote.revision); revisionRef.current = remote.revision;
      setPrivacy(p); setBusiness(b);
      const choices = local?.choices;
      setAccepted(choices?.privacyVersion === p.version ? choices.privacy : user.privacyVersion === p.version);
      setBAccepted(choices?.businessVersion === b.version ? choices.business : user.businessVersion === b.version);
      setAnalytics(choices?.analytics ?? user.analyticsConsent);
      setPrivacyGranted(user.privacyVersion === p.version);
      setReady(true);
    })().catch(() => { if (active) setSaveError(errorText("network", uiLang)); });
    return () => { active = false; };
  }, [loadAttempt]);
  useEffect(() => {
    if (!ready || privacy?.language === uiLang) return;
    let active = true;
    request<Terms>("/terms/privacy?language=" + uiLang).then(p => {
      if (active) { if (privacy?.version !== p.version) { setAccepted(false); setPrivacyGranted(false); } setPrivacy(p); setSaveError(""); }
    }).catch(() => { if (active) setSaveError(errorText("network", uiLang)); });
    return () => { active = false; };
  }, [uiLang, ready, privacy?.language]);
  const save = (value: Draft) => {
    queue.current = queue.current.catch(() => {}).then(async () => {
      setSaving(true);
      try {
        const r = await request("/onboarding", "PUT", { revision: revisionRef.current, draft: value });
        revisionRef.current = r.revision; setRevision(r.revision); setSaveError("");
        await cache({ ...latest.current, baseRevision: r.revision, dirty: JSON.stringify(latest.current.draft) !== JSON.stringify(value) });
      } catch (e) {
        if (e instanceof ApiError && e.code === "revision_conflict") {
          const remote = await request("/onboarding");
          remoteDraft.current = registrationDraft(initialPreference, deviceLanguage, remote.draft);
          revisionRef.current = remote.revision; setRevision(remote.revision); setDraftConflict(true);
        }
        throw e;
      } finally { setSaving(false); }
    });
    return queue.current;
  };
  useEffect(() => {
    if (!ready || draftConflict || finishing) return;
    cache(latest.current).catch(() => setSaveError(errorText("network", uiLang)));
    if (!privacyGranted) return;
    const timer = setTimeout(() => save(d).catch(e => setSaveError(errorText(e instanceof ApiError ? e.code : "network", uiLang))), 700);
    return () => clearTimeout(timer);
  }, [d, entryLanguage, ready, accepted, bAccepted, analytics, privacyGranted, privacy?.version, draftConflict, finishing]);
  const agree = (kind: string, doc: Terms) => request<User>("/consents/" + kind, "POST", {
    version: doc.version, documentHash: doc.documentHash, accepted: true, analytics, language: doc.language,
  });
  const complete = () => {
    if (finishingRef.current || d.step !== 2 || !registrationDetailsValid(d) || !accepted || (d.role === "merchant" && !bAccepted) || !privacy || privacy.language !== uiLang) return;
    finishingRef.current = true; setFinishing(true); Keyboard.dismiss();
    run(async () => {
      try {
        await agree("privacy", privacy); setPrivacyGranted(true);
        if (d.role === "merchant" && business) await agree("business", business);
        await finishRegistration({ accountId: user.id, save: () => save(d),
          complete: () => request<User>("/onboarding/complete", "POST", { revision: revisionRef.current }),
          loadUser: () => request<User>("/me"), onComplete: setUser,
          cleanup: async () => { await cacheQueue.current; await eraseLocal("onboard-" + user.id); },
        });
      } finally { finishingRef.current = false; setFinishing(false); }
    });
  };
  const footer = <View style={{flexDirection:"row",justifyContent:"center",flexWrap:"wrap",gap:8}}>
    <Button title={t("logout")} kind="text" disabled={saving || finishing} onPress={() => run(async () => {
      await cacheQueue.current;
      if (privacyGranted) { if (draftConflict) throw new ApiError("revision_conflict", 409); await save(latest.current.draft); }
      await onLogout();
    })}/>
    {developerAction && <Button title={uiLang === "ko" ? "개발자 모드" : uiLang === "ja" ? "開発者メニュー" : "Developer tools"} kind="text" disabled={saving || finishing} onPress={developerAction}/>}
  </View>;
  if (!ready) return <Page title={entryLanguage === "ko" ? "시작하기" : entryLanguage === "ja" ? "はじめましょう" : "Get started"}>
    {saveError ? <><Txt>{saveError}</Txt><Button title={t("retry")} onPress={()=>setLoadAttempt(v=>v+1)}/></> : <ActivityIndicator/>}{footer}
  </Page>;
  return <RegistrationScreen draft={d} language={uiLang} entryLanguage={entryLanguage}
    setDraft={setD} onBack={back}
    onEntryLanguage={language=>{
      setEntryLanguage(language); learnerPreference.current=resolveLearnerLanguage(language); setLang(language);
    }}
    onRole={role=>{
      const next = chooseAccountRole({...d,languagePreference:learnerPreference.current},role,learnerPreference.current);
      setD(next); setLang(next.languagePreference);
    }}
    onLanguage={language=>{learnerPreference.current=language;setEntryLanguage(language);setD(v=>({...v,languagePreference:language}));setLang(language);}}
    onContinue={()=>{if(registrationDetailsValid(d)){Keyboard.dismiss();setD(v=>({...v,step:2}));}}}
    onComplete={complete} privacy={privacy} businessTerms={business}
    accepted={accepted} businessAccepted={bAccepted} analytics={analytics}
    onPrivacy={()=>setAccepted(v=>!v)} onBusiness={()=>setBAccepted(v=>!v)} onAnalytics={()=>setAnalytics(v=>!v)}
    disabled={finishing || draftConflict} busy={finishing} saving={saving} error={saveError} footer={footer}
    storeSearch={<StoreSearch onSelect={place=>setD(v=>({...v,name:place.name,city:place.city,address:place.address,wordId:place.wordId}))}/>}
    notice={draftConflict ? <Card><Txt size={14}>{errorText("revision_conflict",uiLang)}</Txt>
      <Button title={uiLang === "ko" ? "이 기기의 입력 사용" : uiLang === "ja" ? "この端末の入力を使う" : "Use this device’s draft"} kind="secondary" onPress={()=>setDraftConflict(false)}/>
      <Button title={uiLang === "ko" ? "서버의 입력 사용" : uiLang === "ja" ? "サーバーの入力を使う" : "Use the server’s draft"} kind="secondary" onPress={()=>{setD(remoteDraft.current);setDraftConflict(false);}}/>
    </Card> : undefined}/>
}
