import { nationwidePhotos } from "./nationwide";
export type PhotoRegion = { x?: number; y?: number; width: number; height: number; sourceWidth: number; sourceHeight: number };
export type PhotoRecord = {
  asset: number; author: string; license: string; licenseUrl: string; sourcePage: string;
  captured: string | null; published: string; commercialUseApproved: boolean;
  location: string; locationKo?: string; locationJa?: string;
  region?: PhotoRegion; unchanged?: boolean;
};
export const realPhotos: Record<string, PhotoRecord> = { ...nationwidePhotos };
export function photoLocation(photo: PhotoRecord, lang: string) {
  return lang === "ko" ? photo.locationKo || "경기도 평택시" : lang === "ja" ? photo.locationJa || "韓国・平沢市" : photo.location;
}
