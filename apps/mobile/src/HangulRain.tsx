import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useColors } from "./ui";

// Sparse, fixed lanes keep the motion calm and avoid layout work on every frame.
const letters = [
  { text: "한", x: 7, phase: .23, size: 42, opacity: .26, duration: 17000, tilt: -8 },
  { text: "글", x: 32, phase: .63, size: 54, opacity: .62, duration: 19000, tilt: 5 },
  { text: "간", x: 68, phase: .34, size: 48, opacity: .42, duration: 18000, tilt: -5 },
  { text: "판", x: 83, phase: .79, size: 34, opacity: .21, duration: 15000, tilt: 8 },
  { text: "길", x: 50, phase: .12, size: 30, opacity: .18, duration: 21000, tilt: -4 },
  { text: "밥", x: 13, phase: .83, size: 28, opacity: .16, duration: 20000, tilt: 7 },
  { text: "집", x: 56, phase: .88, size: 36, opacity: .25, duration: 16500, tilt: -8 },
  { text: "가", x: 37, phase: .07, size: 32, opacity: .24, duration: 15500, tilt: 4 },
  { text: "나", x: 82, phase: .02, size: 26, opacity: .16, duration: 22000, tilt: 6 },
];

function Letter({ letter, height, moving, color }: { letter: typeof letters[number]; height: number; moving: boolean; color?: string }) {
  const colors = useColors();
  const progress = useRef(new Animated.Value(letter.phase)).current;
  useEffect(() => {
    if (!moving) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: letter.duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false }),
      Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: true, isInteraction: false }),
    ]), { resetBeforeIteration: false });
    animation.start();
    return () => animation.stop();
  }, [height, letter, moving, progress]);
  return <Animated.Text allowFontScaling={false} style={{
    position: "absolute", left: `${letter.x}%`, top: 0, color: color || colors.ink,
    fontSize: letter.size, lineHeight: letter.size * 1.3, fontWeight: "500", includeFontPadding: false,
    opacity: progress.interpolate({ inputRange: [0, .15, .75, 1], outputRange: [0, letter.opacity, letter.opacity, 0] }),
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-65, height + 10] }) },
      { rotate: `${letter.tilt}deg` },
    ],
  }}>{letter.text}</Animated.Text>;
}

export function HangulRain({ height = 220, tone = "ink" }: { height?: number; tone?: "ink" | "brand" }) {
  const colors = useColors();
  const [reduceMotion, setReduceMotion] = useState(true);
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    const app = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  return <View testID="welcome-hangul" pointerEvents="none" accessible={false} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height, overflow: "hidden" }}>
    {letters.map((letter, index) => <Letter key={letter.text} letter={letter} height={height} moving={active && !reduceMotion}
      color={tone === "brand" ? index % 3 === 0 ? colors.coral : colors.accent : undefined} />)}
    <LinearGradient colors={[colors.bg, `${colors.bg}00`, `${colors.bg}00`, colors.bg]} locations={[0, .18, .82, 1]} style={StyleSheet.absoluteFill} />
  </View>;
}
