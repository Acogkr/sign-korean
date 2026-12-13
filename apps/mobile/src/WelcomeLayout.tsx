import React, { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { HangulRain } from "./HangulRain";

export function WelcomeLayout({ header, children, languages, development }: {
  header: React.ReactNode;
  children: React.ReactNode;
  languages: React.ReactNode;
  development?: React.ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [viewportHeight, setViewportHeight] = useState(0);
  const [rainHeight, setRainHeight] = useState(220);
  const horizontalPadding = width <= 360 ? 16 : 20;
  return <ScrollView
    style={{ flex: 1 }}
    contentContainerStyle={{ flexGrow: 1 }}
    showsVerticalScrollIndicator={false}
    keyboardShouldPersistTaps="handled"
    onLayout={event => setViewportHeight(event.nativeEvent.layout.height)}
  >
    <View style={{
      flexGrow: 1,
      minHeight: viewportHeight || height - insets.top,
      paddingHorizontal: horizontalPadding,
      paddingTop: 12,
      paddingBottom: insets.bottom + 8,
    }}>
      {header}
      <View
        testID="welcome-sky"
        style={{ flex: 1, minHeight: 160 }}
        onLayout={event => setRainHeight(event.nativeEvent.layout.height)}
      >
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
          <HangulRain height={rainHeight} />
        </View>
      </View>
      <View testID="welcome-actions" style={{ gap: 12 }}>
        {children}
      </View>
      <View testID="welcome-languages" style={{ marginTop: 16 }}>
        {languages}
      </View>
    </View>
    {development && <View style={{ paddingHorizontal: horizontalPadding, paddingBottom: insets.bottom + 24 }}>
      {development}
    </View>}
  </ScrollView>;
}
