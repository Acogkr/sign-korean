# 설정값과 공개 범위

실제 운영 설정과 원본 환경 파일은 이 저장소에 복사하지 않았습니다. 서버는 실행 환경에서 설정을 읽으며, 사용자의 비밀키를 자동 수집하는 기능은 없습니다.

| 값 | 보관 위치 |
|---|---|
| Google 웹·Android Client ID | Worker 설정의 `SIGN_GOOGLE_CLIENT_IDS`, `SIGN_GOOGLE_ANDROID_CLIENT_IDS`; 본인 배포의 ID 입력 |
| 모바일 웹 Client ID | 무시 대상인 `apps/mobile/.env`의 `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` |
| Cloudflare 계정·D1·R2 설정 | 예제를 복사한 `infra/cloudflare/wrangler.production.local.json` |
| Kakao REST 키, 관리자 Google subject 등 서버 전용 값 | 로컬 `infra/cloudflare/.dev.vars`, 운영 Wrangler secret |
| 로컬 QA 키 | 시작 시 생성하는 `work/workers-preview/qa-key`와 `.dev.vars` |
| Android 서명 키 | 로컬에서 생성하고 저장소에 올리지 않음 |

Client ID는 공개 식별자이고 Client Secret·API 키와는 다릅니다. 이 앱의 Google 로그인은 ID 토큰 검증을 사용하므로 서버가 Google Client Secret을 읽지 않습니다. Cloudflare Access를 사용하는 기말 ‘답장’의 인증 구조와 구분합니다.

```sh
cp infra/cloudflare/wrangler.production.example.json infra/cloudflare/wrangler.production.local.json
# 본인 계정에서 D1과 R2를 만들고 설정의 placeholder를 바꿉니다.
# 로그인에는 본인의 Google OAuth 클라이언트 등록이 필요합니다.
npm run build
npm --prefix infra/cloudflare run db:remote
npm run deploy:cloudflare
```

이 명령은 본인의 운영 자원에 반영됩니다. 공개본 준비 과정에서는 운영 마이그레이션이나 배포를 실행하지 않았습니다. `SIGN_MODE=production` 진입점에는 로컬 QA 로그인이 없고, 실제 서비스의 로그인·도메인·서명 인증서는 자신의 환경에서 검증해야 합니다.
