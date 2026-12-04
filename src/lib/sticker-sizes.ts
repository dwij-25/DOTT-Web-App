export interface StickerSizeOption {
  id: string;
  shortLabel: string;
  label: string;
  dimensions: string;
  badge: string;
  fixedPricePaise: number | null; // null => uses base sticker.price (Rs 33)
}

export const DEFAULT_STICKER_SIZE = "5cm x 5cm";

/**
 * Available DOTT sticker sizes and fixed prices:
 * - 5cm x 5cm                  -> Base sticker price (Rs 33; ~Rs 10 with DEVFESTAHM 70% off)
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
 */
export function getUnitPriceForSize(basePricePaise: number, customSize?: string | null): number {
  const opt = getStickerSizeOption(customSize);
  if (opt.fixedPricePaise !== null) {
    return opt.fixedPricePaise;
  }
  return basePricePaise || 3300;
}

export function formatRupees(paise: number): string {
  const rs = paise / 100;
  return Number.isInteger(rs) ? `${rs}` : rs.toFixed(2);
}
