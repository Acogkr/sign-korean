import { api } from './api/router';
import { DB, json, type Env } from './api/core';
import { maintain } from './api/maintenance';
import { legalPage } from './legal-page';
import { androidDownload } from './android-download';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (env.SIGN_MODE === 'production' && url.protocol !== 'https:') { url.protocol = 'https:'; return Response.redirect(url.toString(), 308); }
    if (env.SIGN_MODE !== 'local' && (env.SIGN_MODE !== 'production' || !env.SIGN_ALLOWED_ORIGINS.split(',').every(v => /^https:\/\/[^/]+$/.test(v)))) return json({ error: 'service_unavailable' }, 503);
    if (url.pathname.startsWith('/api/')) return api(request, env, ctx);
    if (url.pathname === '/install' || url.pathname.startsWith('/install/')) return androidDownload(request, env);
    if (/^\/(actuator|h2-console|internal)(\/|$)/.test(url.pathname)) return json({ error: 'not_found' }, 404);
    const response = url.pathname === '/privacy' ? await legalPage(request, 'privacy')
      : url.pathname === '/business-terms' ? await legalPage(request, 'business')
      : await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', env.SIGN_MODE === 'local' ? 'no-referrer-when-downgrade' : 'strict-origin-when-cross-origin');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (env.SIGN_MODE === 'production') headers.set('Strict-Transport-Security', 'max-age=31536000');
    headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-src https://accounts.google.com; img-src 'self' data: blob:; connect-src 'self' https://accounts.google.com; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    return new Response(response.body, {status: response.status, headers});
  },
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(maintain(new DB(env)));
  },
} satisfies ExportedHandler<Env>;
