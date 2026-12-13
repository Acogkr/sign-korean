import React from "react";
import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { markPath } from "../../../packages/brand/mark";
import { Txt, useColors } from "./ui";

export function Brand() {
  const colors = useColors();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }} accessible accessibilityLabel="Sign Korean">
    <Svg width={28} height={28} viewBox="0 0 40 40" fill={colors.accent} accessible={false}><Path d={markPath}/><Rect x="28" y="28" width="8" height="8" fill={colors.coral}/></Svg>
    <Txt bold size={19} style={{ letterSpacing: -0.5 }}>Sign Korean</Txt>
  </View>;
}
