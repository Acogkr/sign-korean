import { digest, type Env } from './api/core';

type Ticket = { expiresAt: number; key: string; sha256: string; bytes: number; version: string };
const common = {
  'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY', 'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
};
const missing = () => new Response('설치 링크가 없거나 만료되었습니다.', { status: 404, headers: { ...common, 'Content-Type': 'text/plain; charset=utf-8' } });

// Only a high-entropy, expiring ticket can expose a specific APK from the private bucket.
// This route cannot list objects or serve arbitrary shop media, and creates no app session.
export async function androidDownload(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url), match = /^\/install\/([a-f0-9]{64})(\/app\.apk)?\/?$/.exec(url.pathname);
  if (!match) return missing();
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...common, Allow: 'GET, HEAD' } });
  const object = await env.MEDIA.get('android-distribution/tickets/' + await digest(match[1]) + '.json');
  if (!object || object.size > 4096) return missing();
  let ticket: Ticket;
  try { ticket = await object.json<Ticket>(); } catch { return missing(); }
  if (!ticket || !Number.isSafeInteger(ticket.expiresAt) || ticket.expiresAt <= Date.now()
    || !/^[a-f0-9]{64}$/.test(ticket.sha256) || ticket.key !== 'android-distribution/apks/' + ticket.sha256 + '.apk'
    || !Number.isSafeInteger(ticket.bytes) || ticket.bytes <= 0 || ticket.bytes > 300 * 1024 * 1024
    || !/^[a-zA-Z0-9.-]{1,40}$/.test(ticket.version)) return missing();

  if (!match[2]) {
    const until = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }).format(ticket.expiresAt);
    const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Sign Korean · Android 설치</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f5f5f3;color:#222428;font:16px/1.65 system-ui,-apple-system,sans-serif}main{max-width:540px;margin:0 auto;padding:56px 24px}small{font-size:13px;color:#64676d}h1{font-size:30px;line-height:1.25;letter-spacing:-.8px;margin:28px 0 18px}p{margin:12px 0}a{display:block;text-align:center;background:#222428;color:#fff;padding:15px 20px;border-radius:10px;text-decoration:none;font-weight:600;margin:28px 0}ol{padding-left:24px}li{margin:14px 0;padding-left:4px}hr{border:0;border-top:1px solid #ddd;margin:28px 0}code{font-size:12px;overflow-wrap:anywhere}details{margin-top:24px}summary{cursor:pointer}footer{margin-top:32px}</style>
<main><strong>Sign Korean</strong><h1>Android 테스트 앱 설치</h1><p>휴대폰에서 내려받아 설치하세요.<br>설치 후에는 Wi-Fi나 모바일 데이터로 사용할 수 있습니다.</p><a href="/install/${match[1]}/app.apk" download="sign-korean-cloud-arm64.apk">APK 다운로드 · ${Math.ceil(ticket.bytes / 1024 / 1024)} MB</a><ol><li>안드로이드폰에서 위 파일을 내려받습니다.</li><li>파일을 열고 설치를 누릅니다. 설치가 차단되면, 이 파일을 받은 브라우저의 <b>알 수 없는 앱 설치</b>를 허용하세요.</li><li><b>Sign Korean Test</b>를 열고 Google 계정으로 로그인합니다.</li></ol><p>맥과 USB 연결은 필요하지 않습니다.</p><hr><small>ARM64 Android · 내부 테스트용<br>기존 Sign Korean Preview를 업데이트합니다. 로컬 검증 계정으로 사용했다면 먼저 로그아웃하세요.<br>링크 유효 기간: ${until}까지 (한국 시간)<br>링크 만료 후에도 설치된 앱은 사용할 수 있습니다.</small><details><summary>파일 정보</summary><p>버전 ${ticket.version}</p><small>SHA-256</small><p><code>${ticket.sha256}</code></p></details><footer><small>Google Play 정식 배포본은 아닙니다. 앱에서 동의한 정보는 Sign Korean 서버에 저장됩니다.</small></footer></main></html>`;
    return new Response(request.method === 'HEAD' ? null : html, { headers: { ...common, 'Content-Type': 'text/html; charset=utf-8' } });
  }

  const metadata = await env.MEDIA.head(ticket.key);
  if (!metadata || metadata.size !== ticket.bytes) return missing();
  const headers = new Headers({ ...common, 'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': 'attachment; filename="sign-korean-cloud-arm64.apk"', 'Accept-Ranges': 'bytes', ETag: metadata.httpEtag });
  let offset = 0, length = metadata.size, status = 200;
  const range = request.headers.get('range'), ifRange = request.headers.get('if-range');
  if (range && (!ifRange || ifRange === metadata.httpEtag)) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!parts || (!parts[1] && !parts[2])) return new Response(null, { status: 416, headers: { ...common, 'Content-Range': `bytes */${metadata.size}` } });
    const start = parts[1] ? Number(parts[1]) : Math.max(0, metadata.size - Number(parts[2]));
    const end = parts[1] && parts[2] ? Math.min(Number(parts[2]), metadata.size - 1) : metadata.size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= metadata.size)
      return new Response(null, { status: 416, headers: { ...common, 'Content-Range': `bytes */${metadata.size}` } });
    offset = start; length = end - start + 1; status = 206;
    headers.set('Content-Range', `bytes ${start}-${end}/${metadata.size}`);
  }
  headers.set('Content-Length', String(length));
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const apk = await env.MEDIA.get(ticket.key, { range: { offset, length } });
  if (!apk) return missing();
  return new Response(apk.body, { status, headers });
}
