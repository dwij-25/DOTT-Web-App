export interface StickerSizeOption {
  id: string;
  shortLabel: string;
  label: string;
  dimensions: string;
  badge: string;
  fixedPricePaise: number | null;
}

export const PHONE_STICKER_SIZE = "35mm x 35mm";
export const STANDARD_STICKER_SIZE = "45mm x 45mm";
export const LARGE_STICKER_SIZE = "10cm x 10cm";
export const DEFAULT_STICKER_SIZE = PHONE_STICKER_SIZE;
export const A4_POSTER_SIZE = "A4 Poster (21cm x 29.7cm)";
export const STANDARD_35MM_PRICE_PAISE = 2500;
export const STANDARD_5CM_PRICE_PAISE = STANDARD_35MM_PRICE_PAISE;
export const STANDARD_45MM_PRICE_PAISE = 2900;
export const CUSTOM_STICKER_PRICE_PAISE = 3500;

/**
 * Available DOTT sticker sizes and fixed prices:
 * - 35mm x 35mm                -> Rs 25 (2500 paise) [Phone Sticker]
 * - 45mm x 45mm                -> Rs 29 (2900 paise) [Standard Sticker]
 * - 10cm x 10cm                -> Rs 49 (4900 paise) [Large Sticker]
 * - A4 Poster (21cm x 29.7cm)  -> Rs 99 (9900 paise) [Poster]
 */
export const STICKER_SIZE_OPTIONS: StickerSizeOption[] = [
  {
    id: PHONE_STICKER_SIZE,
    shortLabel: "35×35 MM",
    label: "PHONE STICKER",
    dimensions: "35mm × 35mm",
    badge: "PHONE",
    fixedPricePaise: 2500,
  },
  {
    id: STANDARD_STICKER_SIZE,
    shortLabel: "45×45 MM",
    label: "STANDARD STICKER",
    dimensions: "45mm × 45mm",
    badge: "STANDARD",
    fixedPricePaise: 2900,
  },
  {
    id: LARGE_STICKER_SIZE,
    shortLabel: "10×10 CM",
    label: "LARGE STICKER",
    dimensions: "10cm × 10cm",
    badge: "LARGE",
    fixedPricePaise: 4900,
  },
  {
    id: A4_POSTER_SIZE,
    shortLabel: "A4 POSTER",
    label: "POSTER STICKER",
    dimensions: "21cm × 29.7cm",
    badge: "A4 SHEET",
    fixedPricePaise: 9900,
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
  const lower = trimmed.toLowerCase();

  // Map legacy 5cm / 5x5 aliases cleanly to the 35x35mm phone size
  if (
    lower === "5cm x 5cm" ||
    lower === "5×5 cm" ||
    lower === "5cm × 5cm" ||
    lower === "5x5" ||
    lower === "5cm" ||
    lower === "3.5cm x 3.5cm" ||
    lower === "35x35" ||
    lower === "35x35mm" ||
    lower === "35mm"
  ) {
    return PHONE_STICKER_SIZE;
  }

  if (
    lower === "4.5cm x 4.5cm" ||
    lower === "45x45" ||
    lower === "45x45mm" ||
    lower === "45mm" ||
    lower === "standard"
  ) {
    return STANDARD_STICKER_SIZE;
  }

  const matched = STICKER_SIZE_OPTIONS.find(
    (opt) =>
      opt.id.toLowerCase() === lower ||
      opt.shortLabel.toLowerCase() === lower ||
      opt.dimensions.toLowerCase() === lower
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
  if (isPoster || basePricePaise >= 9900) {
    return STANDARD_35MM_PRICE_PAISE;
  }
  return basePricePaise || STANDARD_35MM_PRICE_PAISE;
}

export function formatRupees(paise: number): string {
  const rs = paise / 100;
  return Number.isInteger(rs) ? `${rs}` : rs.toFixed(2);
}
