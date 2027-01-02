import { prisma } from "@/lib/prisma";
import KickoffClientView from "@/components/sections/KickoffClientView";

export const revalidate = 60;

const FOOTBALL_KEYWORDS = [
  "football",
  "soccer",
  "messi",
  "ronaldo",
  "cr7",
  "cristiano",
  "neymar",
  "barca",
  "barcelona",
  "blaugrana",
  "madrid",
  "hala madrid",
  "liverpool",
  "arsenal",
  "manchester",
  "man utd",
  "chelsea",
  "mbappe",
  "haaland",
  "yamal",
  "bellingham",
  "bluelock",
  "blue lock",
  "isagi",
  "nagi",
  "fifa",
  "ucl",
  "bayern",
  "psg",
  "juventus",
  "milan",
  "al nassr",
  "alnassr",
  "siuuu",
  "el bicho",
  "rooney",
  "xavi",
  "iniesta",
  "portugal",
  "argentina",
];

export default async function KickoffPage() {
  const allStickers = await prisma.sticker.findMany({
    where: { is_active: true },
    orderBy: { slot_number: "asc" },
  });

  const seenNames = new Set<string>();
  const seenImages = new Set<string>();
  const footballStickers = allStickers.filter((s) => {
    const searchable = `${s.name} ${s.slug} ${s.description || ""} ${(s.tags || []).join(" ")}`.toLowerCase();
    const isFootball = FOOTBALL_KEYWORDS.some((kw) => searchable.includes(kw));
    if (!isFootball) return false;
    const nameKey = s.name.trim().toUpperCase();
    const imgKey = (s.image_url || s.id).trim();
    if (seenNames.has(nameKey) || seenImages.has(imgKey)) return false;
    seenNames.add(nameKey);
    seenImages.add(imgKey);
    return true;
  });

  return <KickoffClientView stickers={footballStickers} />;
}
