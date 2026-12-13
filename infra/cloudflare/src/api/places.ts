import { DB, Problem, clean, digest, integer, now, requireApi } from './core';

export async function kakaoPlaces(key: string, query: string, page: number, send: typeof fetch = fetch) {
  const url = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  url.searchParams.set('query', query); url.searchParams.set('page', String(page)); url.searchParams.set('size', '10');
  let data: any;
  try {
    const response = await send(url, { headers: { Authorization: `KakaoAK ${key}` }, signal: AbortSignal.timeout(6000), redirect: 'error' });
    if (!response.ok) throw new Error('upstream');
    data = await response.json();
    if (!Array.isArray(data.documents) || data.documents.length > 10) throw new Error('payload');
  } catch { throw new Problem('place_search_unavailable', 503); }
  const places = data.documents.flatMap((p: any) => {
    if (!p || typeof p !== 'object' || !/^\d{1,24}$/.test(String(p.id))) return [];
    const address = typeof p.road_address_name === 'string' && p.road_address_name.trim() ? p.road_address_name.trim() : typeof p.address_name === 'string' ? p.address_name.trim() : '';
    const name = typeof p.place_name === 'string' ? p.place_name.trim() : '';
    if (!name || !address || name.length > 100 || address.length > 200) return [];
    return [{ id: String(p.id), name, address, city: address.split(/\s+/).slice(0, 2).join(' ').slice(0, 60),
      wordId: ['FD6','CE7'].includes(p.category_group_code) ? 'B' : ['CS2','MT1'].includes(p.category_group_code) ? 'D' : p.category_group_code === 'PM9' ? 'A' : p.category_group_code === 'SW8' ? 'C' : 'G',
      url: `https://place.map.kakao.com/${p.id}` }];
  });
  return { places, hasMore: data.meta?.is_end === false && page < 45 };
}

export class Places {
  constructor(private db: DB) {}
  async allowed(uid: string) {
    const user = await this.db.user(uid);
    requireApi(!user.onboardingComplete || user.role === 'merchant', 'merchant_required', 403);
  }
  async config(uid: string) { await this.allowed(uid); return { enabled: !!this.db.env.SIGN_KAKAO_REST_API_KEY?.trim(), provider: 'kakao' }; }
  async search(uid: string, query: unknown, page: number) {
    await this.allowed(uid);
    const value = clean(query, 80, true); requireApi(value.length >= 2); integer(page, 45, 1);
    const key = this.db.env.SIGN_KAKAO_REST_API_KEY?.trim(); requireApi(key, 'place_search_unavailable', 503);
    const bucket = await digest('place-search:' + uid), window = Math.floor(now() / 60000);
    const rows = await this.db.rows('INSERT INTO request_limit VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET window_id=excluded.window_id,requests=CASE WHEN request_limit.window_id=excluded.window_id THEN request_limit.requests+1 ELSE 1 END RETURNING requests', bucket, window);
    requireApi(rows[0].requests <= 20, 'rate_limited', 429);
    return kakaoPlaces(key, value, page);
  }
}
