import { prisma } from "@/lib/prisma";
import PrintStudioClient from "@/components/admin/PrintStudioClient";

export const dynamic = "force-dynamic";

export default async function PrintStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ count?: string; logId?: string }>;
}) {
  const resolved = await searchParams;
  const initialCount = resolved?.count === "25" ? 25 : resolved?.count === "35" ? 35 : null;
  const logId = resolved?.logId || null;

  const [stickers, logs] = await Promise.all([
    prisma.sticker.findMany({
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
    }),
    prisma.printSheetLog.findMany({
      orderBy: { created_at: "desc" },
      take: 100,
    }),
  ]);

  const initialLog = logId ? logs.find((l) => l.id === logId) || null : null;

  return (
    <PrintStudioClient
      stickers={stickers}
      initialCount={initialCount}
      initialLogs={logs}
      initialLog={initialLog}
    />
  );
}
