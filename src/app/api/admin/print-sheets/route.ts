import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions, checkIsAdmin } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!(await checkIsAdmin(session))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const logs = await prisma.printSheetLog.findMany({
      orderBy: { created_at: "desc" },
      take: 100,
    });

    return NextResponse.json(logs);
  } catch (error) {
    console.error("Failed to fetch print sheet logs:", error);
    return NextResponse.json({ error: "Failed to load print sheet logs" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(await checkIsAdmin(session))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const sheetCount = body.sheet_count === 25 ? 25 : 35;
    const cleanTitle = typeof body.title === "string" ? body.title.trim() : "";
    if (!cleanTitle) {
      return NextResponse.json({ error: "Sheet name is required" }, { status: 400 });
    }

    const stickerIds: string[] = Array.isArray(body.sticker_ids)
      ? body.sticker_ids.map((id: unknown) => String(id))
      : [];

    if (stickerIds.length === 0) {
      return NextResponse.json({ error: "sticker_ids required" }, { status: 400 });
    }

    const exportFormat = String(body.export_format || "PNG").trim().toUpperCase();
    const nowIso = new Date().toISOString();

    const created = await prisma.printSheetLog.create({
      data: {
        title: cleanTitle,
        sheet_count: sheetCount,
        sticker_ids: stickerIds,
        background_mode: String(body.background_mode || "transparent"),
        content_mode: String(body.content_mode || "stickers"),
        offset_mm: typeof body.offset_mm === "number" ? body.offset_mm : 0.5,
        stroke_color: body.stroke_color === "#000000" ? "#000000" : "#FF00FF",
        stroke_width_mm: typeof body.stroke_width_mm === "number" ? body.stroke_width_mm : 0.35,
        auto_rotate_fit: Boolean(body.auto_rotate_fit),
        export_format: exportFormat,
        download_count: 1,
        download_history: [{ format: exportFormat, downloaded_at: nowIso }],
        created_by: session?.user?.email || null,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Failed to create print sheet log:", error);
    return NextResponse.json({ error: "Failed to save print sheet log" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(await checkIsAdmin(session))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const existing = await prisma.printSheetLog.findUnique({ where: { id: String(id) } });
    if (!existing) {
      return NextResponse.json({ error: "Log not found" }, { status: 404 });
    }

    // Stickers, sheet_count, and title are permanently locked once a log is generated.
    const incomingFormat =
      typeof body.export_format === "string" && body.export_format.trim()
        ? body.export_format.trim().toUpperCase()
        : null;

    let nextExportFormat = existing.export_format;
    if (incomingFormat) {
      if (existing.export_format === "SAVED" || !existing.export_format) {
        nextExportFormat = incomingFormat;
      } else {
        const parts = existing.export_format
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!parts.includes(incomingFormat)) parts.push(incomingFormat);
        nextExportFormat = parts.join(" | ");
      }
    }

    const existingHistory = Array.isArray(existing.download_history)
      ? (existing.download_history as Array<{ format: string; downloaded_at: string }>)
      : [];
    const nextHistory = incomingFormat
      ? [...existingHistory, { format: incomingFormat, downloaded_at: new Date().toISOString() }]
      : existingHistory;

    const updated = await prisma.printSheetLog.update({
      where: { id: String(id) },
      data: {
        ...(body.background_mode !== undefined ? { background_mode: String(body.background_mode) } : {}),
        ...(body.content_mode !== undefined ? { content_mode: String(body.content_mode) } : {}),
        ...(typeof body.offset_mm === "number" ? { offset_mm: body.offset_mm } : {}),
        ...(typeof body.stroke_width_mm === "number" ? { stroke_width_mm: body.stroke_width_mm } : {}),
        ...(typeof body.auto_rotate_fit === "boolean" ? { auto_rotate_fit: body.auto_rotate_fit } : {}),
        ...(body.stroke_color === "#000000" || body.stroke_color === "#FF00FF"
          ? { stroke_color: body.stroke_color }
          : {}),
        export_format: nextExportFormat,
        ...(incomingFormat
          ? {
              download_count: { increment: 1 },
              download_history: nextHistory,
            }
          : {}),
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update print sheet log:", error);
    return NextResponse.json({ error: "Failed to update print sheet log" }, { status: 500 });
  }
}
