import React, {useState} from "react";
import {Pressable,View} from "react-native";
import {calendarWeeks,dayKey,type Study,type Language} from "../../../packages/domain";
import {Dialog,Txt,useColors} from "./ui";
import {tr} from "./i18n";
import {activityColors} from "./activity-colors";
export function Calendar({
  month,
  study,
  lang,
}: {
  month: Date;
  study: Study;
  lang: Language;
}) {
  const c = useColors();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const dateLabel = (key:string) => new Date(key+"T12:00:00").toLocaleDateString(lang === "ja" ? "ja-JP" : lang === "ko" ? "ko-KR" : "en-US", {year:"numeric",month:"long",day:"numeric",weekday:"short"});
  const countLabel = (count:number) => lang === "ja" ? `学習回数：${count}回` : lang === "ko" ? `학습 횟수: ${count}회` : `${count} practice ${count === 1 ? "attempt" : "attempts"}`;
  const weeks = calendarWeeks(month);
  const weekdays = lang === "ja" ? ["日", "月", "火", "水", "木", "金", "土"] : lang === "ko" ? ["일", "월", "화", "수", "목", "금", "토"] : ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <><View style={{ gap: 5 }}>
      <View style={{ flexDirection: "row", gap: 5 }}>
        {weekdays.map((name, i) => <Txt key={i} size={12} muted style={{ flex: 1, textAlign: "center" }}>{name}</Txt>)}
      </View>
      {weeks.map((week, row) => <View key={row} style={{ flexDirection: "row", gap: 5 }}>
      {week.map((date, i) => {
        if (!date) return <View key={i} style={{ flex: 1, aspectRatio: 1, borderWidth: 1, borderColor: "transparent" }} />;
        const day = date.getDate();
        const key = dayKey(date);
        const count = study.daily[key]?.studied || 0;
        const tone = activityColors(count, c.panel, c.success);
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityLabel={dateLabel(key) + ", " + countLabel(count)}
            onPress={() => setSelectedDay(key)}
            style={({pressed})=>({
              opacity: pressed ? 0.65 : 1,
              flex: 1,
              aspectRatio: 1,
              backgroundColor: count ? tone.background : c.soft,
              borderRadius: 6,
              borderWidth: 1,
              borderColor: key === dayKey() ? c.accent : "transparent",
              alignItems: "center",
              justifyContent: "center",
            })}
          >
            <Txt size={13} style={{ color: count ? tone.foreground : c.muted }}>
              {day}
            </Txt>
          </Pressable>
        );
      })}</View>)}
    </View>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"flex-end",gap:5,marginTop:14}}>
      <Txt size={12} muted>{lang === "ja" ? "少" : lang === "ko" ? "적음" : "Less"}</Txt>
      {[0,1,3,6,10].map(n => <View key={n} style={{width:12,height:12,borderRadius:3,backgroundColor:n ? activityColors(n,c.panel,c.success).background : c.soft}} />)}
      <Txt size={12} muted>{lang === "ja" ? "多" : lang === "ko" ? "많음" : "More"}</Txt>
    </View>
    <Dialog visible={!!selectedDay} title={selectedDay ? dateLabel(selectedDay) : ""} message={countLabel(study.daily[selectedDay || ""]?.studied || 0)} onDismiss={() => setSelectedDay(null)} actions={[{ title: tr(lang, "close"), onPress: () => setSelectedDay(null) }]} />
    </>
  );
}
export function Bars({ daily }: { daily: { date: string; count: number }[] }) {
  const c = useColors();
  const points = daily;
  const max = Math.max(1, ...points.map(x=>x.count));
  if (points.every(p => p.count === 0)) return <View style={{ minHeight: 96, justifyContent: "center" }}><Txt size={14} muted>아직 집계된 활동이 없습니다.</Txt></View>;
  return <View style={{gap:10}}>
    <Txt size={12} muted>최근 30일 · 전체 활동</Txt>
    <View style={{height:110,flexDirection:"row",alignItems:"flex-end",gap:3}}>
      {points.map(p=><View key={p.date} accessible accessibilityLabel={`${p.date} 활동 ${p.count}회`} style={{flex:1,height:Math.max(3,p.count/max*100),borderRadius:3,backgroundColor:p.count?c.accent:c.border}}/>)}
    </View>
    <View style={{flexDirection:"row",justifyContent:"space-between"}}><Txt size={12} muted>{points[0].date.slice(5).replace("-",".")}</Txt><Txt size={12} muted>일 최대 {Math.max(...points.map(x=>x.count))}회 · 오늘</Txt></View>
  </View>;
}
