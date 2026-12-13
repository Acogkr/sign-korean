import { Swipe } from "./src/SwipeScreen";
import { BusinessHome } from "./src/BusinessHome";
import { StudyHero, ReviewHeader, ReviewSign, AppTabs } from "./src/LearningSurfaces";
import { Calendar, Bars } from "./src/ActivityPanels";
import {endCheck} from "../../packages/domain/learning-growth";
import {prepareStudyForLogout} from "./src/logout-study";
import {RegionPicker,TopicPicker,WeekCard,ReadingCheckScreen,SessionPlaces} from "./src/GrowthPanels";
import {availableRegions,regionCatalog,regionLabel,cityOf,readingCheck,checkPlan} from "../../packages/domain/learning-growth";
import { Brand } from "./src/Brand";
import { WelcomeLayout } from "./src/WelcomeLayout";
import {publicationMissing,sessionSummary,practicePlan} from "../../packages/domain/product";
import {MenuEditor,MenuList,Reviews,Analytics,copy} from "./src/ProductPanels";
import { resolveLanguage, resolveLearnerLanguage } from "../../packages/domain/onboarding";
import { Registration } from "./src/Registration";
import { ConsentOption } from "./src/ConsentOption";
import { StoreSearch } from "./src/StoreSearch";
import { DeveloperPanel } from "./src/DeveloperPanel";
import { googleSession, type SessionPair } from "./src/google-auth";
import { loadPublicShops } from "./src/catalog";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Image,
  ImageBackground,
  Linking,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
} from "react-native";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import * as Speech from "expo-speech";
import * as Localization from "expo-localization";
import * as Crypto from "expo-crypto";
import * as Apple from "expo-apple-authentication";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as IntentLauncher from "expo-intent-launcher";
import Constants from "expo-constants";
import { GoogleLoginButton } from "./src/GoogleLoginButton";

