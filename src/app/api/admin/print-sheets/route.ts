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
    const stickerIds: string[] = Array.isArray(body.sticker_ids)
      ? body.sticker_ids.map((id: unknown) => String(id))
      : [];

    if (stickerIds.length === 0) {
      return NextResponse.json({ error: "sticker_ids required" }, { status: 400 });
    }

    const created = await prisma.printSheetLog.create({
      data: {
        title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : null,
        sheet_count: sheetCount,
        sticker_ids: stickerIds,
        background_mode: String(body.background_mode || "transparent"),
        content_mode: String(body.content_mode || "stickers"),
        offset_mm: typeof body.offset_mm === "number" ? body.offset_mm : 0.5,
        stroke_color: String(body.stroke_color || "#FF00FF"),
        stroke_width_mm: typeof body.stroke_width_mm === "number" ? body.stroke_width_mm : 0.35,
        auto_rotate_fit: Boolean(body.auto_rotate_fit),
        export_format: String(body.export_format || "SAVED"),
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

    // Merge exported formats cleanly (e.g. SAVED -> PNG -> PNG, PDF)
    let nextExportFormat = existing.export_format;
    if (typeof body.export_format === "string" && body.export_format.trim()) {
      const incoming = body.export_format.trim().toUpperCase();
      if (existing.export_format === "SAVED" || !existing.export_format) {
        nextExportFormat = incoming;
      } else {
        const parts = existing.export_format.split(",").map((s) => s.trim()).filter(Boolean);
        if (!parts.includes(incoming)) parts.push(incoming);
        nextExportFormat = parts.join(", ");
      }
    }

    const updated = await prisma.printSheetLog.update({
      where: { id: String(id) },
      data: {
        ...(body.title !== undefined
          ? { title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : null }
          : {}),
        ...(body.sheet_count === 25 || body.sheet_count === 35 ? { sheet_count: body.sheet_count } : {}),
        ...(Array.isArray(body.sticker_ids)
          ? { sticker_ids: body.sticker_ids.map((x: unknown) => String(x)) }
          : {}),
        ...(body.background_mode !== undefined ? { background_mode: String(body.background_mode) } : {}),
        ...(body.content_mode !== undefined ? { content_mode: String(body.content_mode) } : {}),
        ...(typeof body.offset_mm === "number" ? { offset_mm: body.offset_mm } : {}),
        ...(body.stroke_color !== undefined ? { stroke_color: String(body.stroke_color) } : {}),
        ...(typeof body.stroke_width_mm === "number" ? { stroke_width_mm: body.stroke_width_mm } : {}),
        ...(typeof body.auto_rotate_fit === "boolean" ? { auto_rotate_fit: body.auto_rotate_fit } : {}),
        export_format: nextExportFormat,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update print sheet log:", error);
    return NextResponse.json({ error: "Failed to update print sheet log" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!(await checkIsAdmin(session))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    await prisma.printSheetLog.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete print sheet log:", error);
    return NextResponse.json({ error: "Failed to delete print sheet log" }, { status: 500 });
  }
}
