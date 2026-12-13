# Google 로그인 등록·연결 안내

확인일: 2026-10-30. React Native Android 앱 + React 사업자 웹 + Cloudflare Workers 기준이다. 과거 Python 서버, `dev.signkorean.android` 패키지와 과거 SHA-1은 현재 앱에 사용하지 않는다.

## 1. 프로젝트와 동의 화면

[Google Auth Platform](https://console.cloud.google.com/auth/overview)에서 **Sign Korean 전용 프로젝트 `sign-korean`**를 생성했다. 기존 `codex-study` 프로젝트에는 다른 앱이 있으므로 수정하지 않는다.

| 항목 | 입력값 |
|---|---|
| 앱 이름 | `Sign Korean` |
| 사용자 지원 이메일 | `owner@example.invalid` |
| 개발자 연락처 | `owner@example.invalid` |
| 대상 | 외부 사용자 / 우선 테스트 상태 |
| 승인된 도메인 | `acog.kr` |
| 앱 홈페이지 | `https://sign.acog.kr/` |
| 개인정보 안내 | `https://sign.acog.kr/privacy` |
| 이용약관 URL | 선택 사항. 전체 서비스 약관 확정 전에는 비워 둔다. 사업자 약관을 전체 서비스 약관으로 등록하지 않는다. |
| 로그인 데이터 범위 | 기본 OIDC `openid`, `email`, `profile`. Drive·Gmail·연락처 등 추가 API 권한 없음 |

테스트 사용자에 첫 검증 계정인 위 이메일을 등록한다. 앱 로고는 선택 사항이며 초기 연결에서는 생략할 수 있다. OAuth 테스트 상태 자체를 우리 서비스의 접근통제로 가정하지 않으며 외부 베타 공개 여부는 별도로 관리한다.

개인정보 안내는 앱 동의 화면과 같은 원문·버전을 사용하며 영어·일본어·한국어를 지원한다. **현재는 운영자 법적 명칭과 국외 처리 세부 정보가 미확정인 개발용 문안이다. URL 생성은 법률 검토나 공개 출시 승인을 뜻하지 않는다.** 사업자 안내는 `https://sign.acog.kr/business-terms`에서 한국어로 제공한다.

## 2. Web application 클라이언트

클라이언트 이름 예: `Sign Korean Web`. 다음 값을 **승인된 JavaScript 원본**에 등록한다.

```text
https://sign.acog.kr
http://localhost
http://localhost:8812
```

운영과 개발을 엄격히 분리할 때는 프로젝트·웹 클라이언트도 분리한다. 현재 로컬 웹은 `http://localhost:8812/`로 연다.

**승인된 리디렉션 URI는 비워 둔다.** Google Identity Services 버튼의 JavaScript 콜백으로 ID 토큰을 받아 `/api/v1/auth/web/login`에 전송한다. 이 API는 Google 리디렉션 주소가 아니다. authorization-code 교환, client secret, Firebase 설정 파일은 사용하지 않는다.

생성된 **웹 클라이언트 ID**만 연결한다. 형식은 `숫자-식별자.apps.googleusercontent.com`이며 공개 식별자다. client secret이나 다운로드한 전체 인증 JSON을 채팅에 붙이지 않는다.

## 3. Android 클라이언트

같은 프로젝트에서 패키지명과 APK 서명 SHA-1 조합별로 Android 클라이언트를 등록한다.

| 빌드 | 패키지명 | SHA-1 |
|---|---|---|
| 현재 preview APK | `dev.signkorean.mobile.preview` | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` |
| 일반 debug APK (필요할 때) | `dev.signkorean.mobile` | 위와 같은 개발 키 |
| 정식 직접 배포 APK | `dev.signkorean.mobile` | 실제 release 서명 키에서 추출. 아직 미확정 |
| Google Play 배포 | `dev.signkorean.mobile` | Play App Signing의 앱 서명 인증서. 업로드 키와 구분 |

preview 값은 `releases/presentation/sign-korean-preview-arm64.apk`를 `aapt dump badging`과 `apksigner verify --print-certs`로 직접 확인했다. SHA-256은 `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`다. 개발 키를 출시 키로 사용하지 않는다.

Android 클라이언트 ID를 앱의 `webClientId`나 서버 audience에 넣지 않는다. Credential Manager에는 2번 **웹 클라이언트 ID**를 전달한다. 현재 앱은 `/api/v1/auth/config`에서 이 값을 읽는다. Android ID는 패키지·서명 확인과 토큰의 `azp` 검증을 위해 별도로 사용한다. `SIGN_GOOGLE_ANDROID_CLIENT_IDS`에는 등록된 Android ID를 넣고, 서버는 웹 audience를 유지하면서 이 목록의 presenter만 추가 허용한다. 미등록 presenter와 Android ID를 audience로 사용한 토큰은 거부한다.

2026-11-06: 운영 서버에 Android presenter 검증을 반영했다. 클라우드 테스트 APK는 기존 preview 패키지·서명을 유지하면서 운영 API에 직접 연결한다. [releases/cloud-test](../releases/cloud-test/README.md)의 파일은 Mac 서버 없이 설치·실행하는 내부 테스트용이며, Play 정식 배포 서명과는 구분한다. 실제 폰의 Google 로그인 성공 여부는 아직 최종 검증 대상이다.

## 4. 연결

1. `infra/cloudflare/wrangler.json`의 `vars.SIGN_GOOGLE_CLIENT_IDS`에 웹 클라이언트 ID를 설정한다. 로컬 검증은 `wrangler.local.json`에도 해당 환경의 웹 ID를 설정한다. 빈 값인 동안 로그인은 비활성화된다.
2. 로컬 Workers 재시작 후 `http://localhost:8812/api/v1/auth/config`의 ID를 확인한다. preview 앱은 `adb reverse tcp:8812 tcp:8812`로 같은 서버에 연결한다.
3. 자동 검증 후 `npm --prefix infra/cloudflare run deploy`로 배포하고 운영 `/api/v1/auth/config`도 확인한다.
4. 운영 Android 빌드에는 `EXPO_PUBLIC_API_URL=https://sign.acog.kr`, `EXPO_PUBLIC_BUSINESS_WEB_URL=https://sign.acog.kr`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<웹 ID>`, `SIGN_RELEASE=1`과 정식 서명 설정을 사용한다. QA·LOCAL_PREVIEW는 끈다. release 서명 SHA-1도 Google에 등록한다.

```sh
npm run typecheck
npm run test:current
npm --prefix infra/cloudflare run typecheck
npm --prefix infra/cloudflare test
```

## 5. 실제 계정 검증

자동 JWT 테스트는 실제 Google 로그인 성공의 대체가 아니다.

- 웹 공식 버튼 표시, 계정 선택, 취소 후 재시도.
- Android 계정 선택·최초 로그인과 Play Services 오류 안내.
- 잘못된 SHA-1·웹 ID 오류가 가입 성공으로 처리되지 않음.
- 학습자: 개인정보 동의 → 닉네임·언어·계정 유형 → 학습 화면.
- 사업자: 개인정보·사업자 동의 → 닉네임·가게 설정 → 한국어 대시보드.
- 가입 중 강제 종료 후 동일 Google 계정으로 단계·입력 복구.
- 세션 갱신·앱 재실행·로그아웃·전체 기기 로그아웃·계정 전환 시 데이터 분리.
- nonce·토큰 재사용과 잘못된 issuer/audience 거부. 웹 Origin/CSRF, HttpOnly·Secure 쿠키 유지.
- 탈퇴 재인증과 다른 계정의 삭제 차단. 실제 계정 삭제는 사용자 확인 후 진행.

현재: 전용 프로젝트와 웹·Android preview 클라이언트 생성, 운영·로컬 Workers 연결 완료. Safari에서 실제 Google 계정 인증 후 운영 서버의 사업자 가입 화면 진입을 확인했다. 가입 약관과 가게 정보 입력은 사용자에게 남겨 두었다. Android 실제 계정 로그인, 완전한 가입·로그아웃·탈퇴 E2E 검증은 아직 남아 있다.

| 생성한 리소스 | 값 |
|---|---|
| 프로젝트 ID | `sign-korean` |
| 웹 클라이언트 ID | `` |
| Android preview 클라이언트 ID | `` |
| 게시 상태 | 테스트 중 |
| 운영 서버 | Google 로그인 활성화 / Apple·결제 비활성화 |

서버·클라이언트 타입 검사, 서버 34개 및 기존 앱·웹 84개 테스트가 통과했다. 운영 공개 개인정보 페이지 3개 언어와 사업자 약관 페이지의 응답을 확인했다. Google client secret은 코드·문서·앱에 저장하지 않았다.

공식 근거: [Google 웹 설정](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [Android Credential Manager](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation), [ID 토큰 검증](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