import {
  Dashboard,
  Language,
  Shop,
  Study,
  Terms,
  User,
  answer,
  dayKey,
  emptyStudy,
  errorText,
  plan,
  canResume,
  canResumeReview,
  calendarWeeks,
  learningCatalog,
  LearningSign,
  studyTopics,
  statusText,
} from "../../packages/domain";
import {
  API,
  ApiError,
  acceptSession,
  clearSession,
  mediaHeaders,
  request,
  restoreSession,
  onSessionExpired,
} from "./src/api";
import { eraseLocal, readLocal, writeLocal } from "./src/storage";
import { TextKey, tr } from "./src/i18n";
import {
  Button,
  Card,
  Colors,
  Field,
  Icon,
  IconButton,
  Page,
  Row,
  RowGroup,
  MetricCard,
  Dialog,
  Txt,
  dark,
  light,
  useColors,
} from "./src/ui";
import { realPhotos, photoLocation, type PhotoRegion } from "./assets/photos";
import { activityColors } from "./src/activity-colors";
import { swipeIntent } from "./src/swipe-intent";
import { createAccountStudySync } from "./src/account-study-sync";
import { normalizeStudy, recordAnswer, recordCheck, recordPreference } from "../../packages/domain/study-state";
const photos: Record<string, any> = {
  A: require("./assets/signs/A.jpg"),
  B: require("./assets/signs/B.jpg"),
  C: require("./assets/signs/C.jpg"),
  D: require("./assets/signs/D.jpg"),
  E: require("./assets/signs/E.jpg"),
};
type Preferences = {
  theme: "system" | "light" | "dark";
  language: string;
  voice: string;
  rate: number;
  studyTopic: string;
  studyRegion: string;
  weeklyGoal: number;
};
const defaults: Preferences = {
  theme: "system",
  language: "system",
  voice: "",
  rate: 1,
  studyTopic: "All",
  studyRegion: "All",
  weeklyGoal: 3,
};
function Main() {
  const scheme = useColorScheme();
  const {width:viewportWidth}=useWindowDimensions();
  const [prefs, setPrefs] = useState(defaults);
  const [user, setUser] = useState<User | null>(null);
  const [canDevelop, setCanDevelop] = useState(false);
  const [developerOpen, setDeveloperOpen] = useState(false);
  const developerClose = useRef<() => void>(() => {});
  useEffect(() => {
    let active = true; setCanDevelop(false);
    if (user && Constants.expoConfig?.extra?.developerToolsEnabled) {
      request("/developer/config").then(value => { if (active) setCanDevelop(value.enabled === true); }).catch(() => {});
    }
    return () => { active = false; };
  }, [user?.id]);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState("home");
  const [study, setStudy] = useState<Study>(emptyStudy());
  const [studyRevision, setStudyRevision] = useState(0);
  const [studyLoaded, setStudyLoaded] = useState(false);
  const [studyOwner, setStudyOwner] = useState<string | null>(null);
  const [studyLoadAttempt, setStudyLoadAttempt] = useState(0);
  const currentAccount = useRef<string | null>(null);
  currentAccount.current = user?.id ?? null;
  const [installation, setInstallation] = useState("");
  const [screen, setScreen] = useState("");
  const [pendingSession, setPendingSession] = useState<Study["session"]>();
  useEffect(() => { setPendingSession(undefined); }, [user?.id]);
  const [voiceOrigin, setVoiceOrigin] = useState("");
  const [, refreshClock] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const loggingOut = useRef(false);
  const [toast, setToast] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [doc, setDoc] = useState<Terms | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const seenImpressions = useRef(new Set<string>());
  const [detailReturn,setDetailReturn]=useState("");
  const [menuOpen,setMenuOpen]=useState(false);
  const [signDetail, setSignDetail] = useState<LearningSign | null>(null);
  const [shopOrigin, setShopOrigin] = useState<"discover" | "saved" | "study_organic">("discover");
  const [originSignId, setOriginSignId] = useState<string | undefined>();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [businessLoadFailed, setBusinessLoadFailed] = useState(false);
  useEffect(() => { setBusinessLoadFailed(false); }, [user?.id]);
  const [editing, setEditing] = useState<Shop | null | undefined>();
  const editorClose = useRef<(() => void) | null>(null);
  const catalog = learningCatalog(shops, study.hidden);
  const region=availableRegions(catalog).includes(prefs.studyRegion)?prefs.studyRegion:"All";
  const regional=regionCatalog(catalog,region);
  const topics = studyTopics.filter(id => id === "All" || regional.some(w => w.topic === id));
  const topic = topics.includes(prefs.studyTopic) ? prefs.studyTopic : "All";
  const resumable = canResume(study, topic, catalog, region);
  const studyPlan = (category = topic, review = false) => plan(study, category, review, Math.random, catalog, region);
  const results = sessionSummary(study.session?.results || []);
  const practiceIds = practicePlan(study, topic, regional);
  const checkIds=checkPlan(study,catalog);
  const reviewQueue=plan(study,"All",true,Math.random,catalog,"All",2000);
  const reviewIds = canResumeReview(study, catalog) ? study.session!.ids.slice(study.session!.index) : reviewQueue;
  const ready = resumable ? study.session!.ids.length - study.session!.index : studyPlan().length;
  const nextReviewAt = Math.min(...catalog.filter(w => topic === "All" || w.topic === topic).map(w => study.progress[w.id]?.due).filter(due => due > Date.now()));
  const featured = (resumable ? catalog.find(w => w.id === study.session!.ids[study.session!.index]) : undefined)
    || regional.find(w => topic === "All" || w.topic === topic) || catalog[0];
  const signPhoto = (w: LearningSign) => w.shopId
    ? { uri: API + "/media/" + shops.find(s => s.id === w.shopId)?.photo_id }
    : realPhotos[w.photo as keyof typeof realPhotos].asset;
  const [given, setGiven] = useState(false);
  const [month, setMonth] = useState(new Date());
  const business = user?.role === "merchant";
  const pref = user?.languagePreference || prefs.language;
  const lang: Language = business ? "ko" : user?.onboardingComplete ? resolveLearnerLanguage(pref, Localization.getLocales()[0]?.languageCode) : resolveLanguage(prefs.language, Localization.getLocales()[0]?.languageCode);
  const t = (key: TextKey) => business && ({home:"대시보드",history:"성과 분석",discover:"가게 관리",greeting:"우리 가게의 새로운 연결"} as Partial<Record<TextKey,string>>)[key] || tr(lang,key);
  useEffect(() => onSessionExpired(() => {
    setUser(null);
    setStudyOwner(null);
    setStudy(emptyStudy());
    setStudyLoaded(false);
    setDashboard(null);
    setShops([]);
    setScreen("");
    setTab("home");
    setError(errorText("unauthorized", lang));
  }), [lang]);
  useEffect(() => {
    if (business || screen !== "shop" || !shop) return;
    const published = shops.find(value => value.id === shop.id);
    if (published) setShop(published);
    else {
      setShop(null);
      setScreen(detailReturn);
      setToast(t("signUnavailable"));
    }
  }, [shops, business, screen, shop?.id, shopOrigin]);
  const colors = (
    prefs.theme === "system" ? scheme === "dark" : prefs.theme === "dark"
  )
    ? dark
    : light;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "sign-detail" || (screen === "shop" && shopOrigin === "study_organic")) {
        setScreen(detailReturn); return true;
      }
      if (screen === "tts") { setScreen(voiceOrigin); return true; }
      if (screen && screen !== "edit") { setScreen(""); return true; }
      return false;
    });
    return () => sub.remove();
  }, [screen, shopOrigin, voiceOrigin, detailReturn]);
  const handleConsentError = async (e: unknown, accountId = user?.id) => {
    if (!accountId || currentAccount.current !== accountId || !(e instanceof ApiError) || !["consent_required", "business_consent_required"].includes(e.code)) return;
    const current = await request<User>("/me").catch(() => null);
    if (current && current.id === accountId && currentAccount.current === accountId) { setUser(current); setScreen(""); }
  };
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setError("");
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      await handleConsentError(e);
      setError(errorText(e instanceof ApiError ? e.code : "network", lang));
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  const changePrefs = (next: Partial<Preferences>) => {
    setPrefs((p) => {
      const v = { ...p, ...next };
      writeLocal("preferences", v).catch(() =>
        setError(errorText("network", lang)),
      );
      return v;
    });
  };
  useEffect(() => {
    (async () => {
      const p = await readLocal("preferences", defaults);
      setPrefs(p);
      let iid = await readLocal("installation", "");
      if (!iid) {
        iid = Crypto.randomUUID();
        await writeLocal("installation", iid);
      }
      setInstallation(iid);
      setUser(await restoreSession());
      setLoaded(true);
    })().catch(() => { setError(errorText("storage_corrupt", lang)); setLoaded(true); });
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") Speech.stop();
      else refreshClock(v => v + 1);
    });
    const clock = setInterval(() => refreshClock(v => v + 1), 60000);
    return () => { sub.remove(); clearInterval(clock); };
  }, []);
  // The welcome screen does not depend on the device's speech engine being ready.
  useEffect(() => {
    let active = true;
    if (!user) { setVoices([]); return; }
    Speech.getAvailableVoicesAsync()
      .then(voices => { if (active) setVoices(voices.filter(voice => /^ko[-_]/i.test(voice.language))); })
      .catch(() => {});
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    let active = true;
    setStudyLoaded(false);
    setStudyOwner(null);
    setStudy(emptyStudy());
    setStudyRevision(0);
    if (user?.onboardingComplete && !business) {
      (async () => {
        const cache = await readLocal<{ state: Study; revision: number }>(
          "study-" + user.id,
          { state: emptyStudy(), revision: 0 },
        );
        if (!active) return;
        setStudy(normalizeStudy(cache.state));
        setStudyRevision(cache.revision);
        setStudyOwner(user.id);
        setStudyLoaded(true);
      })().catch(() => { if (active) setError(errorText("storage_corrupt", lang)); });
    }
    return () => {
      active = false;
    };
  }, [user?.id, user?.onboardingComplete, studyLoadAttempt]);
  useEffect(() => {
    if (user?.onboardingComplete) eraseLocal("onboard-" + user.id).catch(() => {});
  }, [user?.id, user?.onboardingComplete]);
  useEffect(() => {
    if (!user?.onboardingComplete || business) return;
    let active = true;
    const refresh = () => loadPublicShops(study).then(value => { if (active) setShops(value); }).catch(() => {});
    const sub = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    if (tab === "discover" || studyLoaded) refresh();
    const timer = setInterval(() => { if (AppState.currentState === "active") refresh(); }, 30000);
    return () => { active = false; sub.remove(); clearInterval(timer); };
  }, [user?.id, user?.onboardingComplete, business, tab, studyLoaded]);
  useEffect(() => {
    if (!business || !user?.onboardingComplete) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") loadBusiness().catch(e => handleConsentError(e));
    }, 30000);
    return () => clearInterval(timer);
  }, [user?.id, user?.onboardingComplete, user?.privacyVersion, user?.businessVersion]);
  useEffect(() => {
    if (user?.onboardingComplete && business) run(loadBusiness);
    else if (user?.onboardingComplete)
      loadPublicShops(study)
        .then(setShops)
        .catch(() => {});
  }, [user?.id, user?.onboardingComplete, user?.privacyVersion, user?.businessVersion]);
  useEffect(
    () => () => {
      Speech.stop();
    },
    [screen, tab],
  );
  useEffect(() => {
    if (user && studyLoaded && studyOwner === user.id)
      writeLocal("study-" + user.id, {
        state: study,
        revision: studyRevision,
      }).catch(() => setError(errorText("network", lang)));
  }, [study, studyRevision, studyLoaded, studyOwner, user?.id]);
  useEffect(() => {
    if (user) writeLocal("last-user", user).catch(() => {});
  }, [user]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  const loadBusiness = async () => {
    const accountId = user?.id;
    setBusinessLoadFailed(false);
    try {
      const d = await request<Dashboard>("/business/dashboard");
      if (currentAccount.current !== accountId) return;
      setDashboard(d);
      setShops(d.shops);
    } catch (error) {
      if (currentAccount.current === accountId) setBusinessLoadFailed(true);
      throw error;
    }
  };
  const speak = (word: string, slow = false, voiceOverride?: string) => {
    if (!voices.length) {
      setError(t("noVoice"));
      return;
    }
    Speech.stop();
    Speech.speak(word, {
      language: "ko-KR",
      voice:
        voices.find((v) => v.identifier === (voiceOverride || prefs.voice))?.identifier ||
        voices[0]?.identifier,
      rate: slow ? 0.7 : prefs.rate,
      onError: () => setError(t("noVoice")),
    });
  };
  const syncState = useRef({ study, revision: studyRevision });
  syncState.current = { study, revision: studyRevision };
  const syncRevision = useRef(0);
  useEffect(() => {
    syncRevision.current = studyRevision;
  }, [studyRevision]);
  const syncWorker = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (!user) { syncWorker.current = null; return; }
    const currentUser = user;
    let active = true;
    syncWorker.current = createAccountStudySync({
      active: () => active && currentAccount.current === currentUser.id,
      read: () => ({ state: syncState.current.study, revision: syncRevision.current }),
      upload: (operations, legacy) => request("/learning/sync", "POST", { installationId: installation, operations, legacy }),
      apply: snapshot => {
        syncState.current = { study: snapshot.state, revision: snapshot.revision };
        syncRevision.current = snapshot.revision;
        setStudy(snapshot.state);
        setStudyRevision(snapshot.revision);
      },
      cache: snapshot => writeLocal("study-" + currentUser.id, snapshot),
    });
    return () => { active = false; };
  }, [user?.id, installation]);
  const sync = async (silent = false) => {
    if (!user || !studyLoaded || studyOwner !== user.id) return;
    await syncWorker.current?.();
    if (!silent) setToast(t("synced"));
  };
  useEffect(() => {
    if (!user?.onboardingComplete || business || !studyLoaded || studyOwner !== user.id || user.requiredConsents?.length) return;
    const timer = setTimeout(
      () =>
        sync(true).catch(async (e) => {
          if (currentAccount.current !== user.id) return;
          await handleConsentError(e, user.id);
          if (e instanceof ApiError && e.code === "revision_conflict")
            setError(errorText(e.code, lang));
        }),
      1800,
    );
    return () => clearTimeout(timer);
  }, [study, studyLoaded, studyOwner, user?.id, user?.privacyVersion, user?.businessVersion]);
  const logout = async (all = false) => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    try {
    let keepStudy=false;
    if (user?.onboardingComplete && !business && studyLoaded) keepStudy=await prepareStudyForLogout({
      requiresConsent:!!user.requiredConsents?.length,
      sync:()=>sync(true),
      preserve:()=>writeLocal("study-"+user.id,{state:syncState.current.study,revision:syncRevision.current}),
      isConsentError:e=>e instanceof ApiError&&["consent_required","business_consent_required","terms_changed"].includes(e.code),
    });
    await request("/auth/logout", "POST", { all });
    if (user) {
      if(!keepStudy)await eraseLocal("study-" + user.id);
      await eraseLocal("onboard-" + user.id);
    }
    await clearSession();
    setUser(null);
    setStudy(emptyStudy());
    setDashboard(null);
    setShops([]);
    setScreen("");
    setTab("home");
    } finally { loggingOut.current = false; }
  };
  const start = (review = false) => {
    if(study.session?.check&&study.session.index<study.session.ids.length){setScreen("check");return;}
    if (!studyLoaded || studyOwner !== user?.id) return;
    if (review && canResumeReview(study, catalog)) { setScreen("swipe"); return; }
    const ids = studyPlan(topic, review);
    if (!ids.length) {
      setToast(review ? t("emptyReview") : t("noNew"));
      return;
    }
    const nextSession = { id: Crypto.randomUUID(), ids, index: 0, review, region:review?"All":region, topic: review ? "All" : topic };
    if (study.session && study.session.index < study.session.ids.length) {
      setPendingSession(nextSession);
      return;
    }
    setStudy({ ...study, session: nextSession });
    setScreen("swipe");
  };
  const startPractice = () => {
    if (!studyLoaded || studyOwner !== user?.id || !practiceIds.length) return;
    setStudy({...study,session:{id:Crypto.randomUUID(),ids:practiceIds,index:0,review:false,practice:true,topic,region,results:[]}});
    setScreen("swipe");
  };
  const reveal = () => {
    if (study.session)
      setStudy({ ...study, session: { ...study.session, hinted: true } });
  };
  const onAnswer = (known: boolean) => {
    if (loggingOut.current) return;
    const s = study.session;
    if (!s || s.index >= s.ids.length) return;
    const next = s.practice ? {...study,session:{...s,index:s.index+1,hinted:false,listened:false,results:[...(s.results||[]),{id:s.ids[s.index],known,wasKnown:(study.progress[s.ids[s.index]]?.level||0)>0}]}} : recordAnswer(study, s.ids[s.index], known, Crypto.randomUUID());
    setStudy(next);
    if (next.session!.index >= s.ids.length) setScreen("complete");
  };
  const startCheck=()=>{
    const current=study.session;
    if(current?.check && current.index<current.ids.length){setScreen("check");return;}
    if(!checkIds.length)return;
    const word=catalog.find(w=>w.id===checkIds[0])!;
    setStudy({...study,session:{id:Crypto.randomUUID(),ids:checkIds,index:0,review:false,check:true,question:readingCheck(word),results:[]}});
    setScreen("check");
  };
  const checkAnswerKey=useRef("");
  const chooseCheck=(choice:number)=>{
    const session=study.session;
    if(!session?.check || !session.question || session.feedback || loggingOut.current)return;
    const key=session.id+":"+session.index;if(checkAnswerKey.current===key)return;checkAnswerKey.current=key;
    const correct=choice===session.question.correct;
    const next=recordCheck(study,session.ids[session.index],correct,Crypto.randomUUID(),session.question.key);
    setStudy({...next,session:{...session,feedback:{choice,correct}}});
  };
  const nextCheck=()=>{
    const session=study.session;if(!session?.feedback)return;
    const index=session.index+1;
    const word=catalog.find(w=>w.id===session.ids[index]);
    setStudy(current=>current.session?.feedback&&current.session.index===session.index?{...current,session:{...session,index,feedback:undefined,hinted:false,listened:false,question:word?readingCheck(word):undefined,results:[...(session.results||[]),{id:session.ids[session.index],known:session.feedback!.correct,hinted:!!(session.listened||session.hinted),wasKnown:false}]}}:current);
    if(index>=session.ids.length)setScreen("complete");
  };
  const showTerms = (kind: string) =>
    run(async () =>
      setDoc(await request("/terms/" + kind + "?language=" + lang)),
    );
  const event = (s: Shop, kind: string, source = shopOrigin, signId = originSignId, visibleMs = 0) => {
    if (!user?.analyticsConsent) return;
    request("/events", "POST", {
      id: Crypto.randomUUID(),
      shopId: s.id,
      kind,
      source,
      sessionId:study.session?.id||"",
      surface:screen==="swipe" ? study.session?.practice?"practice":study.session?.review?"review":"new" : screen==="complete"||(screen==="shop"&&detailReturn==="complete")?"result":screen==="check"?"check":source==="saved"?"saved":screen==="shop"?"detail":"explore",
      visibleMs,
      ...(source === "study_organic" ? { signId } : {}),
    }).catch(() => {});
  };
  const openShop = (s: Shop) => {
    setDetailReturn("");setMenuOpen(false);
    const source = given ? "saved" : "discover";
    setShopOrigin(source);
    setOriginSignId(undefined);
    setShop(s);
    setScreen("shop");
    event(s, "detail", source);
  };
  const openSignDetail = (w: LearningSign) => {
    if(screen==="swipe")reveal();
    setDetailReturn(screen);setMenuOpen(false);
    const registered = w.shopId && shops.find(s => s.id === w.shopId && s.business_registered);
    if (registered) {
      setShopOrigin("study_organic");
      setOriginSignId(w.id);
      setShop(registered);
      setScreen("shop");
      event(registered, "detail", "study_organic", w.id);
    } else {
      setSignDetail(w);
      setScreen("sign-detail");
    }
  };
  const saveShop = (s: Shop) => {
    if (!studyLoaded || studyOwner !== user?.id) return;
    const saved = study.saved.includes(s.id)
      ? study.saved.filter((x) => x !== s.id)
      : [...study.saved, s.id];
    setStudy(recordPreference(study, s.id, "saved", saved.includes(s.id), Crypto.randomUUID()));
    if (saved.includes(s.id)) event(s, "save");
  };
  const deleteAccount = () => setDeleteOpen(true);
  const confirmDeleteAccount = () => {
    setDeleteOpen(false);
    run(async () => {
      await request("/me", "DELETE", { confirmation: "DELETE" });
      if (user) await eraseLocal("study-" + user.id);
      await clearSession();
      setUser(null);
      setScreen("");
      setTab("home");
    });
  };
  const onSignedIn = async (u: User) => {
    if (u.onboardingComplete && u.role === "learner" && ["ko", "en", "ja", "system"].includes(u.languagePreference))
      changePrefs({ language: u.languagePreference as Preferences["language"] });
    setUser(u);
    setScreen("");
    setTab("home");
  };
  const applyDeveloperReset = async (pair: SessionPair, destination: "onboarding" | "login") => {
    const oldId = user?.id;
    loggingOut.current = true; currentAccount.current = null;
    setDeveloperOpen(false); setUser(null); setStudyOwner(null); setStudyLoaded(false);
    setStudy(emptyStudy()); setStudyRevision(0); setDashboard(null); setShops([]);
    setScreen(""); setTab("home"); setError(""); setToast("");
    setGiven(false); setShop(null); setSignDetail(null); setEditing(undefined); setDoc(null); setMenuOpen(false); setMonth(new Date());
    try {
      if (oldId) await Promise.all([eraseLocal("study-" + oldId), eraseLocal("onboard-" + oldId)]).catch(() => {});
      // Match startup defaults for repeatable language-selection tests; keep theme/TTS preferences.
      changePrefs({ language: "system", studyTopic: "All", studyRegion: "All", weeklyGoal: 3 });
      if (destination === "login") {
        await request("/auth/logout", "POST", { all: false }, false, { Authorization: "Bearer " + pair.accessToken }).catch(() => {});
        await clearSession();
      } else {
        const updated = await acceptSession(pair);
        setUser(updated);
      }
    } catch (e) { await clearSession().catch(() => {}); setUser(null); throw e; }
    finally { loggingOut.current = false; }
  };
  const finishSession = (destination: "home" | "history") => {
    setStudy(current => ({ ...current, session: undefined }));
    setScreen("");
    setTab(destination);
  };
  const sessionNavigation = (
    <View style={{ gap: 8 }}>
      {!study.session?.check && reviewIds.length > 0 && <Button title={t("reviewStart")} onPress={() => start(true)} />}
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Button title={t("history")} kind={!study.session?.check && reviewIds.length ? "secondary" : "primary"} style={{ flex: 1 }} onPress={() => finishSession("history")} />
        <Button title={t("home")} kind="text" style={{ flex: 1 }} onPress={() => finishSession("home")} />
      </View>
    </View>
  );
  let body: React.ReactNode;
  if (!loaded)
    body = (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
        }}
      >
        <Brand/>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  else if (!user)
    body = (
      <Login
        lang={lang}
        prefs={prefs}
        changePrefs={changePrefs}
        onSignedIn={onSignedIn}
        run={run}
      />
    );
  else if (
    !user.onboardingComplete ||
    (user.requiredConsents?.length ?? 0) > 0
  )
    body = (
      <Onboard
        user={user}
        lang={lang}
        initialPreference={prefs.language}
        developerAction={canDevelop ? () => setDeveloperOpen(true) : undefined}
        setUser={setUser}
        setLang={(l: string) => changePrefs({ language: l })}
        onLogout={()=>run(()=>logout())}
        run={run}
      />
    );
  else if (!business && (!studyLoaded || studyOwner !== user.id))
    body = (<View style={{flex:1, alignItems:"center", justifyContent:"center", gap:20, padding:28}}><ActivityIndicator color={colors.accent}/><Button title={t("retry")} onPress={()=>{setError("");setStudyLoadAttempt(v=>v+1);}} /></View>);
  else if(screen==="check" && study.session?.check && study.session.question) {
    const session=study.session;const sign=catalog.find(w=>w.id===session.ids[session.index]);
    body=sign?<ReadingCheckScreen key={sign.id} sign={sign} image={session.question?.photo&&realPhotos[session.question.photo]?realPhotos[session.question.photo].asset:signPhoto(sign)} question={session.question!} feedback={session.feedback} hinted={!!session.listened} index={session.index} count={session.ids.length} lang={lang} onChoose={chooseCheck} onNext={nextCheck} onEnd={()=>{setStudy(endCheck(study));setScreen("complete");}} onClose={()=>setScreen("")} onHint={()=>{setStudy(v=>({...v,session:v.session?{...v.session,listened:true}:undefined}));speak(sign.ko);}}/>:<Page><Txt>{t("signUnavailable")}</Txt><Button title={t("back")} onPress={()=>{setStudy(endCheck(study));setScreen("");}}/></Page>;
  }
  else if (screen === "swipe" && study.session) {
    const s = study.session;
    const word = catalog.find((w) => w.id === s.ids[s.index]);
    body = word ? (
      <Swipe
        word={word}
        imageSource={signPhoto(word)}
        onDetails={() => openSignDetail(word)}
        onImpression={() => {
          const registered = shops.find(shop => shop.id === word.shopId);
          const key = user.id + ":" + (s.id || s.ids.join(",")) + ":" + s.index;
          if (registered && !seenImpressions.current.has(key)) {
            seenImpressions.current.add(key);
            event(registered, "impression", "study_organic", word.id, 2000);
          }
        }}
        index={s.index}
        count={s.ids.length}
        review={s.review}
        practice={!!s.practice}
        lang={lang}
        revealed={!!s.hinted}
        onReveal={reveal}
        onAnswer={onAnswer}
        onClose={() => setScreen("")}
        onSettings={() => { setVoiceOrigin("swipe"); setScreen("tts"); }}
        speak={(text:string)=>{setStudy(v=>({...v,session:v.session?{...v.session,listened:true}:undefined}));speak(text);}}
      />
    ) : (
      <Page>
        <Txt>{t("signUnavailable")}</Txt>
        <Button title={t("back")} onPress={() => setScreen("")} />
      </Page>
    );
  } else if (screen === "sign-detail" && signDetail)
    body = <Page title={signDetail.shopName} subtitle={lang === "ja" ? signDetail.offerings_ja : lang === "ko" ? signDetail.offerings_ko : signDetail.offerings_en}
      headerAction={<IconButton name="back" label={t("back")} onPress={() => setScreen(detailReturn)} />}>
      <Image source={signPhoto(signDetail)} resizeMode="contain" style={{ width: "100%", height: 280, borderRadius: 12, backgroundColor: colors.soft }} />
      <Card><Txt size={13} muted>{t("signText")}</Txt><Txt bold size={20}>{signDetail.ko}</Txt>
        <Txt muted>{lang === "ja" ? signDetail.ja : signDetail.en}</Txt>
        <Button title={t("listen")} icon="speaker" kind="secondary" onPress={() => speak(signDetail.ko)} />
      </Card>
      <Txt size={13} muted>{t("photoArchive")}</Txt>
      <Button title={t("back")} onPress={() => setScreen(detailReturn)} />
    </Page>;
  else if(screen==="complete" && study.session?.check)
    body=<Page title={copy(lang,"Check complete","確認が終わりました","뜻 확인 완료")}>
      <Card><Txt bold size={22}>{copy(lang,`${results.known.filter(r=>!r.hinted).length} correct without hints`,`${results.known.filter(r=>!r.hinted).length}問をヒントなしで正解`,`${results.known.filter(r=>!r.hinted).length}문제 힌트 없이 정답`)}</Txt><Txt muted>{copy(lang,`${study.session.results?.length||0} checked · ${results.assisted.length} with a hint`,`${study.session.results?.length||0}問確認・ヒント使用${results.assisted.length}問`,`${study.session.results?.length||0}문제 확인 · 힌트 사용 ${results.assisted.length}문제`)}</Txt></Card>
      {sessionNavigation}
      <SessionPlaces signs={catalog.filter(w=>study.session?.results?.some(r=>r.id===w.id))} shops={shops} lang={lang} onOpen={openSignDetail}/>
    </Page>;
  else if (screen === "complete")
    body = (
      <Page>
        <Txt accessibilityRole="header" size={22} bold>
          {study.session?.practice ? copy(lang,"Practice complete","練習が終わりました","연습 완료") : t("done")}
        </Txt>
        <Card style={{flexDirection:"row",padding:2,gap:0}}>
          <MetricCard label={copy(lang,"Know it","読めた","읽을 수 있음")} value={results.known.length} />
          <View style={{flex:1,borderLeftWidth:1,borderLeftColor:colors.border}}><MetricCard label={copy(lang,"Still learning","もう少し練習","더 연습할 간판")} value={results.difficult.length} /></View>
        </Card>
        {sessionNavigation}
        {study.session?.practice ? <Txt muted size={13}>{copy(lang,"Free practice doesn’t change your activity totals or review schedule.","自主練習は学習記録の回数や復習スケジュールに反映されません。","자유 연습은 학습 기록과 복습 일정에 반영하지 않습니다.")}</Txt> : results.improved.length>0&&<Txt size={15}>{copy(lang,`${results.improved.length} ${results.improved.length === 1 ? "sign" : "signs"} moved to “Know it”.`,`${results.improved.length}件が「読めた」に変わりました。`,`${results.improved.length}개를 새롭게 ‘안다’로 표시했어요.`)}</Txt>}
        {[{label:copy(lang,"Know it","読めた看板","읽을 수 있는 간판"),items:results.known},{label:copy(lang,"Keep practising","もう少し練習する看板","더 연습할 간판"),items:results.difficult}].filter(group=>group.items.length).map(group=><Card key={group.label}><Txt bold size={15}>{group.label}</Txt>{group.items.map(result=>{const sign=catalog.find(w=>w.id===result.id);if(!sign)return null;const sameText=sign.shopId&&catalog.some(w=>w.id!==sign.id&&w.ko===sign.ko);return <Row key={result.id} title={sign.ko} subtitle={(lang==="ja"?sign.ja:sign.en)+(sameText?"\n"+sign.shopName:"")} icon="speaker" chevron={false} label={t("listen")+" · "+sign.ko+(sameText?" · "+sign.shopName:"")} onPress={()=>speak(sign.ko)}/>})}</Card>)}
        {results.assisted.length>0&&<Txt muted size={13}>{copy(lang,`${results.assisted.length} practised with help`,`${results.assisted.length}枚はヒントを使って練習しました`,`${results.assisted.length}개는 도움받아 학습했어요`)}</Txt>}
        <SessionPlaces signs={catalog.filter(w=>study.session?.results?.some(r=>r.id===w.id))} shops={shops} lang={lang} onOpen={openSignDetail}/>
        {practiceIds.length>0&&<Button title={copy(lang,"Practise again","もう一度練習する","다시 연습하기")} kind="secondary" onPress={startPractice}/>}
        <Txt muted size={12}>{copy(lang,"Based on your choices this session.","今回の回答に基づく振り返りです。","이번 회차에서 선택한 결과입니다.")}</Txt>
      </Page>
    );
  else if (screen === "tts")
    body = (
      <Page
        title={t("voice")}
        headerAction={
          <IconButton
            name="close"
            label={t("close")}
            onPress={() => setScreen(voiceOrigin)}
          />
        }
      >
        <VoiceSettings
          lang={lang}
          voices={voices}
          prefs={prefs}
          changePrefs={changePrefs}
          speak={speak}
        />
      </Page>
    );
  else if (screen === "account")
    body = (
      <Page
        title={t("account")}
        headerAction={
          <IconButton
            name="close"
            label={t("close")}
            onPress={() => setScreen("")}
          />
        }
      >
        <Account user={user} lang={lang} setUser={setUser} run={run} />
        <RowGroup>
          <Row title={t("privacy")} onPress={() => showTerms("privacy")} />
          {business && (
            <Row
              title={t("businessTerms")}
              onPress={() => showTerms("business")}
            />
          )}
          <Row title={t("logoutAll")} onPress={() => run(() => logout(true))} />
          <Button
            title={t("deleteAccount")}
            kind="danger"
            onPress={deleteAccount}
          />
        </RowGroup>
      </Page>
    );
  else if (screen === "shop" && shop)
    body = (
      <Page
        title={shop.name}
        subtitle={(lang === "ja" ? shop.offerings_ja : lang === "ko" ? shop.offerings_ko : shop.offerings_en) || regionLabel(cityOf({city:shop.city,id:shop.id}),lang)}
        headerAction={
          <IconButton
            name="close"
            label={t("close")}
            onPress={() => setScreen(detailReturn)}
          />
        }
      >
        {shop.demo && <Txt size={13} muted>{copy(lang,"Demo business · Sample menu and prices","事業者デモ · メニューと価格はサンプルです","사업자 시연 · 메뉴와 가격은 예시입니다")}</Txt>}
        <Image
          source={
            shop.photo_id
              ? { uri: API + "/media/" + shop.photo_id }
              : photos[shop.word_id]
          }
          resizeMode="contain"
          style={{ width: "100%", height: 224, borderRadius: 12, backgroundColor: colors.soft }}
        />
        <Card>
          <Txt size={13} muted>{t("businessIntro")}</Txt>
          <ShopDescription text={lang === "ja" ? shop.description_ja : lang === "ko" ? shop.description_ko : shop.description_en} lang={lang}/>
          <Txt muted>{shop.address}</Txt>
          {!!shop.hours && <Txt size={14}>{shop.hours}</Txt>}
          <Button
            title={t("listen")}
            icon="speaker"
            kind="secondary"
            onPress={() =>
              speak(shop.sign_text || shop.name)
            }
          />
          <Button
            title={
              study.saved.includes(shop.id) ? t("removeSaved") : t("savePlace")
            }
            icon="heart"
            onPress={() => saveShop(shop)}
          />
        </Card>
        {!!shop.menu_items?.length && <Button title={copy(lang,menuOpen?"Hide menu":"View menu",menuOpen?"メニューを閉じる":"メニューを見る",menuOpen?"메뉴 접기":"메뉴 보기")} kind="secondary" onPress={()=>{if(!menuOpen)event(shop,"menu");setMenuOpen(!menuOpen)}}/>}
        {menuOpen&&<MenuList shop={shop} lang={lang}/>}
        <Button title={copy(lang,"Share this place","このお店を共有","가게 공유")} kind="text" onPress={()=>run(()=>Share.share({message:(process.env.EXPO_PUBLIC_BUSINESS_WEB_URL||"http://localhost:8811")+"/?guide="+shop.id+"&lang="+lang}))}/>
        <Reviews key={user.id+shop.id} shopId={shop.id} lang={lang}/>
        <RowGroup>
          <Row title={t("map")} icon="discover" onPress={() => run(async () => {
            await Linking.openURL("https://maps.google.com/?q="+encodeURIComponent(shop.address));event(shop,"map");
          })} />
          {shop.website && <Row title={t("website")} icon="globe" onPress={() => run(async () => {await Linking.openURL(shop.website);event(shop,"website");})} />}
        </RowGroup>
        <RowGroup>
          <Row title={t("report")} onPress={() => run(async () => {await request("/reports","POST",{shopId:shop.id,reason:"other",note:""});setToast(t("reportSent"));})} />
          <Row title={t("hide")} onPress={() => {setStudy(recordPreference(study,shop.id,"hidden",true,Crypto.randomUUID()));setScreen("");}} />
        </RowGroup>
      </Page>
    );
  else if (screen === "hidden")
    body = <Page title={t("hiddenPlaces")} headerAction={<IconButton name="back" label={t("back")} onPress={() => setScreen("")} />}>
      {study.hidden.length ? study.hidden.map(id => <Card key={id}>
        <Txt bold>{shops.find(shop => shop.id === id)?.name || t("hiddenPlace")}</Txt>
        <Button title={t("restorePlace")} kind="secondary" onPress={() => setStudy(recordPreference(study,id,"hidden",false,Crypto.randomUUID()))} />
      </Card>) : <Txt muted>{t("noHiddenPlaces")}</Txt>}
    </Page>;
  else if (screen === "language" || screen === "appearance")
    body = <Page title={t(screen === "language" ? "language" : "theme")} headerAction={<IconButton name="back" label={t("back")} onPress={() => setScreen("")} />}>
      <RowGroup>{(screen === "language" ? [["en", "English"], ["ja", "日本語"]] : [["system", t("system")], ["light", t("light")], ["dark", t("dark")]]).map(([id,label]) => <Row key={id} title={label} choice="radio" selected={(screen === "language" ? lang : prefs.theme) === id} onPress={() => screen === "appearance" ? changePrefs({theme:id as Preferences["theme"]}) : run(async () => {
        const u=await request<User>("/me","PUT",{nickname:user.nickname,languagePreference:id,profileRevision:user.profileRevision});
        setUser(u);changePrefs({language:id});
      })} />)}</RowGroup>
    </Page>;
  else if (tab === "settings")
    body = (
      <Page title={t("settings")}>
        <RowGroup><Row title={user.nickname} subtitle={user.email} icon="user" onPress={() => setScreen("account")} /></RowGroup>
        <RowGroup>
          {!business && <Row title={t("language")} value={lang === "ja" ? "日本語" : "English"} icon="globe" onPress={() => setScreen("language")} />}
          <Row title={t("theme")} value={prefs.theme === "system" ? copy(lang,"Device","端末の設定","기기 설정") : t(prefs.theme)} icon={prefs.theme === "dark" ? "moon" : "sun"} onPress={() => setScreen("appearance")} />
          <Row title={t("voice")} subtitle={(voices.find((v) => v.identifier === prefs.voice) ? voiceLabel(voices.find((v) => v.identifier === prefs.voice)!,voices.findIndex((v)=>v.identifier===prefs.voice),lang):null) || t("defaultVoice")} icon="speaker" onPress={() => { setVoiceOrigin(""); setScreen("tts"); }} />
        </RowGroup>
        {!business && study.hidden.length > 0 && <RowGroup><Row title={t("hiddenPlaces")} subtitle={String(study.hidden.length)} onPress={() => setScreen("hidden")} /></RowGroup>}
        <RowGroup>
          <Row title={t("privacy")} onPress={() => showTerms("privacy")} />
          {business && <Row title={t("businessTerms")} onPress={() => showTerms("business")} />}
        </RowGroup>
        {canDevelop && <RowGroup><Row title="개발자 모드" subtitle="계정 초기화 · 가입 경로 테스트" icon="settings" onPress={() => setDeveloperOpen(true)} /></RowGroup>}
        <Button title={t("logout")} kind="text" icon="logout" onPress={() => run(() => logout())} />
        <Txt size={12} muted style={{ textAlign: "center" }}>Sign Korean · {Constants.expoConfig?.version || "0.4.0"}</Txt>
      </Page>
    );
  else if (business && tab === "history")
    body = <Page title="성과 분석"><Analytics key={user.id} shops={shops}/></Page>;
  else if (business)
    body = <BusinessHome tab={tab} title={tab === "home" ? t("home") : "가게 관리"} dashboard={dashboard} shops={shops} loadFailed={businessLoadFailed}
      onRefresh={()=>run(loadBusiness)} onEdit={setEditing}
      onWeb={()=>run(()=>Linking.openURL(process.env.EXPO_PUBLIC_BUSINESS_WEB_URL || "http://127.0.0.1:8787"))}
      photo={s=>s.photo_id?{uri:API+"/media/"+s.photo_id,headers:mediaHeaders()}:null}/>;
  else if (tab === "home")
    body = (
      <Page
        title={t("home")}
        subtitle={new Date().toLocaleDateString(
          lang === "ja" ? "ja-JP" : "en-US",
          { month: "long", day: "numeric", weekday: "long" },
        )}
      >
        <StudyHero image={signPhoto(featured)} category={topic === "All" ? t("today") : t(topic as TextKey)} title={featured.ko}
          place={featured.shopId ? shops.find(s => s.id === featured.shopId)?.city || featured.city || "" : featured.photo && realPhotos[featured.photo] ? photoLocation(realPhotos[featured.photo], lang) : featured.city || ""}
          action={resumable&&study.session?.practice ? copy(lang,"Continue","続ける","이어 하기") : t(ready === 0 ? "caughtUp" : resumable ? "resume" : "start")}
          disabled={ready===0} onAction={()=>resumable?setScreen("swipe"):start()}/>
        {study.session?.check&&study.session.index<study.session.ids.length&&<Button title={copy(lang,"Continue memory check","意味の確認を続ける","기억 확인 이어 하기")} onPress={startCheck}/>}
        <View style={{gap:0}}>
          <RegionPicker catalog={catalog} value={region} lang={lang} onChange={studyRegion=>changePrefs({studyRegion})}/>
          <TopicPicker topics={topics} value={topic} lang={lang} onChange={studyTopic=>changePrefs({studyTopic})}/>
        </View>
        <Txt muted size={14}>{ready === 0 && Number.isFinite(nextReviewAt)
          ? `${t("nextReview")} · ${new Date(nextReviewAt).toLocaleString(lang === "ja" ? "ja-JP" : "en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
          : `${t("readyLabel")} · ${ready}`}</Txt>
        {practiceIds.length>0&&(!study.session||study.session.index>=study.session.ids.length)&&<View style={{gap:8}}><Button title={copy(lang,"Practise again","もう一度練習する","다시 연습하기")} kind="secondary" onPress={startPractice}/><Txt muted size={12}>{copy(lang,"Extra practice. Your review schedule stays the same.","復習スケジュールを変えずに練習できます。","복습 일정을 바꾸지 않고 연습합니다.")}</Txt></View>}
        {!resumable && study.session && canResume(study, study.session.topic || "All", catalog, study.session.region||"All") && (
          <Button title={t("previousSession")} kind="text" onPress={() => {
            changePrefs({ studyTopic: study.session!.topic || "All", studyRegion:study.session!.region||"All" });
            setScreen("swipe");
          }} />
        )}
        <Card style={{ flexDirection: "row", padding: 2, gap: 0 }}>
          <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 1, borderLeftColor: "transparent" }}><MetricCard label={t("studied")} value={study.daily[dayKey()]?.studied || 0} /></View>
          <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border }}><MetricCard label={t("due")} value={reviewQueue.length} /></View>
        </Card>

      </Page>
    );
  else if (tab === "review")
    body = (
      <Page title={t("review")}>


        {studyPlan("All", true).length > 0 || canResumeReview(study, catalog) ? (
          <>
            <ReviewHeader count={reviewIds.length} lang={lang} action={t(canResumeReview(study, catalog) ? "resumeReview" : "reviewStart")} onAction={()=>start(true)}/>
            <View style={{gap:20,paddingTop:4}}>
            {reviewIds.slice(0,5).map(id => catalog.find(w => w.id === id)).filter((w):w is LearningSign => !!w).map((w,index) => <ReviewSign
              key={w.id} image={signPhoto(w)} region={realPhotos[w.photo||""]?.region}
              title={w.ko} meaning={lang === "ja" ? w.ja : w.en} place={regionLabel(cityOf(w),lang)}
              listenLabel={t("listen")+" "+w.ko} photoUnavailable={copy(lang,"Photo unavailable","写真を表示できません","사진을 표시할 수 없습니다")}
              onListen={()=>speak(w.ko)} divider={index<Math.min(reviewIds.length,5)-1}
            />)}
            </View>
          </>
        ) : (
          <View style={{gap:14,paddingTop:16,paddingBottom:20}}>
            <Txt size={18} bold>
              {Object.keys(study.progress).length ? t("emptyReview") : copy(lang,"Read your first sign","最初の看板を読んでみよう","첫 간판을 읽어 보세요")}
            </Txt>
            <Txt muted size={14}>{Object.keys(study.progress).length ? t("emptyReviewSub") : copy(lang,"Signs you find difficult will appear here for practice.","難しかった看板をここで復習できます。","어려웠던 간판은 여기에서 다시 연습할 수 있어요.")}</Txt>
            {!Object.keys(study.progress).length && <Button title={t("start")} onPress={()=>{setTab("home");resumable?setScreen("swipe"):start();}}/>}
            {Number.isFinite(nextReviewAt) && <Txt muted size={13}>{t("nextReview")} · {new Date(nextReviewAt).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-US",{month:"short",day:"numeric"})}</Txt>}
          </View>
        )}
        {(checkIds.length>0 || (study.session?.check&&study.session.index<study.session.ids.length))&&<View style={{gap:12,paddingTop:24,borderTopWidth:1,borderTopColor:colors.border}}><Txt bold size={17}>{copy(lang,"Memory check","覚えた意味を確認","기억 확인")}</Txt><Txt muted size={14}>{copy(lang,"Signs you studied on an earlier day.","前日までに学んだ看板の意味を確認します。","공부한 지 하루 이상 지난 간판의 뜻을 확인합니다.")}</Txt><Button kind="secondary" title={copy(lang,(study.session?.check&&study.session.index<study.session.ids.length)?"Continue check":"Check my memory",(study.session?.check&&study.session.index<study.session.ids.length)?"確認を続ける":"覚えているか確認する",(study.session?.check&&study.session.index<study.session.ids.length)?"뜻 확인 이어 하기":"기억 확인하기")} onPress={startCheck} disabled={!!study.session&&!study.session.check&&study.session.index<study.session.ids.length}/>{!!study.session&&!study.session.check&&study.session.index<study.session.ids.length&&<Txt muted size={13}>{copy(lang,"Finish your current set first.","学習中のセットを先に終えてください。","진행 중인 학습을 먼저 마쳐 주세요.")}</Txt>}</View>}
      </Page>
    );
  else if (tab === "history")
    body = (
      <Page title={t("history")}>
        <Card style={{ flexDirection: "row", padding: 2, gap: 0 }}>
          <View style={{ flex: 1, minWidth: 0, borderLeftWidth: 1, borderLeftColor: "transparent" }}><MetricCard label={t("daily")} value={study.daily[dayKey()]?.studied || 0} /></View>
          <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border }}><MetricCard label={t("streak")} value={Object.keys(study.daily).filter(x => study.daily[x].studied > 0).length} /></View>
        </Card>
        <Card>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <IconButton
              name="back"
              label={t("previous")}
              onPress={() =>
                setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))
              }
            />
            <Txt bold>
              {month.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-US", {
                month: "long",
                year: "numeric",
              })}
            </Txt>
            <IconButton
              name="next"
              label={t("next")}
              onPress={() =>
                setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))
              }
            />
          </View>
          <Calendar month={month} study={study} lang={lang} />
        </Card>
        <WeekCard study={study} lang={lang} goal={prefs.weeklyGoal||3} onGoal={weeklyGoal=>changePrefs({weeklyGoal})}/>
        <Button
          title={t("sync")}
          icon="review"
          kind="secondary"
          disabled={!studyLoaded}
          onPress={() => run(() => sync())}
        />
      </Page>
    );
  else
    body = (
      <Page title={t("discover")}>
        <RegionPicker catalog={catalog} value={region} lang={lang} onChange={studyRegion=>changePrefs({studyRegion})}/>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button
            title={t("all")}
            kind={!given ? "primary" : "secondary"}
            onPress={() => setGiven(false)}
          />
          <Button
            title={t("saved")}
            kind={given ? "primary" : "secondary"}
            onPress={() => setGiven(true)}
          />
        </View>
        {shops.filter(
          (s) =>
            !study.hidden.includes(s.id) && (region==="All" || cityOf({city:s.city,id:s.id})===region) &&
            (!given || study.saved.includes(s.id)),
        ).length ? (
          shops
            .filter(
              (s) =>
                !study.hidden.includes(s.id) && (region==="All" || cityOf({city:s.city,id:s.id})===region) &&
                (!given || study.saved.includes(s.id)),
            )
            .map((s) => (
              <Pressable
                key={s.id}
                onPress={() => openShop(s)}
                accessibilityRole="button"
                accessibilityLabel={s.name}
                style={({pressed})=>({opacity:pressed?.65:1})}
              >
                <Card style={{ paddingVertical:16, flexDirection:"row", alignItems:"center", gap:14 }}>
                  <Image
                    source={
                      s.photo_id
                        ? { uri: API + "/media/" + s.photo_id }
                        : photos[s.word_id]
                    }
                    style={{ width:88, height:96, borderRadius:5 }}
                  />
                  <View style={{ flex:1, minWidth:0, gap:6 }}>
                    <Txt bold size={16}>
                      {s.name}
                    </Txt>
                    <Txt size={14} muted>
                      {regionLabel(cityOf({city:s.city,id:s.id}),lang)} ·{" "}
                      {lang === "ja" ? s.offerings_ja : s.offerings_en}
                    </Txt>
                    {s.demo && <Txt size={12} muted>{copy(lang,"Demo business","事業者デモ","사업자 시연")}</Txt>}
                  </View>
                </Card>
              </Pressable>
            ))
        ) : (
          <Card>
            <Txt size={18} bold>
              {given ? (lang === "ja" ? "保存したお店はありません" : "No saved places yet") : t("noShops")}
            </Txt>
            <Txt muted size={14}>{given ? (lang === "ja" ? "気になるお店を保存すると、ここで確認できます。" : "Save a place to find it here later.") : t("noShopsSub")}</Txt>
          </Card>
        )}
      </Page>
    );
  const full = screen === "swipe";
  return (
    <Colors.Provider value={colors}>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.bg }}
        edges={full ? [] : ["top", "left", "right"]}
      >
        <StatusBar
          style={full ? "light" : colors === dark ? "light" : "dark"}
        />
        <React.Fragment key={`${user?.id || "guest"}:${screen || tab}`}>{body}</React.Fragment>
        <Dialog visible={!!pendingSession}
          title={copy(lang,"Start a different set?","別のセットを始めますか？","다른 학습을 시작할까요?")}
          message={copy(lang,"Your answers are saved. Starting a new set will replace the one in progress.","これまでの回答は保存されます。新しいセットを始めると、途中のセットは終了します。","이미 답한 내용은 저장됩니다. 새 학습을 시작하면 진행 중인 학습은 종료됩니다.")}
          onDismiss={()=>setPendingSession(undefined)}
          actions={[
            {title:t("cancel"),kind:"secondary",onPress:()=>setPendingSession(undefined)},
            {title:copy(lang,"Start new set","新しいセットを始める","새 학습 시작"),onPress:()=>{if(pendingSession){setStudy(current=>({...current,session:pendingSession}));setPendingSession(undefined);setScreen("swipe");}}},
          ]}/>
        {user?.onboardingComplete && !user.requiredConsents?.length && (business || (studyLoaded && studyOwner === user.id)) && !screen && (
          <SafeAreaView
            edges={["bottom"]}
            style={{
              backgroundColor: colors.panel,
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <AppTabs business={business} tab={tab} lang={lang} onChange={setTab}/>
          </SafeAreaView>
        )}
        {busy && (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 56,
              right: 20,
              padding: 12,
              borderRadius: 30,
              backgroundColor: colors.panel,
            }}
          >
            <ActivityIndicator color={colors.accent} />
          </View>
        )}
        {(error || toast) && (
          <View
            style={{
              position: "absolute",
              bottom: 100,
              left: 20,
              right: 20,
              backgroundColor: error ? colors.panel : colors.accent,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              padding: 16,
              flexDirection: "row",
              alignItems: "center",
            }}
            accessibilityLiveRegion="polite"
          >
            <Txt
              size={14}
              style={{ flex: 1, color: error ? colors.danger : colors.bg }}
            >
              {error || toast}
            </Txt>
            <IconButton
              name="close"
              label={t("close")}
              color={error ? colors.ink : colors.bg}
              onPress={() => {
                setError("");
                setToast("");
              }}
            />
          </View>
        )}
        <Modal visible={developerOpen && !!user} animationType="slide" onRequestClose={() => developerClose.current()}>
          <Colors.Provider value={colors}>
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
              {user && <DeveloperPanel user={user} onClose={() => setDeveloperOpen(false)} onVerified={setUser} onReset={applyDeveloperReset} registerClose={close => { developerClose.current = close; }} />}
            </SafeAreaView>
          </Colors.Provider>
        </Modal>
        <Dialog visible={deleteOpen} title={t("deleteAccount")} message={t("deleteConfirm")} onDismiss={() => setDeleteOpen(false)} actions={[
          { title: t("cancel"), kind: "secondary", onPress: () => setDeleteOpen(false) },
          { title: t("confirm"), kind: "danger", onPress: confirmDeleteAccount },
        ]} />
        <Modal
          visible={!!doc}
          animationType="slide"
          onRequestClose={() => setDoc(null)}
        >
          <Colors.Provider value={colors}>
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
              <Page
                title={doc?.title}
                headerAction={
                  <IconButton
                    name="close"
                    label={t("close")}
                    onPress={() => setDoc(null)}
                  />
                }
              >
                <Txt size={12} muted>
                  {doc?.version}
                </Txt>
                {doc?.sections.map((s) => (
                  <View key={s.title} style={{ gap: 10 }}>
                    <Txt bold>{s.title}</Txt>
                    <Txt size={15} muted>
                      {s.body}
                    </Txt>
                  </View>
                ))}
              </Page>
            </SafeAreaView>
          </Colors.Provider>
        </Modal>
        <Modal
          visible={editing !== undefined}
          animationType="slide"
          onRequestClose={() => editorClose.current?.()}
        >
          <Colors.Provider value={colors}>
            <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
              {editing !== undefined && (
                <ShopEditor
                  shop={editing}
                  registerClose={(close: () => void) => { editorClose.current = close; }}
                  run={run}
                  onClose={() => setEditing(undefined)}
                  onSaved={async () => {
                    await loadBusiness();
                  }}
                />
              )}
            </SafeAreaView>
          </Colors.Provider>
        </Modal>
      </SafeAreaView>
    </Colors.Provider>
  );
}
function Login({ lang, prefs, changePrefs, onSignedIn, run }: any) {
  const t = (key: TextKey) => tr(lang, key);
  const [key, setKey] = useState("");
  const [qaIdentity,setQaIdentity]=useState("");
  const [config, setConfig] = useState<any>(null);
  useEffect(() => {
    request("/auth/config")
      .then(setConfig)
      .catch(() => {});
  }, []);
  const google = async () => {
    const pair = await googleSession();
    if (pair) await onSignedIn(await acceptSession(pair));
  };
  const apple = async () => {
    if (!config?.appleEnabled)
      throw new ApiError("provider_not_configured", 503);
    const c = await request("/auth/native/challenge", "POST", {
      provider: "apple",
    });
    const nonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      c.nonce,
    );
    const result = await Apple.signInAsync({
      requestedScopes: [
        Apple.AppleAuthenticationScope.EMAIL,
        Apple.AppleAuthenticationScope.FULL_NAME,
      ],
      nonce,
    });
    if (!result.identityToken) throw new ApiError("invalid_identity", 401);
    await onSignedIn(
      await acceptSession(
        await request("/auth/native/login", "POST", {
          idToken: result.identityToken,
          challengeId: c.challengeId,
        }),
      ),
    );
  };
  return (
    <WelcomeLayout header={
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Brand/>
        <IconButton
          name={prefs.theme === "dark" ? "sun" : "moon"}
          label={t("theme")}
          onPress={() =>
            changePrefs({ theme: prefs.theme === "dark" ? "light" : "dark" })
          }
        />
      </View>
    } languages={
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, justifyContent: "center" }}>
        {[
          ["ko", "한국어"],
          ["en", "English"],
          ["ja", "日本語"],
        ].map(([id, label]) => (
          <Button
            title={label}
            key={id}
            kind="text"
            selected={lang === id}
            onPress={() => changePrefs({ language: id })}
          />
        ))}
      </View>
    } development={Constants.expoConfig?.extra?.qaEnabled && (
        <Card>
          <Txt size={13} muted>
            개발 빌드 검증 · 실제 로그인 아님
          </Txt>
          <Field
            label="검증 키"
            secureTextEntry
            value={key}
            onChangeText={setKey}
          />
          <Field label="검증 계정 ID (선택)" value={qaIdentity} maxLength={20} autoCapitalize="none" onChangeText={setQaIdentity} />
          {["merchant", "learner", "pending"].map((role) => (
            <Button
              key={role}
              title={
                role === "merchant"
                  ? "사업자 검증"
                  : role === "learner"
                    ? "학습자 검증"
                    : "가입 검증"
              }
              kind="secondary"
              onPress={() =>
                run(async () => {
                  const p = await request(
                    "/qa/login",
                    "POST",
                    { role, language: lang, surface: "native", ...(qaIdentity.trim() ? {identity:qaIdentity.trim()} : {}) },
                    false,
                    { "X-QA-Key": key },
                  );
                  await onSignedIn(await acceptSession(p));
                })
              }
            />
          ))}
        </Card>
      )}>
      <View style={{ gap: 8, marginBottom: 6 }}>
        <Txt testID="welcome-title" accessibilityRole="header" size={lang === "ja" ? 26 : 28} bold style={{ lineHeight: 34, letterSpacing: -.6 }}>
          {t("loginTitle")}
        </Txt>
        <Txt muted size={15}>{lang === "ko" ? t("loginSub") : "간판으로 시작하는 한국 여행."}</Txt>
      </View>
      <GoogleLoginButton title={t("google")} onPress={() => run(google)} />
      {Platform.OS === "ios" && (
        <Apple.AppleAuthenticationButton
          buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={prefs.theme === "dark" ? Apple.AppleAuthenticationButtonStyle.WHITE : Apple.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={14}
          style={{width:"100%",height:52}}
          onPress={()=>run(apple)}
        />
      )}

    </WelcomeLayout>
  );
}
function Onboard(props:any){return props.user.onboardingComplete?<RenewConsent {...props}/>:<Registration {...props}/>}
function RenewConsent({user,lang,setUser,run,onLogout,developerAction}:any) {
  const [docs,setDocs]=useState<Terms[]>([]);
  const [checked,setChecked]=useState<Record<string,boolean>>({});
  const [analytics,setAnalytics]=useState(!!user.analyticsConsent);
  const [saving,setSaving]=useState(false);
  const [loadFailed,setLoadFailed]=useState(false);
  const submitting=useRef(false);
  const load=async()=>{
    setLoadFailed(false);
    try { setDocs(await Promise.all([request<Terms>("/terms/privacy?language="+lang),...(user.role==="merchant"?[request<Terms>("/terms/business?language=ko")]:[])])); }
    catch { setLoadFailed(true); }
  };
  useEffect(()=>{load();},[]);
  const pending=docs.filter(doc=>(doc.kind==="privacy"?user.privacyVersion:user.businessVersion)!==doc.version);
  return <Page title={tr(lang,"privacy")}>
    {!docs.length && !loadFailed && <ActivityIndicator/>}
    {loadFailed && <Button title={tr(lang,"retry")} onPress={load}/>}
    {pending.map(doc=><ConsentOption key={doc.kind} title={doc.title} document={doc} lang={lang} checked={!!checked[doc.kind]} disabled={saving} onChange={()=>setChecked(v=>({...v,[doc.kind]:!v[doc.kind]}))}/>)}
    {!!docs.length && <ConsentOption optional title={copy(lang,"Share shop activity","お店の閲覧・保存などの利用状況を共有","가게 활동 통계 공유")} lang={lang} checked={analytics} disabled={saving} onChange={()=>setAnalytics(v=>!v)}/>}
    <Button title={tr(lang,"continue")} disabled={saving||!docs.length||pending.some(doc=>!checked[doc.kind])} onPress={()=>{
      if(submitting.current)return;submitting.current=true;setSaving(true);
      run(async()=>{try {
        let updated=user;
        for(const doc of pending) updated=await request<User>("/consents/"+doc.kind,"POST",{version:doc.version,documentHash:doc.documentHash,language:doc.language,accepted:true,analytics});
        if(updated.analyticsConsent!==analytics)updated=await request<User>("/me/analytics","PUT",{enabled:analytics});
        setUser(updated);
      } finally {submitting.current=false;setSaving(false);}});
    }}/>
    {developerAction && <Button title="개발자 모드" kind="text" disabled={saving} onPress={developerAction}/>}
    <Button title={tr(lang,"logout")} kind="text" disabled={saving} onPress={onLogout}/>
  </Page>;
}
function ShopDescription({text,lang}:{text:string;lang:Language}) {
  const colors=useColors();
  return <View style={{gap:14}}>{text.split(/\n\n+/).map((paragraph,index)=>{
    const lines=paragraph.split("\n");
    const hasLinks=lines.some(line=>/^https:\/\/\S+$/.test(line));
    return <View key={index} style={{gap:4}}>{lines.map((line,lineIndex)=>{
      let url:URL|null=null;
      if(/^https:\/\/\S+$/.test(line)) {try{url=new URL(line);}catch{}}
      if(url && url.protocol==="https:" && !url.username && !url.password) {
        const label=url.hostname==="commons.wikimedia.org" ? copy(lang,"View original photo","写真の出典を見る","사진 원문 보기") : url.hostname==="creativecommons.org" ? copy(lang,"Photo license","写真のライセンス","사진 라이선스") : url.hostname;
        return <Pressable key={lineIndex} accessibilityRole="link" accessibilityLabel={label} onPress={()=>Linking.openURL(line).catch(()=>Alert.alert(label,line))} style={{minHeight:44,justifyContent:"center"}}><Text style={{fontSize:13,color:colors.accent,textDecorationLine:"underline"}}>{label}</Text></Pressable>;
      }
      return <Txt key={lineIndex} size={hasLinks?13:16} muted={hasLinks}>{line}</Txt>;
    })}</View>;
  })}</View>;
}
function voiceLabel(voice: Speech.Voice,index:number,lang:Language){
 return /^ko[-_].*(?:local|network|language)$/i.test(voice.name)||voice.name===voice.identifier
 ? (lang==="ko"?"한국어 음성 ":lang==="ja"?"韓国語の音声 ":"Korean voice ")+(index+1):voice.name;
}
function VoiceSettings({ lang, voices, prefs, changePrefs, speak }: any) {
  const t = (k: TextKey) => tr(lang, k);
  return (
    <>
      <RowGroup>
        <Txt size={14} muted>
          {lang === "ko"
            ? "이 기기에서 제공하는 한국어 음성입니다."
            : lang === "ja"
              ? "この端末で利用できる韓国語の音声です。"
              : "Korean voices available on this device."}
        </Txt>
        <Row choice="radio"
          title={t("defaultVoice")}
          selected={!prefs.voice}
          onPress={() => changePrefs({ voice: "" })}
        />
        {voices.map((v: Speech.Voice, index: number) => (
          <View key={v.identifier} style={{flexDirection:"row",alignItems:"center",gap:8}}><View style={{flex:1}}><Row choice="radio"
            title={voiceLabel(v,index,lang)}
            subtitle={
              v.quality === "Enhanced"
                ? lang === "ko"
                  ? "고품질 음성"
                  : lang === "ja"
                    ? "高品質の音声"
                    : "Enhanced quality"
                : v.language
            }
            selected={prefs.voice === v.identifier}
            onPress={() => changePrefs({ voice: v.identifier })}
          /></View><IconButton name="speaker" label={t("preview")+" "+voiceLabel(v,index,lang)} onPress={()=>speak("안녕하세요. 한국 간판을 함께 읽어 볼까요?",false,v.identifier)}/></View>
        ))}
        {!voices.length && <Txt muted>{t("noVoice")}</Txt>}
      </RowGroup>
      <RowGroup title={t("rate")}>
        {[
          [1, t("normal")],
          [0.8, t("slower")],
        ].map(([id, label]) => (
          <Row choice="radio"
            key={id}
            title={label}
            selected={prefs.rate === id}
            onPress={() => changePrefs({ rate: id })}
          />
        ))}
      </RowGroup>
      <Button
        title={t("preview")}
        disabled={!voices.length}
        icon="speaker"
        onPress={() => speak("안녕하세요. 한국 간판을 함께 읽어 볼까요?")}
      />
      <Button
        title={t("voiceSettings")}
        kind="secondary"
        onPress={() =>
          Platform.OS === "android"
            ? IntentLauncher.startActivityAsync(
                "com.android.settings.TTS_SETTINGS",
              ).catch(() => Linking.openSettings())
            : Linking.openSettings()
        }
      />
    </>
  );
}
function Account({ user, lang, setUser, run }: any) {
  const [nickname, setNickname] = useState(user.nickname);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const t = (k: TextKey) => tr(lang, k);
  return (
    <Card>
      <Txt muted size={14}>
        {user.email}
      </Txt>
      <Field
        label={t("nickname")}
        value={nickname}
        maxLength={32}
        editable={!saving}
        onChangeText={value => { setNickname(value); setSaved(false); }}
      />
      <Button
        title={t(saving ? "saving" : "save")}
        disabled={saving || !nickname.trim() || nickname.trim() === user.nickname}
        onPress={() =>
          run(async () => {
            setSaving(true);
            setSaved(false);
            try {
              const updated = await request<User>("/me", "PUT", {
                nickname: nickname.trim(),
                languagePreference:
                  user.role === "merchant" ? "ko" : user.languagePreference,
                profileRevision: user.profileRevision,
              });
              setUser(updated);
              setNickname(updated.nickname);
              setSaved(true);
            } finally { setSaving(false); }
          })
        }
      />
      {saved && <Txt size={14} accessibilityLiveRegion="polite">{copy(lang,"Changes saved","変更を保存しました","변경 내용을 저장했습니다")}</Txt>}
      {user.role === "learner" && (
        <Row choice="checkbox"
          title={t("analytics")}
          subtitle={t("analyticsSub")}
          selected={user.analyticsConsent}
          onPress={() =>
            run(async () =>
              setUser(
                await request("/me/analytics", "PUT", {
                  enabled: !user.analyticsConsent,
                }),
              ),
            )
          }
        />
      )}
    </Card>
  );
}
function ShopEditor({ shop, run, onClose, onSaved, registerClose }: any) {
  const c=useColors();
  const [f, setF] = useState({
    name: shop?.name || "",
    city: shop?.city || "",
    address: shop?.address || "",
    wordId: shop?.word_id || "G",
    signText: shop?.sign_text || "",
    signMeaningEn: shop?.sign_meaning_en || "",
    signMeaningJa: shop?.sign_meaning_ja || "",
    offeringsKo: shop?.offerings_ko || "",
    offeringsEn: shop?.offerings_en || "",
    offeringsJa: shop?.offerings_ja || "",
    descriptionKo: shop?.description_ko || "",
    descriptionEn: shop?.description_en || "",
    descriptionJa: shop?.description_ja || "",
    hours: shop?.hours || "",
    website: shop?.website || "",
    photoId: shop?.photo_id || null,
    rightsConfirmed: shop?.rights_confirmed || false,
    menuItems: shop?.menu_items || [],
    revision: shop?.revision || 0,
  });
  const missing = publicationMissing(f);
  const [missingOpen, setMissingOpen] = useState(false);
  const [copyLanguage, setCopyLanguage] = useState("Ko");
  const [current, setCurrent] = useState<Shop | null>(shop);
  const [working, setWorking] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [editorError,setEditorError]=useState("");
  const editVersion = useRef(0);
  const savedVersion = useRef(0);
  const change = (k: string, v: any) => {
    editVersion.current++;
    setF(previous => ({ ...previous, [k]: v }));
    setDirty(true);
  };
  const close = () => {
    if (working) return;
    if (dirty)
      setDiscarding(true);
    else onClose();
  };
  useEffect(() => {
    registerClose(close);
    return () => registerClose(() => {});
  }, [dirty, working, onClose]);
  const perform = async (fn: () => Promise<void>) => {
    setWorking(true);setEditorError("");
    try {
      await fn();
    } catch(e) {
      setEditorError(errorText(e instanceof ApiError ? e.code : "network","ko"));
    } finally {
      setWorking(false);
    }
  };
  const pick = async () => {
    // Android's system Photo Picker grants access only to the selected image.
    // Do not require permission to read the user's entire photo library.
    if (Platform.OS !== "android") {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("사진 접근 권한", "설정에서 사진 접근을 허용해 주세요.");
        return;
      }
    }
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    if (r.canceled) return;
    const source = r.assets[0];
    const ctx = ImageManipulator.manipulate(source.uri);
    const photoScale = Math.min(1, 1600 / Math.max(source.width, source.height));
    ctx.resize({ width: Math.max(1, Math.floor(source.width * photoScale)), height: Math.max(1, Math.floor(source.height * photoScale)) });
    const image = await ctx.renderAsync();
    let data: string | undefined;
    for (const compress of [0.85, 0.7, 0.55]) {
      const file = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
      if (!file.base64) throw new ApiError("invalid_photo");
      if (file.base64.length <= Math.ceil(1024 * 1024 * 4 / 3)) { data = file.base64; break; }
    }
    if (!data) throw new ApiError("photo_too_large", 413);
    const p = await request("/business/photos", "POST", { data });
    change("photoId", p.photoId);
  };
  const save = async () => {
    const capturedVersion = editVersion.current;
    const s = await request<Shop>(
      current ? "/business/shops/" + current.id : "/business/shops",
      current ? "PUT" : "POST",
      f,
    );
    setCurrent(s);
    setF(previous => ({ ...previous, revision: s.revision }));
    savedVersion.current = capturedVersion;
    setDirty(editVersion.current !== capturedVersion);
    return s;
  };
  return (
    <><Page
      title={shop ? "가게 정보 관리" : "새 가게 등록"}
      headerAction={
        <IconButton name="close" label="편집 닫기" onPress={close} />
      }
    >
      <Card>
        <Txt bold size={17} style={{marginBottom:4}}>기본 정보</Txt>
        <StoreSearch onSelect={place => {
          editVersion.current++;
          setF(previous => ({ ...previous, name: place.name, city: place.city, address: place.address, wordId: place.wordId }));
          setDirty(true);
        }} />
        {[["name", "가게 이름", 100], ["city", "지역", 60], ["address", "가게 주소", 200], ["hours", "영업시간 (선택)", 200], ["website", "웹사이트 (선택)", 500]].map(([key, label, max]: any) => (
          <Field key={key} label={label} value={(f as any)[key]} maxLength={max} onChangeText={v => change(key, v)} />
        ))}
      </Card>
      <Card>
        <Txt bold size={17} style={{marginBottom:4}}>간판 사진</Txt>
        {current && (
          <Txt size={14} muted>
            {statusText[current.status]}
            {current.review_note && " · " + current.review_note}
          </Txt>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          {f.photoId ? (
            <Image
              accessibilityLabel="간판 사진 미리보기"
              source={{ uri: API + "/media/" + f.photoId, headers: mediaHeaders() }}
              resizeMode="cover"
              style={{ width: 96, height: 96, borderRadius: 8, backgroundColor: c.soft }}
            />
          ) : (
            <View style={{ width: 96, height: 96, borderRadius: 8, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
              <Icon name="store" size={28} />
            </View>
          )}
          <View style={{ flex: 1, gap: 8 }}>
            {!f.photoId && <Txt size={13} muted>가게 이름이 잘 보이는 사진</Txt>}
            <Button title="간판 사진 선택" icon="upload" kind="secondary" disabled={working} onPress={() => run(() => perform(pick))} />
          </View>
        </View>
        <Row choice="checkbox"
          title="사진을 게시할 권한이 있습니다"
          selected={f.rightsConfirmed}
          onPress={() => change("rightsConfirmed", !f.rightsConfirmed)}
        />
      </Card>
      <Card>
        <Txt bold size={17} style={{marginBottom:4}}>간판 정보</Txt>
        <Field label="사진 속 한글 전체 문구" value={f.signText} maxLength={160} multiline onChangeText={v => change("signText", v)} />
        <Field label="간판 뜻 · English" value={f.signMeaningEn} maxLength={240} onChangeText={v => change("signMeaningEn", v)} />
        <Field label="간판 뜻 · 日本語" value={f.signMeaningJa} maxLength={240} onChangeText={v => change("signMeaningJa", v)} />
      </Card>
      <Card>
        <Txt bold size={17} style={{marginBottom:4}}>가게 소개</Txt>
        <Txt size={14} muted>심사 요청 전 세 언어의 소개를 작성해 주세요.</Txt>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[["Ko", "한국어"], ["En", "English"], ["Ja", "日本語"]].map(([id, label]) => <Button key={id} title={label} selected={copyLanguage === id} kind="secondary" style={{ flex: 1, paddingHorizontal: 8 }} onPress={() => setCopyLanguage(id)} />)}
        </View>
        <Field label="판매 상품·서비스 한 줄" value={(f as any)["offerings" + copyLanguage]} maxLength={120} onChangeText={v => change("offerings" + copyLanguage, v)} />
        <Field label="가게 소개" value={(f as any)["description" + copyLanguage]} maxLength={800} multiline style={{ minHeight: 128 }} onChangeText={v => change("description" + copyLanguage, v)} />
      </Card>
      <MenuEditor items={f.menuItems} onChange={v=>change("menuItems",v)} disabled={working}/>
      {missing.length>0&&<Card><Row title="심사 전 확인" value={`${missing.length}개`} subtitle="필수 항목을 채우면 심사를 요청할 수 있어요." expanded={missingOpen} onPress={()=>setMissingOpen(v=>!v)}/>{missingOpen&&<View style={{gap:8}}>{missing.map(item=><Txt key={item} size={14} muted>• {item}</Txt>)}</View>}</Card>}
      {current?.status === "paused" && <Txt size={14} muted>중지 사유를 확인하고 내용을 수정한 뒤 다시 심사를 요청해 주세요.</Txt>}
      {current?.status === "approved" && (
        <Txt size={13} muted>
          정보를 수정하면 다시 심사하며 진행 중인 홍보는 중지됩니다.
        </Txt>
      )}
      {!!editorError && <Card><Txt size={14} style={{color:c.danger}} accessibilityLiveRegion="polite">{editorError}</Txt></Card>}
      <Button
        title="임시 저장"
        kind="secondary"
        disabled={
          working || missing.includes("메뉴 이름·가격") || !f.name.trim() || !f.city.trim() || !f.address.trim()
        }
        onPress={() =>
          run(() =>
            perform(async () => {
              await save();
              await onSaved();
              if (editVersion.current === savedVersion.current) onClose();
            }),
          )
        }
      />
      <Button
        title="심사 요청"
        disabled={working || missing.length>0 || (!!current && !dirty && ["approved","pending","paused"].includes(current.status))}
        onPress={() =>
          run(() =>
            perform(async () => {
              const s = await save();
              if (editVersion.current !== savedVersion.current) throw new ApiError("unsaved_changes",409);
              if (!["draft","rejected"].includes(s.status)) throw new ApiError("publication_unchanged",409);
              const submitted = await request<Shop>("/business/shops/" + s.id + "/submit", "POST");
              setCurrent(submitted);setF(previous=>({...previous,revision:submitted.revision}));
              await onSaved();
              if (editVersion.current === savedVersion.current) onClose();
            }),
          )
        }
      />
    </Page>
    <Dialog visible={discarding} title="저장하지 않고 닫을까요?" message="저장하지 않은 변경 내용이 사라집니다." onDismiss={() => setDiscarding(false)} actions={[
      { title: "계속 편집", kind: "secondary", onPress: () => setDiscarding(false) },
      { title: "변경 내용 버리기", kind: "danger", onPress: onClose },
    ]} />
    </>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}
