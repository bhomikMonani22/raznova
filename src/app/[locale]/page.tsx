import type { Metadata } from "next";
import { isLocale } from "@/i18n/locales";
import { getTranslations } from "@/i18n/translations";
import { notFound } from "next/navigation";
import dynamic from "next/dynamic";
import { HOME_META, canonical, languageAlternates } from "@/lib/seo";
import JsonLd from "@/components/JsonLd";
import { webPage } from "@/lib/schema";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const meta = HOME_META[locale];
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: { canonical: canonical(locale), languages: languageAlternates() },
    openGraph: { title: meta.title, description: meta.description, url: canonical(locale) },
  };
}
import Hero from "@/components/Hero";
import { VISIBLE_CATALOGS } from "@/lib/catalogData";
import showcase from "@/data/showcase.json";
import type { ShowcasePart } from "@/lib/types";
import type { ShowcaseGroup } from "@/components/Showcase";
import { FEATURED_BIKES } from "@/lib/featuredBikes";
import { getOemLogo } from "@/lib/brandLogos";
import { HERO_ONLY } from "@/lib/config";

const OEM_FITMENT_BRANDS: readonly string[] = HERO_ONLY ? ["Hero"] : ["Hero", "Bajaj", "TVS"];

/** Build the showcase payload server-side: pre-grouped per featured bike,
 * one locale's description only, and just the fields the card renders.
 * Keeps the full catalog intact while roughly halving what crosses to the
 * client (LCP/TBT budget). */
function buildShowcaseGroups(locale: string): ShowcaseGroup[] {
  const parts = showcase as ShowcasePart[];
  const all = VISIBLE_CATALOGS;

  // In Hero-only mode the showcase features Hero platforms only.
  const bikes = HERO_ONLY ? FEATURED_BIKES.filter((b) => b.brand === "Hero") : FEATURED_BIKES;
  return bikes.map((bike) => {
    const match = bike.catalogModel
      ? all.find(
          (c) =>
            c.catalog_type === "vehicle" &&
            c.brand === bike.brand &&
            c.model === bike.catalogModel
        )
      : undefined;

    return {
      brand: bike.brand,
      model: bike.model,
      catalogHref: match
        ? `/${locale}/catalog/${match.vehicle_type}/${encodeURIComponent(match.brand)}`
        : null,
      parts: parts
        .filter((p) => p.brand === bike.brand && p.model === bike.model)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((p) => ({
          id: p.id,
          brand: p.brand,
          model: p.model,
          category: p.category,
          image_url: p.image_url,
          description: locale === "es" ? p.description_es : p.description_en,
        })),
    };
  });
}

// Below-fold sections are code-split: they stay fully server-rendered in the
// HTML, but their hydration JS (framer-motion et al.) loads after the shell,
// keeping the hero's critical path lean (mobile LCP budget).
const TrustStrip = dynamic(() => import("@/components/TrustStrip"));
const HeroSpotlight = dynamic(() => import("@/components/HeroSpotlight"));
const InventoryGrid = dynamic(() => import("@/components/InventoryGrid"));
const ProductCategories = dynamic(() => import("@/components/ProductCategories"));
const HeroPartsOrder = dynamic(() => import("@/components/HeroPartsOrder"));
const Showcase = dynamic(() => import("@/components/Showcase"));
const BrandsMarquee = dynamic(() => import("@/components/BrandsMarquee"));
const HowWeWork = dynamic(() => import("@/components/HowWeWork"));
const LightSection = dynamic(() => import("@/components/LightSection"));
const WhyRaznova = dynamic(() => import("@/components/WhyRaznova"));
const MarketsServed = dynamic(() => import("@/components/MarketsServed"));
const AboutBlock = dynamic(() => import("@/components/AboutBlock"));
const GlobalReach = dynamic(() => import("@/components/GlobalReach"));
const ContactFinale = dynamic(() => import("@/components/ContactFinale"));

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslations(locale);

  const meta = HOME_META[locale];

  return (
    <>
      <JsonLd data={webPage(locale, "", meta.title, meta.description)} />
      <Hero t={t} />
      <TrustStrip t={t} />
      <HeroSpotlight locale={locale} />
      <InventoryGrid t={t} />
      <ProductCategories t={t} />
      <HeroPartsOrder locale={locale} t={t} />
      <Showcase
        locale={locale}
        t={t}
        groups={buildShowcaseGroups(locale)}
        oemLogos={OEM_FITMENT_BRANDS.map((brand) => ({
          brand,
          src: getOemLogo(brand) ?? "",
        })).filter((l) => l.src)}
      />
      {!HERO_ONLY && <BrandsMarquee t={t} />}
      <HowWeWork t={t} />
      <LightSection t={t} />
      <WhyRaznova t={t} />
      <GlobalReach t={t} />
      <MarketsServed t={t} />
      <AboutBlock locale={locale} t={t} />
      <ContactFinale locale={locale} t={t} />
    </>
  );
}
