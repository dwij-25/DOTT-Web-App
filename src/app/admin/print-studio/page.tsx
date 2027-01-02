import { prisma } from "@/lib/prisma";
import PrintStudioClient from "@/components/admin/PrintStudioClient";

export const dynamic = "force-dynamic";

export default async function PrintStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ count?: string }>;
}) {
  const resolved = await searchParams;
  const initialCount = resolved?.count === "25" ? 25 : resolved?.count === "35" ? 35 : null;

  const stickers = await prisma.sticker.findMany({
    orderBy: [{ slot_number: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      image_url: true,
      slot_number: true,
      collection: true,
      tags: true,
      is_active: true,
    },
  });

  return <PrintStudioClient stickers={stickers} initialCount={initialCount} />;
}
