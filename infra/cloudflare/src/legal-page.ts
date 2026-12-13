import { document } from './api/accounts';

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

// The public notice and the in-app consent must always use the same source.
export async function legalPage(request: Request, kind: 'privacy' | 'business'): Promise<Response> {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  const doc = await document(kind, url.searchParams.get('language') ?? 'en');
  const back = doc.language === 'ko' ? '돌아가기' : doc.language === 'ja' ? '戻る' : 'Back';
  const html = `<!doctype html><html lang="${doc.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(doc.title)} · Sign Korean</title>
  <style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;background:#faf9f6;color:#242628;font:16px/1.8 system-ui,-apple-system,sans-serif}main{max-width:760px;padding:40px 24px 72px;margin:auto}header{border-bottom:1px solid #d8d9d6;padding-bottom:24px}a{color:inherit;text-underline-offset:4px}nav{display:flex;gap:20px;flex-wrap:wrap;margin-top:20px}h1{font-size:28px;line-height:1.4;margin:24px 0 12px}h2{font-size:19px;line-height:1.5;margin:32px 0 10px}p{margin:0;overflow-wrap:anywhere}.meta{font-size:14px;color:#5b605c}footer{margin-top:40px;border-top:1px solid #d8d9d6;padding-top:20px}@media(prefers-color-scheme:dark){body{background:#191c1a;color:#edf0ec}.meta{color:#b6bdb7}header,footer{border-color:#444a45}}</style></head><body><main><header><a href="/">Sign Korean</a><h1>${escapeHtml(doc.title)}</h1><p class="meta">${escapeHtml(doc.version)}</p>${kind === 'privacy' ? '<nav aria-label="Language"><a href="/privacy?language=en" lang="en">English</a><a href="/privacy?language=ja" lang="ja">日本語</a><a href="/privacy?language=ko" lang="ko">한국어</a></nav>' : ''}</header>
  ${doc.sections.map((section: {title: string; body: string}) => `<section><h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.body)}</p></section>`).join('')}
  <footer><a href="/">${back}</a></footer></main></body></html>`;
  return new Response(request.method === 'HEAD' ? null : html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
