import type { Shop } from "./index";

type FetchShops = (path: string) => Promise<Shop[]>;

// Follow bounded public pages, then retrieve saved/ongoing study listings directly.
export async function loadPublicShopPages(fetchShops: FetchShops, remembered: string[] = []): Promise<Shop[]> {
  const result = new Map<string, Shop>();
  let after = "";
  for (let page = 0; page < 20; page++) {
    const shops = await fetchShops("/shops?after=" + encodeURIComponent(after));
    shops.forEach(shop => result.set(shop.id, shop));
    if (shops.length < 50) break;
    const next = shops[shops.length - 1].id;
    if (next <= after) break;
    after = next;
  }
  const missing = [...new Set(remembered)].filter(id => /^[0-9a-f-]{36}$/.test(id) && !result.has(id));
  for (let i = 0; i < missing.length; i += 100) {
    const shops = await fetchShops("/shops?ids=" + missing.slice(i, i + 100).join(","));
    shops.forEach(shop => result.set(shop.id, shop));
  }
  return [...result.values()];
}

export function shopIdsForSigns(ids: string[]): string[] {
  return ids.flatMap(id => {
    const match = /^shop:([0-9a-f-]{36}):/.exec(id);
    return match ? [match[1]] : [];
  });
}
