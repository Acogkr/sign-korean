# Sign Korean — 중간고사 프로젝트

한국을 방문하는 외국인이 실제 간판 사진을 읽고, 발음을 듣고, 아는 간판과 모르는 간판을 스와이프로 구분하며 복습하는 앱입니다. 사업자는 같은 계정으로 한국어 웹에서 가게 정보와 사진을 관리합니다.

## 제출 자료

- 소스코드: 이 저장소의 `apps/`, `packages/`, `infra/` 및 실행·테스트 파일.
- [중간 발표자료 PPTX](presentation/Sign-Korean-Midterm.pptx): 마지막으로 전달된 13장 버전이며 시연 영상이 포함돼 있습니다.
- 기말 프로젝트는 [답장](https://github.com/Acogkr/dapjang) 저장소에서 별도로 관리합니다.

## 구조

| 경로 | 역할 |
|---|---|
| `apps/mobile` | Expo / React Native 모바일 앱, Android·iOS 네이티브 프로젝트 |
| `apps/business-web` | React / Vite 사업자 웹 |
| `packages/domain` | 학습·복습·계정의 공용 타입과 규칙 |
| `infra/cloudflare` | TypeScript Workers REST API, D1 마이그레이션, 비공개 R2 |
| `content/nationwide` | 현재 사용하는 간판 사진 원본·출처·라이선스·해시 |
| `tests` | 학습 규칙, 세션·동기화, 요청 경합 등 현재 구현의 테스트 |
| `presentation` | 중간 발표자료 |

현재 실행 대상인 모바일·웹·Workers 소스를 담았습니다. 이전 Kotlin 서버·Python 서버·Android WebView 구현, 개인 운영 데이터, 빌드 결과물과 과거 QA 파일은 포함하지 않습니다.

## 로컬 실행

Node.js 24와 Python 3이 필요합니다. 아래 명령은 실제 Google 계정이나 Cloudflare 운영 자원을 사용하지 않습니다.

```sh
npm ci
npm --prefix infra/cloudflare ci
npm run build:web:preview
npm run dev
```

`http://127.0.0.1:8812`에서 사업자 웹과 로컬 API를 엽니다. 시작 스크립트는 로컬 D1 마이그레이션을 적용하고, QA 로그인에 필요한 무작위 키를 무시 대상인 `work/workers-preview/qa-key`와 `infra/cloudflare/.dev.vars`에 만듭니다. 값을 외부로 수집하지 않습니다. 웹의 QA 로그인에서 요구하면 본인의 로컬 키 파일 값을 사용합니다. 운영 Worker는 QA 진입점을 포함하지 않습니다.

실제 Google 로그인은 별도 설정이 필요합니다. [설정값과 공개 범위](docs/CONFIGURATION.md)를 참고하세요. 미설정 상태에서 실제 제공자 로그인이 동작한다고 가정하지 마세요.

## 검증

```sh
npm run security:check
npm test
npm run typecheck
npm run test:api
npm run build
# 위 항목을 묶어서 실행:
npm run check
```

Workers 테스트는 로컬 Miniflare, D1, R2와 가상 Google 서명을 사용합니다. 실제 계정으로 로그인하거나 운영 데이터에 쓰지 않습니다. Android·iOS의 기기별 빌드 및 실제 로그인은 별도 검증 범위입니다.

## 모바일

```sh
cp apps/mobile/.env.example apps/mobile/.env
npm run mobile
```

Android 빌드에는 Java·Android SDK가 필요합니다. 디버그 키는 공개본에서 제외했으므로 `bash scripts/create-debug-keystore.sh`로 본인의 로컬 키를 만듭니다. 에뮬레이터나 USB 기기에서 로컬 API에 연결할 때 `adb reverse tcp:8812 tcp:8812`를 사용합니다. 앱 설정의 `EXPO_PUBLIC_API_URL`과 웹 URL도 본인 테스트 환경에 맞춥니다. iOS·App Store 출시는 이 프로젝트에서 완료한 범위가 아닙니다.

## 공개 범위

실제 Google Client ID, Cloudflare 계정·D1 식별자, 개인 키와 서명 파일은 포함하지 않습니다. `.env.example`과 배포 설정 예제에서 시작하며, 실제 환경 파일은 Git에서 제외됩니다. 결제·유료 광고 청구는 완료된 기능이 아닙니다.

현재 사진은 `content/nationwide/README.md`와 manifest에 명시한 개별 라이선스를 따릅니다. 재사용 권한을 확인하지 못한 이전 평택 사진 파일은 공개본에서 제외했고, 퇴역 자료의 manifest만 남겼습니다. 제3자 이미지·폰트·아이콘의 조건은 각 에셋 출처와 라이선스를 확인하세요. 앱 코드 전체에 적용할 별도 라이선스는 소유자가 결정해야 합니다.
