import React,{useState,useRef,useEffect} from "react";
import {Alert,Animated,AppState,Image,ImageBackground,Linking,Modal,PanResponder,Pressable,ScrollView,Text,View,useWindowDimensions} from "react-native";
import {SafeAreaView,useSafeAreaInsets} from "react-native-safe-area-context";
import {LinearGradient} from "expo-linear-gradient";
import {Button,Card,Icon,IconButton,Page,Txt,useColors} from "./ui";
import {tr,type TextKey} from "./i18n";
import {copy} from "./ProductPanels";
import {realPhotos,photoLocation,type PhotoRegion} from "../assets/photos";
import {swipeIntent} from "./swipe-intent";
function SignPhoto({source,region,onLoad}:{source:any;region?:PhotoRegion;onLoad?:()=>void}) {
  const [size,setSize]=useState({width:0,height:0});
  const scale=region ? Math.min(size.width/region.width,size.height/region.height) : 1;
  return <View onLayout={e=>setSize(e.nativeEvent.layout)} style={{flex:1,minHeight:0,width:"100%",alignItems:"center",justifyContent:"center",overflow:"hidden"}}>
    {region ? <View style={{width:region.width*scale,height:region.height*scale,overflow:"hidden"}}><Image source={source} onLoad={onLoad} resizeMode="stretch" style={{width:region.sourceWidth*scale,height:region.sourceHeight*scale,marginLeft:-(region.x||0)*scale,marginTop:-(region.y||0)*scale}}/></View> : <Image source={source} onLoad={onLoad} resizeMode="contain" style={{width:"100%",height:"100%"}}/>}
  </View>;
}
export function Swipe({
  word,
  imageSource,
  onDetails,
  onImpression,
  index,
  count,
  review,
  practice,
  lang,
  revealed,
  onReveal,
  onAnswer,
  onClose,
  onSettings,
  speak,
}: any) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const t = (k: TextKey) => tr(lang, k);
  const [photoInfo, setPhotoInfo] = useState(false);
  const [loadedPhoto,setLoadedPhoto]=useState("");
  const [foreground,setForeground]=useState(AppState.currentState==="active");
  const photoKey=word.id+":"+index;
  const swipeColors = useColors();
  const photo = realPhotos[word.photo as keyof typeof realPhotos];
  const impression = useRef(onImpression);
  impression.current = onImpression;
  const pan = useRef(new Animated.ValueXY()).current;
  const answered = useRef(false);
  const animating = useRef(false);
  useEffect(() => {
    const cancel = () => { animating.current = false; pan.stopAnimation(); pan.setValue({ x: 0, y: 0 }); };
    const sub = AppState.addEventListener("change", state => { setForeground(state==="active");if (state !== "active") cancel(); });
    return () => { cancel(); sub.remove(); };
  }, [pan]);
  useEffect(() => {
    answered.current = false;
  }, [index, word.id]);
  useEffect(()=>{
    if(!foreground || photoInfo || loadedPhoto!==photoKey)return;
    const timer=setTimeout(()=>impression.current(),2000);
    return ()=>clearTimeout(timer);
  },[foreground,photoInfo,loadedPhoto,photoKey]);
  const commit = (known: boolean) => {
    if (answered.current || animating.current) return;
    answered.current = true;
    onAnswer(known);
  };
  const latest = useRef(commit);
  latest.current = commit;
  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderMove: (_, g) => { pan.setValue({ x: g.dx, y: 0 }); },
      onPanResponderRelease: (_, g) => {
        if (animating.current || answered.current) return;
        const known = swipeIntent(g.dx, g.dy);
        if (known !== null) {
          animating.current = true;
          Animated.timing(pan, {
            toValue: { x: known ? 550 : -550, y: 0 },
            duration: 160,
            useNativeDriver: true,
          }).start(({ finished }) => {
            const shouldCommit = finished && animating.current;
            animating.current = false;
            pan.setValue({ x: 0, y: 0 });
            if (shouldCommit) latest.current(known);
          });
        } else
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
      },
      onPanResponderTerminate: () => {
        animating.current = false;
        pan.stopAnimation();
        Animated.spring(pan, {
          toValue: { x: 0, y: 0 },
          useNativeDriver: true,
        }).start();
      },
    }),
  ).current;
  return (
    <View {...responder.panHandlers} style={{ flex: 1, backgroundColor: "#18231d" }}>
      {photo && <Modal visible={photoInfo} animationType="slide" onRequestClose={() => setPhotoInfo(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: swipeColors.bg }}>
          <Page title={t("photoInfo")}>
            <Txt bold size={24}>{word.ko}</Txt>
            <Txt>{photoLocation(photo, lang)}</Txt>
            <Txt>{t("photoCredit")} · {photo.author}</Txt>
            <Txt>{t("photoPublished")} · {photo.published}</Txt>
            <Txt muted>{photo.captured ? `${copy(lang,"Captured","撮影日","촬영일")} · ${photo.captured}` : t("photoCaptureUnknown")}</Txt>
            <Txt muted>{photo.commercialUseApproved ? photo.license : t("photoRightsPending")}</Txt>
            <Txt muted>{word.shopId ? copy(lang,"Photo resized for display. Sign lettering is unchanged.","表示用に写真のサイズを調整しています。看板の文字は変更していません。","사진 크기를 조정했습니다. 간판 글자는 변경하지 않았습니다.") : photo.unchanged ? copy(lang,"Original photo. Framing is adjusted on screen; lettering is unchanged.","元の写真を使用し、画面上の表示範囲のみ調整しています。文字は変更していません。","원본 사진을 사용하며 화면의 표시 범위만 조정했습니다. 글자는 변경하지 않았습니다.") : t("photoChanges")}</Txt>
            <Card><Txt>{t("photoArchive")}</Txt></Card>
            <Button title={t("photoSource")} onPress={() => Linking.openURL(photo.sourcePage).catch(() => Alert.alert(t("photoInfo"), photo.sourcePage, [{ text: t("close") }]))} />
            {photo.commercialUseApproved && <Button kind="secondary" title={copy(lang,"Photo license","写真のライセンス","사진 라이선스")} onPress={() => Linking.openURL(photo.licenseUrl).catch(() => Alert.alert(t("photoInfo"),photo.licenseUrl))}/>}
            <Button title={t("close")} kind="secondary" onPress={() => setPhotoInfo(false)} />
          </Page>
        </SafeAreaView>
      </Modal>}
      <Animated.View
        style={{
          flex: 1,
          transform: [
            { translateX: pan.x },
            {
              rotate: pan.x.interpolate({
                inputRange: [-400, 0, 400],
                outputRange: ["-6deg", "0deg", "6deg"],
              }),
            },
          ],
        }}
      >
        <ImageBackground
          source={imageSource}
          style={{ flex: 1 }}
          resizeMode="cover"
          blurRadius={18}
        >
          <LinearGradient
            colors={["#09150b99", "#07130b66", "#07130bb3", "#07130bf2"]}
            locations={[0, 0.25, 0.4, 1]}
            style={{
              flex: 1,
              paddingTop: insets.top + 10,
              paddingBottom: insets.bottom + 24,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: 12,
                height: 48,
                gap: 6,
              }}
            >
              <IconButton
                name="close"
                label={t("close")}
                onPress={onClose}
                color="white"
              />
              <Text
                style={{
                  flex: 1,
                  color: "white",
                  fontSize: 16,
                  fontWeight: "600",
                }}
              >
                {practice ? copy(lang,"Practice","自主練習","자유 연습") : t(review ? "review" : "today")}
              </Text>
              <Text
                style={{
                  color: "white",
                  fontSize: 16,
                  fontVariant: ["tabular-nums"],
                  lineHeight: 46,
                }}
              >
                {index + 1} / {count}
              </Text>
              <IconButton
                name="settings"
                label={t("settings")}
                onPress={onSettings}
                color="white"
              />
            </View>
            <SignPhoto key={photoKey} source={imageSource} region={photo?.region} onLoad={()=>setLoadedPhoto(photoKey)} />
            <View style={{ paddingHorizontal: 24, gap: 16 }}>
              {photo && <Pressable accessibilityRole="button" accessibilityLabel={t("photoInfo")} onPress={() => setPhotoInfo(true)} style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: 18 })}>
                <Text style={{ color: "white", fontSize: 13 }}>{photoLocation(photo, lang)} ⓘ</Text>
              </Pressable>}
              {word.demo && <Text style={{color:"white",fontSize:13}}>{copy(lang,"Demo business","事業者デモ","사업자 시연")}{word.city && !photo ? ` · ${word.city}` : ""}</Text>}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <ScrollView style={{ flex: 1, maxHeight: Math.min(230, height * 0.3) }} contentContainerStyle={{ gap: 6 }} nestedScrollEnabled>
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    textBreakStrategy="balanced"
                    style={{
                      color: "white",
                      fontSize: word.ko.length > 14 ? 24 : 30,
                      lineHeight: word.ko.length > 14 ? 34 : 42,
                      fontWeight: "700",
                    }}
                  >
                    {word.ko}
                  </Text>
                  {revealed && (
                    <Text style={{ color: "#f4f5ed", fontSize: 17, lineHeight: 25 }}>
                      {lang === "ja" ? word.ja : word.en}
                    </Text>
                  )}
                </ScrollView>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("listen")}
                  onPress={() => speak(word.ko)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1,
                    width: 56,
                    height: 56,
                    borderRadius: 8,
                    backgroundColor: "#ffffff18",
                    alignItems: "center",
                    justifyContent: "center",
                  })}
                >
                  <Icon name="speaker" size={27} color="white" />
                </Pressable>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              {!revealed && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("meaning")}
                  onPress={onReveal}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1,
                    alignSelf: "flex-start",
                    minHeight: 48,
                    flexShrink: 1,
                    minWidth: 0,
                    justifyContent: "center",
                    paddingVertical: 12,
                    paddingRight: width < 360 ? 8 : 20,
                  })}
                >
                  <Text style={{ color: "#e6ece8", fontSize: 15 }}>
                    {t("meaning")}
                  </Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={t("details")} onPress={onDetails} style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1, minHeight: 48, flexShrink: 1, minWidth: 0, justifyContent: "center", paddingHorizontal: width < 360 ? 8 : 12, borderRadius: 6 })}>
                <Text style={{ color: "white", fontSize: 15, fontWeight: "600" }}>{t("details")} →</Text>
              </Pressable>
              </View>
              <View style={{ flexDirection: "row", gap: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("unknown")}
                  onPress={() => commit(false)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1,
                    flex: 1, minWidth: 0,
                    minHeight: 54,
                    backgroundColor: "#ffffff12",
                    borderWidth: 1,
                    borderColor: "#ffffff45",
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 10,
                  })}
                >
                  <Text
                    style={{ color: "white", fontSize: 15, fontWeight: "600" }}
                  >
                    ← {t("unknown")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("known")}
                  onPress={() => commit(true)}
                  style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1,
                    flex: 1, minWidth: 0,
                    minHeight: 54,
                    backgroundColor: "#eef3e9",
                    borderWidth: 1,
                    borderColor: "#eef3e9",
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 10,
                  })}
                >
                  <Text
                    style={{
                      color: "#203d2d",
                      fontSize: 15,
                      fontWeight: "600",
                    }}
                  >
                    {t("known")} →
                  </Text>
                </Pressable>
              </View>
            </View>
          </LinearGradient>
        </ImageBackground>
      </Animated.View>
    </View>
  );
}
