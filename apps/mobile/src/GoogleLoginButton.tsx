import React, { useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { useFonts } from "expo-font";

// Official, unmodified Google neutral asset. Keep provider branding independent
// of the app's palette. Source and dimensions: assets/google/SOURCE.md.
export function GoogleLoginButton({ title, onPress }: {
  title: string;
  onPress: () => Promise<unknown>;
}) {
  const [pending, setPending] = useState(false);
  const [loaded] = useFonts({ GoogleSansMedium: require("../assets/google/GoogleSans-Medium.ttf") });
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={title}
    accessibilityState={{ disabled: pending || !loaded, busy: pending }}
    testID="google-signin"
    disabled={pending || !loaded}
    onPress={async () => { setPending(true); try { await onPress(); } finally { setPending(false); } }}
    style={({ pressed }) => ({ minHeight: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
  >
    <View style={{ minHeight: 40, maxWidth: "100%", flexDirection: "row", alignItems: "center", borderRadius: 4, paddingLeft: 2, paddingRight: 12, backgroundColor: "#F2F2F2" }}>
      <Image source={require("../assets/google/google-neutral-icon.png")} style={{ width: 40, height: 40 }} />
      {pending || !loaded ? <ActivityIndicator color="#1F1F1F" style={{ marginHorizontal: 24 }} /> :
        <Text style={{ fontFamily: "GoogleSansMedium", fontSize: 14, lineHeight: 20, color: "#1F1F1F", includeFontPadding: false, flexShrink: 1 }}>{title}</Text>}
    </View>
  </Pressable>;
}
