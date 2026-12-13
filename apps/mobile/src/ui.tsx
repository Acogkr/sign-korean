import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
  TextInputProps,
  useWindowDimensions,
  Modal,
  Keyboard,
  Platform,
} from "react-native";
import Svg, { Path, Circle, Rect } from "react-native-svg";
import { House, RotateCcw, ChartNoAxesColumn, Map, Settings, Volume2, X, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Check, Plus, Search, Store, Eye, Sun, Moon, UserRound, Globe, Upload, Heart, LogOut, BookOpen, ArrowRight, CircleHelp, type LucideIcon } from "lucide-react-native";
export { brandLight as light, brandDark as dark } from "../../../packages/brand/theme";
import { brandLight as light, brandDark as dark } from "../../../packages/brand/theme";
export const Colors = createContext(light);
export const useColors = () => useContext(Colors);
const icons: Record<string, LucideIcon> = {
  home: House, review: RotateCcw, history: ChartNoAxesColumn, discover: Map,
  settings: Settings, speaker: Volume2, close: X, back: ChevronLeft, next: ChevronRight,
  down: ChevronDown, up: ChevronUp, check: Check, plus: Plus, search: Search, store: Store, eye: Eye, sun: Sun, moon: Moon,
  user: UserRound, globe: Globe, upload: Upload, heart: Heart, logout: LogOut,
  book: BookOpen, arrow: ArrowRight,
};
export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const c = useColors();
  const Component = icons[name] || CircleHelp;
  return <Component size={size} color={color || c.ink} strokeWidth={1.8} />;
}
export function Txt({
  children,
  size = 16,
  muted = false,
  bold = false,
  style,
  ...props
}: any) {
  const c = useColors();
  return (
    <Text
      {...props}
      style={[
        {
          fontSize: size,
          lineHeight: size * 1.5,
          color: muted ? c.muted : c.ink,
          fontWeight: bold ? "600" : "400",
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Button({
  title,
  onPress,
  kind = "primary",
  icon,
  disabled = false,
  selected,
  style,
  testID,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "text" | "danger";
  icon?: string;
  disabled?: boolean;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = useColors();
  const fg = kind === "primary" ? (c === dark ? "#142336" : "#ffffff") : kind === "danger" ? c.danger : selected ? c.accent : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: 9,
          paddingHorizontal: 18,
          paddingVertical: 12,
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "row",
          gap: 9,
          backgroundColor:
            kind === "primary"
              ? c.accent
              : kind === "secondary"
                ? selected ? c.soft : c.panel
                : "transparent",
          borderWidth: kind === "secondary" ? 1 : 0,
          borderColor: selected ? c.accent : c.border,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={20} color={fg} />}
      <Text
        style={{
          fontSize: 15,
          lineHeight: 23,
          color: fg,
          fontWeight: "600",
          includeFontPadding: false,
          flexShrink: 1,
          textAlign: "center",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function IconButton({
  name,
  label,
  onPress,
  color,
}: {
  name: string;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1,
        width: 46,
        height: 46,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Icon name={name} color={color} />
    </Pressable>
  );
}
export function Card({ children, style }: any) {
  const c = useColors();
  const inset = StyleSheet.flatten(style)?.padding;
  return (
    <View
      style={[
        {
          backgroundColor: c.panel,
          borderRadius: 10,
          paddingVertical: inset ?? 16,
          paddingHorizontal: inset ?? 16,
          borderWidth: 1,
          borderColor: c.border,
          gap: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Txt size={14} bold>
        {label}
      </Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        onFocus={event => { setFocused(true); props.onFocus?.(event); }}
        onBlur={event => { setFocused(false); props.onBlur?.(event); }}
        style={[
          {
            minHeight: 52,
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderWidth: 1,
            borderColor: c.border,
            borderRadius: 8,
            backgroundColor: c.panel,
            color: c.ink,
            fontSize: 15,
            lineHeight: 23,
            textAlignVertical: props.multiline ? "top" : "center",
          },
          props.style,
          focused && { borderColor: c.accent },
        ]}
      />
    </View>
  );
}
export function Row({ title, subtitle, value, icon, onPress, selected = false, choice, expanded, chevron=true, label, disabled=false }: any) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={choice || "button"}
      aria-checked={choice ? selected : undefined}
      accessibilityState={choice ? {checked: selected, disabled} : expanded !== undefined ? {expanded, disabled} : {disabled}}
      disabled={disabled}
      accessibilityLabel={label||[title,value].filter(Boolean).join(", ")}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: disabled ? 0.45 : pressed ? 0.65 : 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 56,
        paddingVertical: 14,
      })}
    >
      {icon && <Icon name={icon} color={c.muted} />}
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt size={15} bold={selected}>
          {title}
        </Txt>
        {subtitle && (
          <Txt size={13} muted>
            {subtitle}
          </Txt>
        )}
      </View>
      {value && <Txt size={14} muted numberOfLines={1} style={{maxWidth:"55%",textAlign:"right"}}>{value}</Txt>}
      {choice ? <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={selected ? c.accent : c.muted} strokeWidth={1.7}>
        {choice === "radio" ? <><Circle cx="12" cy="12" r="9" />{selected && <Circle cx="12" cy="12" r="4" fill={c.accent} stroke="none" />}</> : <><Rect x="3" y="3" width="18" height="18" rx="4" />{selected && <Path d="M7 12l3 3 7-7" />}</>}
      </Svg> : chevron ? <Icon name={expanded === undefined ? "next" : expanded ? "up" : "down"} size={18} color={c.muted} /> : null}
    </Pressable>
  );
}
export function RowGroup({ title, children }: any) {
  const c = useColors();
  const rows = React.Children.toArray(children).filter(Boolean);
  return <View style={{ gap: 8 }}>
    {title && <Txt size={13} muted>{title}</Txt>}
    <View style={{ borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, backgroundColor: c.panel, borderColor: c.border }}>
      {rows.map((child, index) => <View key={index} style={{ paddingVertical: React.isValidElement(child) && child.type === Txt ? 14 : 0, borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderTopColor: c.border }}>{child}</View>)}
    </View>
  </View>;
}
export function MetricCard({ label, value, caption, horizontal=false }: { label: string; value: number; caption?: string; horizontal?: boolean }) {
  const c=useColors();
  return <View style={{ flex: 1, minWidth: 0, gap: horizontal?12:4, paddingVertical: 12, paddingHorizontal: 12, flexDirection:horizontal?"row":"column",alignItems:horizontal?"center":undefined }}>
    <Txt size={14} muted style={horizontal?{flex:1,minWidth:0}:undefined}>{label}</Txt>
    <Txt size={24} bold style={{ color:c.accent, lineHeight: 32, fontVariant: ["tabular-nums"],flexShrink:0 }}>{value.toLocaleString()}</Txt>
    {caption && <Txt size={13} muted>{caption}</Txt>}
  </View>;
}
export function Dialog({ visible, title, message, actions, onDismiss }: {
  visible: boolean;
  title: string;
  message: string;
  actions: { title: string; kind?: "primary" | "secondary" | "danger"; onPress: () => void }[];
  onDismiss: () => void;
}) {
  const c = useColors();
  return <Modal transparent visible={visible} animationType="fade" onRequestClose={onDismiss}>
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: "#11131880" }}>
      <View accessibilityViewIsModal style={{ width: "100%", maxWidth: 420, maxHeight: "85%", borderRadius: 10, backgroundColor: c.panel, borderWidth: 1, borderColor: c.border, overflow: "hidden" }}>
        <ScrollView contentContainerStyle={{ padding: 22, gap: 16 }}>
          <Txt accessibilityRole="header" size={20} bold>{title}</Txt>
          <Txt size={15} muted>{message}</Txt>
          <View style={{ gap: 10, marginTop: 8 }}>{actions.map(action => <Button key={action.title} {...action} />)}</View>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
export function Page({ children, title, subtitle, headerAction }: any) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const focused = useRef<any>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const revealFocused = () => {
    if (!focused.current || !Keyboard.isVisible()) return;
    scroll.current?.getNativeScrollRef()?.measureInWindow((_x, y, _width, height) => {
      const keyboard = Keyboard.metrics();
      if (!keyboard || !focused.current) return;
      // Edge-to-edge modals may overlay the keyboard instead of resizing.
      // Give the last input room to scroll, without shrinking the page itself.
      setKeyboardInset(Platform.OS === "android" ? Math.max(0, y + height - keyboard.screenY) : 0);
      // The responder assumes a fullscreen scroll view; account for SafeArea
      // and modal origins when comparing an input with screen keyboard bounds.
      scroll.current?.scrollResponderScrollNativeHandleToKeyboard(focused.current, 20 + y, true);
    });
  };
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", revealFocused);
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardInset(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return (
    // Android activities and modals already resize for the IME. Applying another
    // height adjustment here can leave the page collapsed after the IME closes.
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <ScrollView
      ref={scroll}
      automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onFocus={event => { focused.current = event.target; revealFocused(); }}
      onBlur={() => { focused.current = null; }}
      onLayout={() => { if (focused.current) requestAnimationFrame(revealFocused); }}
      onContentSizeChange={() => { if (focused.current) requestAnimationFrame(revealFocused); }}
      contentContainerStyle={{ paddingHorizontal: width <= 360 ? 16 : 20, paddingTop: 16, paddingBottom: 32 + keyboardInset, gap: 20 }}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      {title && (
        <View style={{ gap: 5, paddingBottom: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Txt accessibilityRole="header" size={22} bold style={{ flex: 1, minWidth: 0, lineHeight: 30, letterSpacing: -0.4 }}>
              {title}
            </Txt>
            {headerAction}
          </View>
          {subtitle && (
            <Txt muted size={14}>
              {subtitle}
            </Txt>
          )}
        </View>
      )}
      {children}
    </ScrollView>
    </View>
  );
}
