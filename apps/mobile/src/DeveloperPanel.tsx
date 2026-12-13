import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import type { User } from "../../../packages/domain";
import { ApiError, acceptSession, request } from "./api";
import { googleSession, type SessionPair } from "./google-auth";
import { GoogleLoginButton } from "./GoogleLoginButton";
import { Button, Card, IconButton, Page, Row, Txt } from "./ui";

export function DeveloperPanel({ user, onClose, onVerified, onReset, registerClose }: {
  user: User; onClose: () => void; onVerified: (u: User) => void;
  onReset: (pair: SessionPair, destination: "onboarding" | "login") => Promise<void>;
  registerClose: (close: () => void) => void;
}) {
  const [config, setConfig] = useState<{ enabled: boolean; shops?: number; photos?: number; reauthenticateAfter?: number } | null>(null);
  const [agreed, setAgreed] = useState(false), [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [destination, setDestination] = useState<"onboarding" | "login">("onboarding");
  const operation = useRef(false);
  const close = () => { if (!operation.current) onClose(); };
  useEffect(() => { registerClose(close); return () => registerClose(() => {}); }, [onClose]);
  const load = async () => {
    const value = await request("/developer/config");
    setConfig(value); setVerified((value.reauthenticateAfter || 0) > Date.now() + 5000);
  };
  useEffect(() => { load().catch(() => setError("개발자 설정을 불러오지 못했습니다.")); }, []);
  useEffect(() => {
    if (!config?.reauthenticateAfter) return;
    const timer = setTimeout(() => setVerified(false), Math.max(0, config.reauthenticateAfter - Date.now() - 5000));
    return () => clearTimeout(timer);
  }, [config?.reauthenticateAfter]);
  const perform = async (action: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true; setBusy(true); setError("");
    try { await action(); }
    catch (e) {
      const code = e instanceof ApiError ? e.code : "network";
      if (code === "reauthentication_required") setVerified(false);
      setError(code === "wrong_developer_account" ? "현재 앱과 같은 Google 계정으로 확인해 주세요." : code === "developer_forbidden" ? "이 계정에는 개발자 권한이 없습니다." : code === "reauthentication_required" ? "Google 계정을 다시 확인해 주세요." : code === "reset_conflict" ? "계정 상태가 바뀌었습니다. 화면을 닫고 다시 열어 주세요." : "처리하지 못했습니다. 연결 상태를 확인해 주세요. 초기화 도중 연결이 끊겼다면 다시 로그인해 가입 상태를 확인하세요.");
    } finally { operation.current = false; setBusy(false); }
  };
  return <Page title="개발자 모드" headerAction={<IconButton name="close" label="개발자 모드 닫기" onPress={close} />}>
    <Txt size={14} muted>{user.email}</Txt>
    {!config ? <><ActivityIndicator />{!!error && <Button title="다시 불러오기" kind="secondary" onPress={() => perform(load)} />}</> : !config.enabled ? <Txt>허용된 개발 계정에서만 사용할 수 있습니다.</Txt> : <>
      <Card>
        <Txt size={18} bold>테스트 계정 초기화</Txt>
        <Txt size={15}>Google 로그인 연결은 유지하고 가입 전 상태로 돌아갑니다. 학습자·사업자 가입을 반복해서 테스트할 수 있습니다.</Txt>
        <View style={{ gap: 6 }}>
          <Txt size={14}>삭제: 가게 {config.shops || 0}개 · 업로드 사진 {config.photos || 0}개</Txt>
          <Txt size={14}>삭제: 닉네임 · 학습 기록 · 저장한 가게 · 작성한 후기 · 약관 동의 · 가입 초안</Txt>
          <Txt size={14}>다른 기기의 로그인도 해제됩니다. 삭제한 데이터는 복구할 수 없습니다.</Txt>
        </View>
      </Card>
      <Card>
        <Txt bold>초기화 후 시작 화면</Txt>
        <Row choice="radio" title="계정 유형 선택부터" subtitle="Google 로그인은 유지하고 가입을 다시 진행합니다." selected={destination === "onboarding"} disabled={busy} onPress={() => setDestination("onboarding")} />
        <Row choice="radio" title="로그인 화면부터" subtitle="언어 선택과 Google 로그인부터 테스트합니다." selected={destination === "login"} disabled={busy} onPress={() => setDestination("login")} />
      </Card>
      {!verified && <Txt size={14} muted>초기화하려면 현재 앱과 같은 Google 계정으로 다시 확인해 주세요.</Txt>}
      {!verified && <GoogleLoginButton title="Google로 계속하기" onPress={() => perform(async () => {
        const pair = await googleSession();
        if (!pair) return;
        if (pair.user.id !== user.id) {
          await request("/auth/logout", "POST", { all: false }, false, { Authorization: "Bearer " + pair.accessToken }).catch(() => {});
          throw new ApiError("wrong_developer_account");
        }
        const updated = await acceptSession(pair); onVerified(updated); await load();
      })} />}
      {verified && <Txt size={13} muted>Google 계정 확인 완료</Txt>}
      <Row choice="checkbox" title="위 데이터를 삭제하고 가입을 다시 시작하겠습니다." selected={agreed} disabled={busy} onPress={() => setAgreed(v => !v)} />
      <Button title={busy ? "처리 중…" : "계정 초기화"} kind="danger" disabled={busy || !agreed || !verified} onPress={() => perform(async () => {
        const pair = await request<SessionPair>("/developer/reset", "POST", { accountId: user.id, profileRevision: user.profileRevision, confirmation: "RESET_MY_TEST_ACCOUNT" }, false);
        await onReset(pair, destination);
      })} />
    </>}
    {!!error && <Txt size={14}>{error}</Txt>}
  </Page>;
}
