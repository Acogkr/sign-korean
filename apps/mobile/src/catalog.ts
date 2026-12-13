import type { Shop, Study } from "../../../packages/domain";
import { request } from "./api";
import { loadPublicShopPages, shopIdsForSigns } from "../../../packages/domain/public-shops";
export async function loadPublicShops(study: Study): Promise<Shop[]> {
 return loadPublicShopPages(path => request<Shop[]>(path), [
   ...study.saved, ...study.hidden,
   ...shopIdsForSigns([...Object.keys(study.progress), ...(study.session?.ids ?? [])]),
 ]);
}
