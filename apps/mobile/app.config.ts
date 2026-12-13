const dev = process.env.SIGN_RELEASE !== "1";
const cloudTest = process.env.SIGN_CLOUD_TEST === "1";
const cloudBuild = require("../../config/cloud-test.json");
if (cloudTest) require("../../scripts/cloud-test-policy.cjs").assertCloudTest(process.env);
if (!dev) {
 const { validateRelease } = require("../../scripts/release-policy.cjs");
 const { checkPublicContent } = require("../../scripts/check-public-content.cjs");
 const failures = validateRelease(process.env, require("../../content/nationwide/manifest.json"));
 failures.push(...checkPublicContent());
 if (failures.length) throw new Error("Release blocked: " + failures.join("; "));
}

export default {
  expo: {
    name: cloudTest ? "Sign Korean Test" : "Sign Korean",
    slug: "sign-korean",
    platforms:["android"],
    version: cloudTest ? `${cloudBuild.version}-cloud` : "0.4.0",
    orientation: "portrait",
    userInterfaceStyle: "automatic",
    scheme: "signkorean",
    icon: "./assets/icon.png",
    ios: {
      bundleIdentifier: "dev.signkorean.mobile",
      supportsTablet: true,
      usesAppleSignIn: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        ...(dev && !cloudTest
          ? {
              NSAppTransportSecurity: {
                NSAllowsLocalNetworking: true,
                NSExceptionDomains: {
                  localhost: { NSExceptionAllowsInsecureHTTPLoads: true },
                  "127.0.0.1": { NSExceptionAllowsInsecureHTTPLoads: true },
                },
              },
            }
          : {}),
      },
    },
    android: {
      package: cloudTest ? cloudBuild.androidApplicationId : "dev.signkorean.mobile",
      versionCode: cloudTest ? cloudBuild.versionCode : 40,
      permissions: [],
      blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"],
      adaptiveIcon: {
        foregroundImage: "./assets/android-icon-foreground.png",
        backgroundColor: "#222428",
        monochromeImage: "./assets/android-icon-monochrome.png",
      },
    },
    plugins: [
      ["expo-secure-store", { configureAndroidBackup: true }],
      [
        "expo-image-picker",
        {
          photosPermission:
            "Choose a sign photo to introduce your shop. / 가게 간판 사진을 선택합니다.",
          cameraPermission: false,
          microphonePermission: false,
        },
      ],
      "expo-localization",
      "expo-apple-authentication",
      [
        "expo-build-properties",
        {
          android: { usesCleartextTraffic: dev && !cloudTest },
          ios: {
            deploymentTarget: "15.1",
            extraPods: [
              { name: "GoogleUtilities", modular_headers: true },
              { name: "RecaptchaInterop", modular_headers: true },
            ],
          },
        },
      ],
      ...(process.env.EXPO_PUBLIC_GOOGLE_IOS_SCHEME
        ? [
            [
              "react-native-nitro-google-signin",
              { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_SCHEME },
            ],
          ]
        : []),
    ],
    extra: { developerToolsEnabled: dev, qaEnabled: dev && !cloudTest && process.env.EXPO_PUBLIC_QA_ENABLED === "1", cloudTest },
  },
};
