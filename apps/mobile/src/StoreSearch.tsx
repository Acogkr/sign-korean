import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, request } from "./api";
import { Button, IconButton, Page, Row, Txt, useColors } from "./ui";
import { Field } from "./ui";

type Place = { id: string; name: string; city: string; address: string; wordId: string; url: string };
export function StoreSearch({ onSelect }: { onSelect: (place: Place) => void }) {
  const c = useColors();
  const [enabled, setEnabled] = useState<boolean | null>(null), [open, setOpen] = useState(false);
  const [query, setQuery] = useState(""), [places, setPlaces] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false), [searched, setSearched] = useState(false), [error, setError] = useState("");
  const [page, setPage] = useState(0), [hasMore, setHasMore] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    let active = true;
    request("/places/config").then(v => { if (active) setEnabled(v.enabled); }).catch(() => { if (active) setEnabled(null); });
    return () => { active = false; generation.current++; };
  }, []);
  const close = () => { generation.current++; setBusy(false); setOpen(false); };
  const search = async (next = 1) => {
    const current = ++generation.current;
    setBusy(true); setError("");
    try {
      const r = await request(`/places/search?query=${encodeURIComponent(query.trim())}&page=${next}`);
      if (current !== generation.current) return;
      setPlaces(previous => next === 1 ? r.places : [...previous, ...r.places]); setPage(next); setHasMore(r.hasMore); setSearched(true);
    } catch (e) {
      if (current !== generation.current) return;
      setError(e instanceof ApiError && e.code === "place_search_unavailable" ? "가게 검색을 아직 사용할 수 없습니다. 주소를 직접 입력해 주세요." : e instanceof ApiError && e.code === "rate_limited" ? "검색 요청이 많습니다. 잠시 후 다시 시도해 주세요." : "검색하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally { if (current === generation.current) setBusy(false); }
  };
  return <View style={{ gap: 8 }}>
    {enabled === true && <Button title="가게 검색" icon="search" kind="secondary" onPress={() => setOpen(true)} />}
    <Modal visible={open} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Page title="가게 찾기" headerAction={<IconButton name="close" label="검색 닫기" onPress={close} />}>
          <Field label="가게 이름 또는 주소" placeholder="예: 평택 ○○식당" value={query} maxLength={80} autoFocus onChangeText={value => {
            generation.current++; setQuery(value); setBusy(false); setPlaces([]); setSearched(false); setHasMore(false); setError("");
          }} returnKeyType="search" onSubmitEditing={() => { if (query.trim().length >= 2 && !busy) search(); }} />
          <Button title="검색" disabled={busy || query.trim().length < 2} onPress={() => search()} />
          {busy && <ActivityIndicator accessibilityLabel="검색 중" />}
          {!!error && <Txt size={14}>{error}</Txt>}
          {searched && !places.length && <Txt size={14} muted>검색 결과가 없습니다. 지역과 가게 이름을 함께 입력해 보세요.</Txt>}
          {places.map(place => <View key={place.id} style={{ borderBottomWidth: 1, borderBottomColor: c.border }}>
            <Row title={place.name} subtitle={place.address} label={`${place.name}, ${place.address}, 이 가게 선택`} onPress={() => { onSelect(place); close(); }} />
            <Button title="카카오맵에서 확인" kind="text" onPress={() => Linking.openURL(place.url).catch(() => setError("지도를 열지 못했습니다."))} />
          </View>)}
          {hasMore && <Button title="더 보기" kind="secondary" disabled={busy} onPress={() => search(page + 1)} />}
          {searched && <Txt size={12} muted>장소 정보 제공: 카카오맵</Txt>}
          <Button title="직접 입력하기" kind="text" onPress={close} />
        </Page>
      </SafeAreaView>
    </Modal>
  </View>;
}
