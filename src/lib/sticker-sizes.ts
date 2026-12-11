export interface StickerSizeOption {
  id: string;
  shortLabel: string;
  label: string;
  dimensions: string;
  badge: string;
  fixedPricePaise: number | null; // null => Rs 39 standard 5x5 price
}

export const DEFAULT_STICKER_SIZE = "5cm x 5cm";
export const A4_POSTER_SIZE = "A4 Poster (21cm x 29.7cm)";
export const STANDARD_5CM_PRICE_PAISE = 3900;

/**
 * Available DOTT sticker sizes and fixed prices:
 * - 5cm x 5cm                  -> Rs 39 (3900 paise)
 * - 10cm x 10cm                -> Rs 59 (5900 paise)
 * - A4 Poster (21cm x 29.7cm)  -> Rs 100 (10000 paise)
 */
export const STICKER_SIZE_OPTIONS: StickerSizeOption[] = [
  {
    id: "5cm x 5cm",
    shortLabel: "5×5 CM",
    label: "NORMAL STICKER",
    dimensions: "5cm × 5cm",
    badge: "STANDARD",
    fixedPricePaise: null,
  },
  {
    id: "10cm x 10cm",
    shortLabel: "10×10 CM",
    label: "LARGE STICKER",
    dimensions: "10cm × 10cm",
    badge: "LARGE",
    fixedPricePaise: 5900,
  },
  {
    id: "A4 Poster (21cm x 29.7cm)",
    shortLabel: "A4 POSTER",
    label: "POSTER STICKER",
    dimensions: "21cm × 29.7cm",
    badge: "A4 SHEET",
    fixedPricePaise: 10000,
  },
];

export function isPosterItem(sticker?: {
  tags?: string[] | null;
  size?: string | null;
  price?: number | null;
} | null): boolean {
  if (!sticker) return false;
  const tags = (sticker.tags || []).map((t) => String(t).toUpperCase());
  const size = (sticker.size || "").toLowerCase();
  return tags.includes("POSTER") || size.includes("poster") || size.includes("a4");
}

export function getDefaultSizeForSticker(sticker?: {
  tags?: string[] | null;
  size?: string | null;
  price?: number | null;
} | null): string {
  return isPosterItem(sticker) ? A4_POSTER_SIZE : DEFAULT_STICKER_SIZE;
}

export function normalizeStickerSize(customSize?: string | null): string {
  if (!customSize || !customSize.trim()) return DEFAULT_STICKER_SIZE;
  const trimmed = customSize.trim();
  const matched = STICKER_SIZE_OPTIONS.find(
    (opt) =>
      opt.id.toLowerCase() === trimmed.toLowerCase() ||
      opt.shortLabel.toLowerCase() === trimmed.toLowerCase() ||
      opt.dimensions.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ? matched.id : DEFAULT_STICKER_SIZE;
}

export function getStickerSizeOption(customSize?: string | null): StickerSizeOption {
  const normalized = normalizeStickerSize(customSize);
  return (
    STICKER_SIZE_OPTIONS.find((opt) => opt.id === normalized) ||
    STICKER_SIZE_OPTIONS[0]
  );
}

/**
 * Returns unit price in paise for a given base sticker price (paise) and size.
 * Posters store 10000 paise (Rs 100) as their base DB price so A4 is Rs 100 by default,
 * while selecting 5cm x 5cm on a poster uses the standard 5x5 price (Rs 39 / 3900 paise).
 */
export function getUnitPriceForSize(
  basePricePaise: number,
  customSize?: string | null,
  isPoster?: boolean
): number {
  const opt = getStickerSizeOption(customSize);
  if (opt.fixedPricePaise !== null) {
    return opt.fixedPricePaise;
  }
  if (isPoster || basePricePaise >= 10000) {
    return STANDARD_5CM_PRICE_PAISE;
  }
  return basePricePaise || STANDARD_5CM_PRICE_PAISE;
}

export function formatRupees(paise: number): string {
  const rs = paise / 100;
  return Number.isInteger(rs) ? `${rs}` : rs.toFixed(2);
}
