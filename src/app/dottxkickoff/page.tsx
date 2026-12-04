import { prisma } from "@/lib/prisma";
import KickoffClientView from "@/components/sections/KickoffClientView";

export const revalidate = 60;

const FOOTBALL_KEYWORDS = [
  "football",
  "soccer",
  "messi",
  "ronaldo",
  "neymar",
  "barca",
  "barcelona",
  "madrid",
  "liverpool",
  "arsenal",
  "manchester",
  "chelsea",
  "mbappe",
  "haaland",
  "yamal",
  "bellingham",
  "bluelock",
  "blue lock",
  "fifa",
  "ucl",
  "bayern",
  "psg",
  "juventus",
  "milan",
];

export default async function KickoffPage() {
  const allStickers = await prisma.sticker.findMany({
    where: { is_active: true },
    orderBy: { slot_number: "asc" },
  });

  const seenNames = new Set<string>();
  const footballStickers = allStickers.filter((s) => {
    const searchable = `${s.name} ${s.slug} ${(s.tags || []).join(" ")}`.toLowerCase();
    const isFootball = FOOTBALL_KEYWORDS.some((kw) => searchable.includes(kw));
    if (!isFootball) return false;
    const key = s.name.trim().toUpperCase();
    if (seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });

  return <KickoffClientView stickers={footballStickers} />;
}
