export type OrderItemCategory = "POSTER" | "STAMP" | "STICKER";

export interface ClassifiedOrderItem {
  category: OrderItemCategory;
  label: "POSTER" | "STAMP" | "STICKER";
  cardClassName: string;
  badgeClassName: string;
  qtyClassName: string;
  sizeClassName: string;
}

const CATEGORY_STYLES: Record<OrderItemCategory, Omit<ClassifiedOrderItem, "category">> = {
  POSTER: {
    label: "POSTER",
    cardClassName:
      "bg-[#b4ff39]/[0.12] border-2 border-[#b4ff39]/80 shadow-[0_0_16px_rgba(180,255,57,0.14)]",
    badgeClassName: "bg-[#b4ff39] text-black font-black",
    qtyClassName: "bg-[#b4ff39]/25 text-[#b4ff39] border border-[#b4ff39]/40 font-bold",
    sizeClassName: "text-[#b4ff39]/90",
  },
  STAMP: {
    label: "STAMP",
    cardClassName:
      "bg-[#A855F7]/[0.14] border-2 border-[#A855F7]/80 shadow-[0_0_16px_rgba(168,85,247,0.16)]",
    badgeClassName: "bg-[#A855F7] text-white font-black",
    qtyClassName: "bg-[#A855F7]/25 text-[#e9d5ff] border border-[#A855F7]/40 font-bold",
    sizeClassName: "text-[#d8b4fe]/90",
  },
  STICKER: {
    label: "STICKER",
    cardClassName: "bg-[#111] border border-white/15",
    badgeClassName: "bg-white/10 text-white/60 font-bold",
    qtyClassName: "bg-white/15 text-white font-bold",
    sizeClassName: "text-white/45",
  },
};

/**
 * Classifies an ordered item as POSTER, STAMP, or STICKER from its chosen size and tags,
 * returning consistent highlight styles for order history views.
 */
export function classifyOrderItem(item: {
  size?: string | null;
  sticker?: {
    tags?: string[] | null;
    name?: string | null;
    size?: string | null;
  } | null;
}): ClassifiedOrderItem {
  const effectiveSize = (item?.size || item?.sticker?.size || "").toLowerCase();
  const tags = (item?.sticker?.tags || []).map((t) => String(t).toUpperCase());

  const isPoster =
    effectiveSize.includes("poster") ||
    effectiveSize.includes("a4") ||
    tags.includes("POSTER");

  const isStamp = !isPoster && tags.includes("STAMP");

  const category: OrderItemCategory = isPoster
    ? "POSTER"
    : isStamp
      ? "STAMP"
      : "STICKER";

  return {
    category,
    ...CATEGORY_STYLES[category],
  };
}

export function summarizeOrderCategories(
  items: Array<{
    quantity?: number;
    size?: string | null;
    sticker?: { tags?: string[] | null; name?: string | null; size?: string | null } | null;
  }> = []
) {
  let stickers = 0;
  let stamps = 0;
  let posters = 0;

  for (const item of items) {
    const qty = Math.max(1, item?.quantity || 1);
    const { category } = classifyOrderItem(item);
    if (category === "POSTER") posters += qty;
    else if (category === "STAMP") stamps += qty;
    else stickers += qty;
  }

  return { stickers, stamps, posters };
}
