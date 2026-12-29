/**
 * Update this date only after a real editorial review of the shared
 * commercial landing-page claims, links and methodology.
 */
export const EDITORIAL_REVIEW_DATE = "2026-07-22";

/**
 * Pages (German slugs) whose content and links have not changed in any locale
 * since EDITORIAL_REVIEW_DATE, so that date is also a truthful sitemap
 * `lastmod`. Remove a slug when its page changes materially; rebuild the lists
 * when the review date moves. Unlisted pages simply get no `lastmod`.
 */
const UNCHANGED_SINCE_REVIEW = {
  service: new Set<string>([
    "webdesign-leipzig",
    "seo-leipzig",
    "webdesign-merseburg",
    "seo-merseburg",
    "webdesign-schkeuditz",
    "seo-schkeuditz",
    "webdesign-delitzsch",
    "seo-delitzsch",
    "webdesign-saalekreis",
    "seo-saalekreis",
    "performance-optimierung",
    "online-shop-erstellen",
    "datenanalyse",
    "shop-produktimport",
  ]),
  location: new Set<string>(["leipzig", "schkeuditz", "delitzsch"]),
};

export function getReviewedLastModified(
  kind: keyof typeof UNCHANGED_SINCE_REVIEW,
  germanSlug: string,
): string | undefined {
  return UNCHANGED_SINCE_REVIEW[kind].has(germanSlug) ? EDITORIAL_REVIEW_DATE : undefined;
}
