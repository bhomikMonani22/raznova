import catalogsRaw from "@/data/catalogs.json";
import type { CatalogEntry } from "@/lib/types";
import { HERO_ONLY } from "@/lib/config";

const ALL = catalogsRaw as CatalogEntry[];

// Single source of truth for which catalogue cards/links are live. In
// HERO_ONLY mode we surface only Hero motorcycle vehicle catalogues (plus the
// Hero-fitment export catalogue), and hide Bajaj/TVS/Honda, the aftermarket
// part-brand catalogues, and the multi-brand "all brands" export catalogue.
// Flip HERO_ONLY in config.ts to false to restore the full set untouched.
function isHeroVisible(c: CatalogEntry): boolean {
  if (c.catalog_type !== "vehicle") return false; // drops aftermarket part brands
  if (c.brand !== "Hero") return false; // drops Bajaj / TVS / Honda
  // drop the combined "Hero · Bajaj · TVS" export catalogue card
  return !/bajaj|tvs|honda|all brands/i.test(`${c.title} ${c.model ?? ""}`);
}

export const VISIBLE_CATALOGS: CatalogEntry[] = HERO_ONLY ? ALL.filter(isHeroVisible) : ALL;
