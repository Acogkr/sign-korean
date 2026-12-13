import {BusinessPanels} from "./BusinessPanels";
import {PublicGuide} from "./PublicGuide";
import {preparePhoto} from "./photo";
import {ExposureStats,SharingPanel} from "./SharingPanel";
import { Brand } from "./Brand";
import {publicationMissing} from "../../../packages/domain/product";
import {MenuEditor,AnalyticsPanel,Moderation} from "./ProductPanels";
import { finishRegistration } from "../../../packages/domain/registration";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Eye,
  ExternalLink,
  FileText,
  Globe,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Store,
  Sun,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  Dashboard,
  Draft,
  Shop,
  Terms,
  User,
  errorText,
  statusText,
} from "../../../packages/domain";
import { request, qaLogin, ApiError, onSessionExpired, createAccountRequest } from "./api";
import "./style.css";
import { prepareGoogleLogin } from "./google-login";
declare global {
  interface Window {
    google?: any;
  }
}
function useDialogFocus(active:boolean,onClose:()=>void){
 const ref=useRef<HTMLElement>(null);const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  const dialog=ref.current;if(!active||!dialog)return;
  const previous=document.activeElement as HTMLElement|null;const overflow=document.body.style.overflow;
  const siblings=Array.from(document.getElementById("root")!.children).filter(x=>!x.contains(dialog)).map(x=>({node:x as HTMLElement,inert:(x as HTMLElement).inert}));
  siblings.forEach(x=>x.node.inert=true);document.body.style.overflow="hidden";
  const controls=()=>Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')).filter(x=>x.getClientRects().length>0);
  controls()[0]?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();close.current()}else if(e.key==="Tab"){const items=controls();const first=items[0],last=items[items.length-1];if(!first){e.preventDefault();return}if(e.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){e.preventDefault();last.focus()}else if(!e.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){e.preventDefault();first.focus()}}};
  document.addEventListener("keydown",key);return()=>{document.removeEventListener("keydown",key);siblings.forEach(x=>x.node.inert=x.inert);document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus()};
 },[active]);return ref;
}
function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState("overview");
  const [data, setData] = useState<Dashboard | null>(null);
  const [dataLoadFailed, setDataLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Shop | null | undefined>();
  const [terms, setTerms] = useState<Terms | null>(null);
  const legalRef=useDialogFocus(Boolean(terms),()=>setTerms(null));
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "system");
  const [moderationNotes,setModerationNotes]=useState<Record<string,string>>({});
  useEffect(()=>{setModerationNotes({})},[user?.id]);
  const [menu, setMenu] = useState(false);
  const menuRef = useDialogFocus(menu, () => setMenu(false));
  useEffect(() => onSessionExpired(() => { setUser(null); setData(null); setEditing(undefined); setMenu(false); }), []);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setError("");
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError && ["consent_required","business_consent_required"].includes(e.code)) {
        const current = await request<User>("/me").catch(() => null); if (current) setUser(current);
      }
      setError(errorText(e instanceof ApiError ? e.code : "network"));
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!user?.onboardingComplete || user.role !== "merchant") return;
    const timer = setInterval(() => {
      if (!document.hidden) reload().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [user?.id, user?.onboardingComplete, user?.privacyVersion, user?.businessVersion]);
  const reload = async () => {
    setDataLoadFailed(false);
    try { setData(await request<Dashboard>("/business/dashboard")); }
    catch (error) { setDataLoadFailed(true); throw error; }
  };
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (q.matches ? "dark" : "light") : theme;
    };
    apply();
    q.addEventListener("change", apply);
    localStorage.setItem("theme", theme);
    return () => q.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    request<User>("/me")
      .then(setUser)
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (user?.onboardingComplete && user.role === "merchant") run(reload);
  }, [user?.id, user?.onboardingComplete, user?.privacyVersion, user?.businessVersion]);
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"})},[page,user?.id]);
  const showTerms = (kind: string) =>
    run(async () => setTerms(await request("/terms/" + kind + "?language=ko")));
  if (!ready) return <div className="loading">Sign Korean</div>;
  return (
    <>
      {!user ? (
        <Login onLogin={setUser} run={run} />
      ) : !user.onboardingComplete ? (
        <Onboarding user={user} onComplete={setUser} run={run} />
      ) : !!user.requiredConsents?.length ? <RenewConsent user={user} onComplete={setUser} run={run}/> : (user.role === "admin" || (user.canModerate && (user.role!=="merchant"||page === "moderation"))) ? <Moderation notes={moderationNotes} setNotes={setModerationNotes} onConsentRequired={async()=>{setUser(await request<User>("/me"))}} key={user.id} accountId={user.id} onBack={user.role==="merchant"?()=>setPage("overview"):undefined} onLogout={()=>run(async()=>{await request("/auth/logout","POST");setUser(null)})}/> : user.role !== "merchant" ? (
        <div className="auth-card">
          <h1>사업자 전용 공간입니다</h1>
          <p>학습자 계정은 모바일 앱에서 이용해 주세요.</p>
          <button
            onClick={() =>
              run(async () => {
                await request("/auth/logout", "POST");
                setUser(null);
              })
            }
          >
            로그아웃
          </button>
        </div>
      ) : (
        <div className="shell">
          {menu && <div className="mobile-menu-backdrop" aria-hidden="true" onClick={() => setMenu(false)} />}
          <aside id="business-navigation" ref={menuRef} role={menu ? "dialog" : undefined} aria-modal={menu || undefined} aria-label={menu ? "주 메뉴" : undefined} className={menu ? "sidebar open" : "sidebar"}>
            <button className="icon mobile-menu-close" aria-label="메뉴 닫기" onClick={() => setMenu(false)}><X /></button>
            <button className="brand-home" aria-label="Sign Korean · 대시보드" onClick={() => {setPage("overview");setMenu(false)}}><Brand/></button>
            <p className="navigation-label" id="business-section-label">비즈니스</p>
            <nav aria-labelledby="business-section-label">
              {user.canModerate&&<button aria-current={page === "moderation" ? "page" : undefined} className={page === "moderation" ? "nav active" : "nav"} onClick={()=>{setPage("moderation");setMenu(false)}}>콘텐츠 검토</button>}
              {[
                ["overview", "대시보드"],
                ["shops", "가게 관리"],
                ["analytics", "성과 분석"],
                ["settings", "설정"],
              ].map(([id, label]) => (
                <button
                  aria-current={page === id ? "page" : undefined}
                  className={page === id ? "nav active" : "nav"}
                  key={id}
                  onClick={() => {
                    setPage(id);
                    setMenu(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className="side-bottom">
              <button className="account-link" aria-label={`${user.nickname} · 계정 설정`} onClick={() => {setPage("settings");setMenu(false)}}>
                <span><small>계정</small><strong>{user.nickname}</strong></span><ChevronRight size={16} aria-hidden="true"/>
              </button>
              <button
                className="text-button"
                onClick={() => showTerms("business")}
              >
                사업자 이용약관
              </button>
              <button
                className="text-button"
                onClick={() =>
                  run(async () => {
                    await request("/auth/logout", "POST");
                    setUser(null);
                    setData(null);
                  })
                }
              >
                로그아웃
              </button>
            </div>
          </aside>
          <main>
            <header className="topbar">
              <button
                className="icon mobile-menu"
                aria-label={menu ? "메뉴 닫기" : "메뉴 열기"}
                aria-expanded={menu}
                aria-controls="business-navigation"
                onClick={() => setMenu(!menu)}
              >
                <Menu />
              </button>
              <span>
                비즈니스 <ChevronRight size={15} />
                {
                  (
                    {
                      overview: "대시보드",
                      shops: "가게 관리",
                      analytics: "성과 분석",
                      settings: "설정",
                    } as any
                  )[page]
                }
              </span>
            </header>
            <div className="content">
              <div className="page-heading">
                <div>
                  <h1>
                    {
                      (
                        {
                          overview: "대시보드",
                          shops: "가게 관리",
                          analytics: "성과 분석",
                          settings: "설정",
                        } as any
                      )[page]
                    }
                  </h1>
                  {page !== "shops" && <p>
                    {
                      (
                        {
                          overview:
                            "최근 30일 · 한국 표준시",
                          analytics:
                            "가게별 학습 노출과 조회",
                          settings: "사업자 계정 · 한국어",
                        } as any
                      )[page]
                    }
                  </p>}
                </div>
                {page !== "settings" && page !== "analytics" && (
                  <button
                    className="secondary icon-label refresh-button"
                    aria-label="새로고침"
                    disabled={busy}
                    onClick={() => run(reload)}
                  >
                    <RefreshCw size={16} />
                    <span className="refresh-label">새로고침</span>
                  </button>
                )}
              </div>
              <div className={page === "overview" ? "overview-grid" : "workspace-panels"}>
              {page === "analytics" && <AnalyticsPanel key={user.id} accountId={user.id} shops={data?.shops||[]}/>}
              {(page === "overview" || page === "shops") && !data && <section className="panel load-state" role="status">
                <h2>{dataLoadFailed ? "정보를 불러오지 못했습니다" : "정보를 불러오는 중입니다"}</h2>
                {dataLoadFailed && <><p>연결 상태를 확인한 뒤 다시 시도해 주세요.</p><button className="primary" disabled={busy} onClick={()=>run(reload)}>다시 불러오기</button></>}
              </section>}
              {(page === "overview" || page === "shops") && dataLoadFailed && data && <p className="notice" role="status">최신 정보를 불러오지 못해 이전에 불러온 내용을 표시합니다.</p>}
              {data && <BusinessPanels page={page} data={data} onEdit={setEditing}/>}
              {page === "shops"&&data&&<SharingPanel shops={data.shops} onEdit={setEditing}/>}
              </div>
              {page === "settings" && (
                <SettingsPanel
                  user={user}
                  setUser={setUser}
                  theme={theme}
                  setTheme={setTheme}
                  showTerms={showTerms}
                  run={run}
                />
              )}
            </div>
          </main>
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button
            className="icon"
            aria-label="오류 닫기"
            onClick={() => setError("")}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {editing !== undefined && (
        <ShopEditor
          accountId={user?.id}
          shop={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            await reload();
          }}
          run={run}
        />
      )}
      {terms && (
        <div className="scrim">
          <section
            ref={legalRef}
            className="modal legal"
            role="dialog"
            aria-modal="true"
            aria-label={terms.title}
          >
            <div className="modal-heading">
              <h2>{terms.title}</h2>
              <button
                className="icon"
                aria-label="약관 닫기"
                onClick={() => setTerms(null)}
              >
                <X />
              </button>
            </div>
            <small>버전 {terms.version}</small>
            {terms.sections.map((s) => (
              <section key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </section>
            ))}
          </section>
        </div>
      )}
    </>
  );
}
function Login({ onLogin, run }: any) {
  const [config, setConfig] = useState<any>(null);
  const [key, setKey] = useState("");
  useEffect(() => {
    run(async () => setConfig(await request("/auth/config")));
  }, []);
  useEffect(() => {
    if (!config?.googleEnabled) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    let active = true;
    script.onload = () => run(() => prepareGoogleLogin({ request, google: window.google, clientId: config.googleWebClientId, element: document.getElementById("google-signin"), onLogin, run, active: () => active }));
    script.onerror = () => run(async () => { throw new ApiError("network", 0); });
    document.head.appendChild(script);
    return () => { active = false; script.remove(); };
  }, [config]);
  return (
    <div className="login-page">
      <section className="login-form">
        <div className="login-brand"><Brand/></div>
        <h1>사업자 로그인</h1>
        <p>가게 정보와 학습자의 반응을 관리하세요.</p>
        <div id="google-signin" />
        {config && !config.googleEnabled && <button className="google-placeholder" disabled aria-label="Google로 계속하기"><img src="/google/google-neutral-icon.png" alt="" /><span>Google로 계속하기</span></button>}
        {config && !config.googleEnabled && (
          <div className="notice">
            Google 로그인 설정 후 이용할 수 있습니다.
          </div>
        )}
        <p className="fine">
          가입 시 <a href="/privacy?language=ko" target="_blank" rel="noopener noreferrer">개인정보 안내</a>와 <a href="/business-terms" target="_blank" rel="noopener noreferrer">사업자 이용약관</a>을 확인합니다.
        </p>
        {(import.meta.env.DEV || import.meta.env.MODE === "preview") && import.meta.env.VITE_QA_ENABLED === "true" && (
          <details>
            <summary>개발 검증용 계정 · 실제 Google 로그인 아님</summary>
            <label>
              검증 키
              <input
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button
              className="secondary"
              onClick={() => run(async () => onLogin(await qaLogin(key)))}
            >
              사업자 화면 검증
            </button>
            <button
              className="text-button"
              onClick={() =>
                run(async () => onLogin(await qaLogin(key, "pending")))
              }
            >
              신규 가입 검증
            </button>
            <button className="text-button" onClick={()=>run(async()=>onLogin(await qaLogin(key,"admin")))}>관리자 검증</button>
          </details>
        )}
      </section>
    </div>
  );
}
function RenewConsent({user,onComplete,run}:any) {
 const request=useRef(createAccountRequest(user.id)).current;
 const [docs,setDocs]=useState<Terms[]>([]),[checked,setChecked]=useState<Record<string,boolean>>({}),[saving,setSaving]=useState(false);
 const submitting=useRef(false);
 useEffect(()=>{run(async()=>setDocs(await Promise.all((user.requiredConsents||[]).map((kind:string)=>request<Terms>("/terms/"+kind+"?language=ko")))))},[]);
 const pending=docs.filter(doc=>user.requiredConsents?.includes(doc.kind));
 return <div className="onboarding"><h1>이용 안내를 확인해 주세요</h1>
  {pending.map(doc=><section className="panel" key={doc.kind}>
   <label className="checkbox"><input type="checkbox" checked={!!checked[doc.kind]} disabled={saving} onChange={event=>setChecked(value=>({...value,[doc.kind]:event.target.checked}))}/>[필수] {doc.title}</label>
   <details className="consent"><summary>내용 보기</summary>{doc.sections.map(section=><div key={section.title}><h3>{section.title}</h3><p>{section.body}</p></div>)}</details>
  </section>)}
  <button className="primary" disabled={saving||!docs.length||pending.some(doc=>!checked[doc.kind])} onClick={()=>{
   if(submitting.current)return;submitting.current=true;setSaving(true);
   run(async()=>{try{let updated=user;for(const doc of pending)updated=await request("/consents/"+doc.kind,"POST",{version:doc.version,documentHash:doc.documentHash,language:"ko",accepted:true,analytics:user.analyticsConsent});onComplete(updated);}finally{submitting.current=false;setSaving(false);}});
  }}>계속</button>
 </div>;
}

function Onboarding({ user, onComplete, run }: any) {
  const request = useRef(createAccountRequest(user.id)).current;
  const finishingRef = useRef(false);
  const [finishing, setFinishing] = useState(false);
  const [d, setD] = useState<Draft>({
    role: "merchant",
    languagePreference: "ko",
    wordId: "G",
  });
  const [revision, setRevision] = useState(0);const revisionRef=useRef(0);const saveQueue=useRef(Promise.resolve());
  const [loaded, setLoaded] = useState(false);
  const [resumeLearner, setResumeLearner] = useState(false);
  const [privacy, setPrivacy] = useState<Terms | null>(null);
  const [business, setBusiness] = useState<Terms | null>(null);
  const [p, setP] = useState(false);
  const [b, setB] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    Promise.all([
      request("/onboarding"),
      request("/terms/privacy?language=ko"),
      request("/terms/business?language=ko"),
    ]).then(([r, p, b]) => {
      setD({
        ...r.draft,
        role: r.draft.role || "merchant",
        languagePreference: r.draft.role === "learner" ? (r.draft.languagePreference || "system") : "ko",
        wordId: r.draft.wordId || "G",
      });
      setResumeLearner(r.draft.role === "learner");
      setRevision(r.revision);revisionRef.current=r.revision;
      setPrivacy(p);
      setBusiness(b);
      setP(user.privacyVersion === p.version);
      setB(user.businessVersion === b.version);
      setLoaded(true);
    }).catch(()=>run(async()=>{throw new Error("network")}));
  }, []);
  const save = () => {
    saveQueue.current=saveQueue.current.catch(()=>{}).then(async()=>{setSaving(true);try{const r=await request("/onboarding","PUT",{revision:revisionRef.current,draft:d});revisionRef.current=r.revision;setRevision(r.revision);setSaved("입력 내용을 저장했어요.")}finally{setSaving(false)}});return saveQueue.current;
  };
  useEffect(() => {
    if (!loaded || !p || resumeLearner || finishing) return;
    const timer = setTimeout(() => run(save), 700);
    return () => clearTimeout(timer);
  }, [d, loaded, p, resumeLearner, finishing]);
  const accept = async (kind: string, doc: Terms) => {
    await request("/consents/" + kind, "POST", {
      version: doc.version,
      documentHash: doc.documentHash,
      accepted: true,
      analytics: false,
      language: "ko",
    });
    kind === "privacy" ? setP(true) : setB(true);
  };
  return (
    <div className="onboarding">
      <div className="onboarding-brand"><Brand/></div>
      <div className="panel">
        <fieldset className="onboarding-fields" disabled={finishing}>

        <h1>사업자 계정 설정</h1>
        <p>약관 확인 후 가게 정보를 입력해 주세요.</p>
        {!loaded ? (
          <p>불러오는 중…</p>
        ) : resumeLearner ? (
          <div><h2>학습자 가입이 진행 중입니다</h2><p>모바일 앱에서 이어서 가입할 수 있습니다. 사업자 계정으로 변경하려면 아래에서 선택해 주세요.</p>
          <button className="secondary" onClick={()=>{setD(previous=>({...previous,role:"merchant",languagePreference:"ko"}));setResumeLearner(false)}}>사업자 계정으로 변경</button>
          <button className="secondary" onClick={()=>run(async()=>{await request("/auth/logout","POST");onComplete(null)})}>로그아웃</button></div>
        ) : (
          <>
            <div className="consent-grid">
              {[
                [privacy, p, "privacy"],
                [business, b, "business"],
              ].map(
                ([doc, accepted, kind]: any) =>
                  doc && (
                    <details key={kind} className="consent">
                      <summary>
                        {doc.title} {accepted && <Check size={16} />}
                      </summary>
                      {doc.sections.map((s: any) => (
                        <div key={s.title}>
                          <h3>{s.title}</h3>
                          <p>{s.body}</p>
                        </div>
                      ))}
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={accepted}
                          disabled={accepted}
                          onChange={(e) =>
                            e.target.checked && run(() => accept(kind, doc))
                          }
                        />
                        [필수] 내용을 확인하고 동의합니다.
                      </label>
                    </details>
                  ),
              )}
            </div>
            {p && (
              <>
                <div className="form-grid">
                  {[
                    ["nickname", "닉네임", 32],
                    ["name", "가게 이름", 100],
                    ["city", "지역", 60],
                    ["address", "가게 주소", 200],
                  ].map(([key, label, max]: any) => (
                    <label key={key}>
                      {label}
                      <input
                        value={(d as any)[key] || ""}
                        maxLength={max}
                        onChange={(e) => setD({ ...d, [key]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <div className="form-footer">
                  <small aria-live="polite">
                    {saving ? "저장 중…" : saved}
                  </small>
                  <button
                    className="primary"
                    disabled={
                      !b ||
                      saving || finishing ||
                      !d.nickname?.trim() ||
                      !d.name?.trim() ||
                      !d.city?.trim() ||
                      !d.address?.trim()
                    }
                    onClick={() => {
                      if (finishingRef.current) return;
                      finishingRef.current = true; setFinishing(true);
                      run(async () => {
                        try {
                          await finishRegistration({
                        accountId: user.id,
                            save,
                            complete: () => request<User>("/onboarding/complete", "POST", { revision: revisionRef.current }),
                            loadUser: () => request<User>("/me"),
                            onComplete,
                          });
                        } finally { finishingRef.current = false; setFinishing(false); }
                      });
                    }}
                  >
                    사업자 계정 만들기
                  </button>
                </div>
              </>
            )}
          </>
        )}
        </fieldset>
        {finishing && <p role="status">계정을 만들고 있습니다…</p>}
      </div>
    </div>
  );
}
function ShopEditor({ shop, accountId, onClose, onSaved, run }: any) {
  const request = useRef(createAccountRequest(accountId)).current;
  const [discarding, setDiscarding] = useState(false);
  const dialogRef=useDialogFocus(!discarding,()=>close());
  const discardRef=useDialogFocus(discarding,()=>setDiscarding(false));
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
  const [working, setWorking] = useState(false);
  const [copyLanguage, setCopyLanguage] = useState("Ko");
  const [current, setCurrent] = useState<Shop | null>(shop);
  const [changed, setChanged] = useState(false);
  const editVersion = useRef(0);
  const savedVersion = useRef(0);
  const change = (k: string, v: any) => {
    editVersion.current++;
    setF(previous => ({ ...previous, [k]: v }));
    setChanged(true);
  };
  const close = () => {
    if (working) return;
    if (changed) setDiscarding(true);
    else onClose();
  };
  const perform = async (fn: () => Promise<void>) => {
    setWorking(true);
    try {
      await fn();
    } finally {
      setWorking(false);
    }
  };
  const upload = async (file?: File) => {
    if (!file) return;
    const data = await preparePhoto(file);
    const r = await request("/business/photos", "POST", { data });
    change("photoId", r.photoId);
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
    setChanged(editVersion.current !== capturedVersion);
    return s;
  };
  return (
    <div className="scrim">
      <section
        ref={dialogRef}
        className="modal editor"
        role="dialog"
        aria-modal="true"
        aria-label="가게 정보"
        inert={discarding || undefined}
      >
        <div className="modal-heading">
          <div>

            <h2>{shop ? "가게 정보 관리" : "새 가게 등록"}</h2>
          </div>
          <button
            className="icon"
            aria-label="가게 편집 닫기"
            disabled={working}
            onClick={close}
          >
            <X />
          </button>
        </div>
        {current && (
          <div className="notice">
            {statusText[current.status]}
            {current.review_note && " · " + current.review_note}
            {current.status === "approved" &&
              " · 정보를 수정하면 다시 심사합니다."}
            {current.status === "paused" && " · 중지 사유를 확인하고 내용을 수정한 뒤 다시 심사를 요청해 주세요."}
          </div>
        )}
        <div className="editor-layout">
          <div>
            <div className="photo-preview">
              {f.photoId ? (
                <img alt="등록할 간판 사진" src={"/api/v1/media/" + f.photoId} />
              ) : (
                <>
                  <Store size={42} />
                  <p>가게 간판이 잘 보이는 사진</p>
                </>
              )}
            </div>
            <label className="upload">
              <Upload size={17} />
              {working ? "처리 중…" : "간판 사진 선택"}
              <input
                type="file"
                accept="image/jpeg,image/png"
                disabled={working}
                onChange={(e) =>
                  run(() => perform(() => upload(e.target.files?.[0])))
                }
              />
            </label>
            <small>JPG·PNG, 최대 6MB</small>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={f.rightsConfirmed}
                onChange={(e) => change("rightsConfirmed", e.target.checked)}
              />
              사진을 게시할 권한을 가지고 있습니다.
            </label>
          </div>
          <div className="form-grid">
            <h3 className="form-section">기본 정보</h3>
            <label>
              가게 이름
              <input
                maxLength={100}
                value={f.name}
                onChange={(e) => change("name", e.target.value)}
              />
            </label>
            <label>
              지역
              <input
                maxLength={60}
                value={f.city}
                onChange={(e) => change("city", e.target.value)}
              />
            </label>
            <label className="full">
              가게 주소
              <input
                maxLength={200}
                value={f.address}
                onChange={(e) => change("address", e.target.value)}
              />
            </label>
            <label>
              영업시간
              <input
                maxLength={200}
                value={f.hours}
                onChange={(e) => change("hours", e.target.value)}
                placeholder="예: 매일 11:00–21:00"
              />
            </label>
            <h3 className="form-section">간판 정보</h3>
            <label className="full">사진 속 한글 전체 문구
              <textarea rows={2} maxLength={160} value={f.signText} onChange={e => change("signText", e.target.value)} />
            </label>
            <label>간판 뜻 · English<input maxLength={240} value={f.signMeaningEn} onChange={e=>change("signMeaningEn",e.target.value)} /></label>
            <label>간판 뜻 · 日本語<input maxLength={240} value={f.signMeaningJa} onChange={e=>change("signMeaningJa",e.target.value)} /></label>
            <div className="copy-language">
              <h3 className="form-section">가게 소개</h3>
              <p>심사 요청 전 세 언어의 소개를 작성해 주세요.</p>
              <div className="segments" aria-label="소개 언어">
                {[["Ko", "한국어"], ["En", "English"], ["Ja", "日本語"]].map(([id, label]) => <button key={id} type="button" aria-pressed={copyLanguage === id} className={copyLanguage === id ? "selected" : ""} onClick={() => setCopyLanguage(id)}>{label}</button>)}
              </div>
            </div>
            <label className="full">판매 상품·서비스 한 줄
              <input maxLength={120} value={(f as any)["offerings" + copyLanguage]} onChange={e => change("offerings" + copyLanguage, e.target.value)} />
            </label>
            <label className="full">가게 소개
              <textarea rows={4} maxLength={800} value={(f as any)["description" + copyLanguage]} onChange={e => change("description" + copyLanguage, e.target.value)} />
            </label>
            <MenuEditor items={f.menuItems} onChange={v=>change("menuItems",v)} disabled={working}/>
            <label className="full">
              웹사이트 (선택)
              <input
                type="url"
                value={f.website}
                maxLength={500}
                onChange={(e) => change("website", e.target.value)}
                placeholder="https://"
              />
            </label>
          </div>
        </div>
        {missing.length>0&&<details className="publication-check" open><summary>심사 전 확인할 항목 · {missing.length}</summary><ul>{missing.map(label=><li key={label}>{label}</li>)}</ul></details>}
        <footer className="form-footer">
          <button className="secondary" disabled={working} onClick={close}>
            닫기
          </button>
          <div>
            <button
              className="secondary"
              disabled={working || missing.includes("메뉴 이름·가격")}
              onClick={() =>
                run(() =>
                  perform(async () => {
                    await save();
                    await onSaved();
              if (editVersion.current === savedVersion.current) onClose();
                  }),
                )
              }
            >
              임시 저장
            </button>
            <button
              className="primary"
              disabled={working || missing.length>0 || (!!current && !changed && ["approved","pending","paused"].includes(current.status))}
              onClick={() =>
                run(() =>
                  perform(async () => {
                    const s = await save();
                    if (editVersion.current !== savedVersion.current) throw new ApiError("unsaved_changes",409);
                    if (!["draft","rejected"].includes(s.status)) throw new ApiError("publication_unchanged",409);
                    const submitted = await request<Shop>(
                      "/business/shops/" + s.id + "/submit",
                      "POST",
                    );
                    setCurrent(submitted);setF(previous=>({...previous,revision:submitted.revision}));
                    await onSaved();
              if (editVersion.current === savedVersion.current) onClose();
                  }),
                )
              }
            >
              심사 요청
            </button>
          </div>
        </footer>
      </section>
      {discarding && <div className="scrim confirmation">
        <section ref={discardRef} className="modal compact" role="alertdialog" aria-modal="true" aria-labelledby="discard-title" aria-describedby="discard-description">
          <h2 id="discard-title">저장하지 않고 닫을까요?</h2>
          <p id="discard-description">저장하지 않은 변경 내용이 사라집니다.</p>
          <footer className="form-footer">
            <button className="secondary" onClick={()=>setDiscarding(false)}>계속 편집</button>
            <button className="primary" onClick={onClose}>변경 내용 버리기</button>
          </footer>
        </section>
      </div>}
    </div>
  );
}
function SettingsPanel({
  user,
  setUser,
  theme,
  setTheme,
  showTerms,
  run,
}: any) {
  const request = useRef(createAccountRequest(user.id)).current;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteRef = useDialogFocus(deleteOpen, () => { if (!deleting) setDeleteOpen(false); });
  const [nick, setNick] = useState(user.nickname);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voice, setVoice] = useState(localStorage.getItem("ttsVoice") || "");
  const [rate, setRate] = useState(
    Number(localStorage.getItem("ttsRate") || 1),
  );
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const load = () =>
      setVoices(
        speechSynthesis.getVoices().filter((v) => /^ko[-_]/i.test(v.lang)),
      );
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", load);
      speechSynthesis.cancel();
    };
  }, []);
  return (
    <div className="settings-stack">
      <section className="panel compact">
        <h2>사업자 계정</h2>
        <p>{user.email} · 한국어</p>
        <label>
          닉네임
          <input
            value={nick}
            maxLength={32}
            disabled={savingProfile}
            onChange={(e) => { setNick(e.target.value); setProfileSaved(false); }}
          />
        </label>
        <button
          className="secondary"
          disabled={savingProfile || !nick.trim() || nick.trim() === user.nickname}
          onClick={() =>
            run(async () => {
              setSavingProfile(true);
              setProfileSaved(false);
              try {
                const updated = await request<User>("/me", "PUT", {
                  nickname: nick.trim(),
                  languagePreference: "ko",
                  profileRevision: user.profileRevision,
                });
                setUser(updated);
                setNick(updated.nickname);
                setProfileSaved(true);
              } finally { setSavingProfile(false); }
            })
          }
        >
          {savingProfile ? "저장 중…" : "계정 정보 저장"}
        </button>
        {profileSaved && <p role="status">변경 내용을 저장했습니다.</p>}
      </section>
      <section className="panel compact">
        <h2>화면 테마</h2>
        <div className="segments">
          {[
            ["system", "시스템 설정"],
            ["light", "라이트"],
            ["dark", "다크"],
          ].map(([id, label]) => (
            <button
              aria-pressed={theme === id}
              className={theme === id ? "selected" : ""}
              key={id}
              onClick={() => setTheme(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="panel compact">
        <h2>한국어 발음</h2>
        <p>이 브라우저에서 사용할 수 있는 한국어 음성입니다.</p>
        <label>
          음성
          <select
            value={voice}
            onChange={(e) => {
              setVoice(e.target.value);
              localStorage.setItem("ttsVoice", e.target.value);
            }}
          >
            <option value="">기본 한국어 음성</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} · {v.localService ? "기기 음성" : "온라인 음성"}
              </option>
            ))}
          </select>
        </label>
        <label>
          읽기 속도
          <select
            value={rate}
            onChange={(e) => {
              setRate(Number(e.target.value));
              localStorage.setItem("ttsRate", e.target.value);
            }}
          >
            <option value={0.8}>느리게</option>
            <option value={1}>보통</option>
          </select>
        </label>
        <button
          className="secondary icon-label"
          disabled={!voices.length}
          onClick={() => {
            speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(
              "안녕하세요. 한국 간판을 함께 읽어 볼까요?",
            );
            u.lang = "ko-KR";
            u.rate = rate;
            u.voice = voices.find((v) => v.voiceURI === voice) || voices[0];
            speechSynthesis.speak(u);
          }}
        >
          <Volume2 size={18} />
          미리 듣기
        </button>
        {!voices.length && (
          <p>
            한국어 음성이 없습니다. 운영체제의 음성 설정에서 한국어 음성을
            설치해 주세요.
          </p>
        )}
      </section>
      <section className="panel compact">
        <h2>약관 및 개인정보</h2>
        <button className="setting-link" onClick={() => showTerms("privacy")}>
          개인정보 수집·이용 안내
          <ChevronRight size={18} />
        </button>
        <button className="setting-link" onClick={() => showTerms("business")}>
          사업자 이용약관
          <ChevronRight size={18} />
        </button>
        <a className="setting-link" href="mailto:owner@example.invalid">
          문의하기
          <ExternalLink size={17} />
        </a>
        <button
          className="setting-link"
          onClick={() =>
            run(async () => {
              await request("/auth/logout", "POST", { all: true });
              setUser(null);
            })
          }
        >
          모든 기기에서 로그아웃
          <LogOut size={17} />
        </button>
        <button
          className="text-button danger"
          onClick={() => setDeleteOpen(true)}
        >
          계정 삭제
        </button>
      </section>
      {deleteOpen && <div className="scrim confirmation">
        <section ref={deleteRef} className="modal compact" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description">
          <h2 id="delete-title">계정을 삭제할까요?</h2>
          <p id="delete-description">계정과 가게, 학습 기록이 삭제됩니다. 이 작업은 되돌릴 수 없습니다.</p>
          <footer className="form-footer">
            <button className="secondary" disabled={deleting} onClick={()=>setDeleteOpen(false)}>취소</button>
            <button className="primary danger" disabled={deleting} onClick={()=>run(async()=>{
              setDeleting(true);
              try { await request("/me", "DELETE", { confirmation: "DELETE" }); setUser(null); }
              finally { setDeleting(false); }
            })}>계정 삭제</button>
          </footer>
        </section>
      </div>}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).has("guide")||new URLSearchParams(location.search).has("learn")?<PublicGuide/>:<App />);
