"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Download,
  FileCode2,
  FileText,
  History,
  Layers,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Scissors,
  Search,
  Shuffle,
  Trash2,
  X,
} from "lucide-react";
import PrintSheetHistoryPanel, {
  CUTCONTOUR_COLOR,
  PrintSheetLogRecord,
} from "./PrintSheetHistoryPanel";
import {
  BackgroundMode,
  ContentMode,
  CropBounds,
  Point2D,
  SheetCount,
  canvasTo300DpiPngBlob,
  generateCutContourPdfBlob,
  generatePlotterDxfBlob,
  generatePlotterSvgBlob,
  getSheetLayout,
  renderA3SheetCanvas,
} from "@/lib/print-studio-engine";

export interface StudioSticker {
  id: string;
  name: string;
  image_url: string;
  slot_number: number | null;
  collection: string;
  tags: string[];
  is_active: boolean;
}

interface PrintStudioClientProps {
  stickers: StudioSticker[];
  initialCount: SheetCount | null;
  initialLogs?: PrintSheetLogRecord[];
  initialLog?: PrintSheetLogRecord | null;
}

const STORAGE_KEY_PREFIX = "dott_print_studio_selection_v1_";

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PrintStudioClient({
  stickers,
  initialCount,
  initialLogs = [],
  initialLog = null,
}: PrintStudioClientProps) {
  const router = useRouter();

  const resolvedStartCount: SheetCount | null = initialLog
    ? ((initialLog.sheet_count === 25 ? 25 : 35) as SheetCount)
    : initialCount;

  const [targetCount, setTargetCount] = useState<SheetCount | null>(resolvedStartCount);
  const [stage, setStage] = useState<"SELECT" | "STUDIO" | "HISTORY">(
    initialLog ? "STUDIO" : "SELECT"
  );
  const [sheetLogs, setSheetLogs] = useState<PrintSheetLogRecord[]>(initialLogs);
  const [activeLogId, setActiveLogId] = useState<string | null>(initialLog?.id || null);
  const [sheetTitle, setSheetTitle] = useState<string>(initialLog?.title || "");

  // Sticker database filtering
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | "STICKERS_ONLY" | "CR7" | "VK18" | "STAMPS" | "POSTERS"
  >("ALL");
  const [includeInactive, setIncludeInactive] = useState(false);

  const initialSelection = useMemo(() => {
    if (!initialLog) return [];
    const byId = new Map(stickers.map((s) => [s.id, s]));
    return initialLog.sticker_ids
      .map((id) => byId.get(id))
      .filter((s): s is StudioSticker => Boolean(s));
  }, [initialLog, stickers]);

  // Ordered selection list (supports up to targetCount items, including intentional duplicates via +)
  const [selectedStickers, setSelectedStickers] = useState<StudioSticker[]>(initialSelection);

  // Stage 2: Sheet appearance & cutout border controls
  const [contentMode, setContentMode] = useState<ContentMode>(
    (initialLog?.content_mode as ContentMode) || "stickers"
  );
  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>(
    (initialLog?.background_mode as BackgroundMode) || "transparent"
  );
  const [offsetMm, setOffsetMm] = useState<number>(initialLog?.offset_mm ?? 0.5);
  const [strokeWidthMm, setStrokeWidthMm] = useState<number>(initialLog?.stroke_width_mm ?? 0.35);
  const [autoRotateFit, setAutoRotateFit] = useState<boolean>(
    Boolean(initialLog?.auto_rotate_fit)
  );

  const skipInitialRestoreRef = useRef<boolean>(Boolean(initialLog));

  const [isRendering, setIsRendering] = useState(false);
  const [exportingKind, setExportingKind] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [sheetNameError, setSheetNameError] = useState<string | null>(null);

  const stage1NameInputRef = useRef<HTMLInputElement | null>(null);
  const stage2NameInputRef = useRef<HTMLInputElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const cropCacheRef = useRef<Map<string, CropBounds>>(new Map());
  const contourCacheRef = useRef<Map<string, Point2D[][]>>(new Map());
  const latestContoursRef = useRef<Point2D[][][]>([]);

  // Sync URL query param -> state
  useEffect(() => {
    if (initialCount === 25 || initialCount === 35) {
      setTargetCount(initialCount);
    }
  }, [initialCount]);

  // Restore saved selection for current count mode if available
  useEffect(() => {
    if (!targetCount) return;
    if (skipInitialRestoreRef.current) {
      skipInitialRestoreRef.current = false;
      return;
    }
    setActiveLogId(null);
    setSheetTitle("");
    try {
      const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${targetCount}`);
      if (raw) {
        const ids: string[] = JSON.parse(raw);
        const byId = new Map(stickers.map((s) => [s.id, s]));
        const restored = ids
          .map((id) => byId.get(id))
          .filter((s): s is StudioSticker => Boolean(s))
          .slice(0, targetCount);
        setSelectedStickers(restored);
      } else {
        setSelectedStickers([]);
      }
    } catch {
      setSelectedStickers([]);
    }
    setStage("SELECT");
  }, [targetCount, stickers]);

  const filteredStickers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stickers.filter((s) => {
      if (!includeInactive && !s.is_active) return false;

      if (categoryFilter === "STICKERS_ONLY") {
        if (s.tags.includes("STAMP") || s.tags.includes("POSTER")) return false;
      } else if (categoryFilter === "CR7") {
        if (!s.tags.includes("CR7")) return false;
      } else if (categoryFilter === "VK18") {
        if (!s.tags.includes("VIRATKOHLI")) return false;
      } else if (categoryFilter === "STAMPS") {
        if (!s.tags.includes("STAMP")) return false;
      } else if (categoryFilter === "POSTERS") {
        if (!s.tags.includes("POSTER")) return false;
      }

      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        String(s.slot_number || "").includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [stickers, searchQuery, categoryFilter, includeInactive]);

  const selectionCountsById = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of selectedStickers) {
      map.set(s.id, (map.get(s.id) || 0) + 1);
    }
    return map;
  }, [selectedStickers]);

  const handleChooseCount = (count: SheetCount) => {
    setTargetCount(count);
    router.replace(`/admin/print-studio?count=${count}`);
  };

  const toggleSticker = (sticker: StudioSticker) => {
    if (!targetCount) return;
    setActiveLogId(null);
    const existingIdx = selectedStickers.findIndex((s) => s.id === sticker.id);
    if (existingIdx !== -1) {
      // Remove all copies if clicked again on card body
      setSelectedStickers((prev) => prev.filter((s) => s.id !== sticker.id));
      return;
    }
    if (selectedStickers.length >= targetCount) {
      setStatusNote(`Sheet limit reached (${targetCount}/${targetCount}). Deselect a slot to swap.`);
      setTimeout(() => setStatusNote(null), 2600);
      return;
    }
    setSelectedStickers((prev) => [...prev, sticker]);
  };

  const addDuplicateSticker = (e: React.MouseEvent, sticker: StudioSticker) => {
    e.stopPropagation();
    if (!targetCount) return;
    if (selectedStickers.length >= targetCount) {
      setStatusNote(`Sheet limit reached (${targetCount}/${targetCount}).`);
      setTimeout(() => setStatusNote(null), 2200);
      return;
    }
    setActiveLogId(null);
    setSelectedStickers((prev) => [...prev, sticker]);
  };

  const removeSlotAt = (slotIdx: number) => {
    setActiveLogId(null);
    setSelectedStickers((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  const fillRemainingRandom = () => {
    if (!targetCount) return;
    const needed = targetCount - selectedStickers.length;
    if (needed <= 0) return;

    const alreadyIds = new Set(selectedStickers.map((s) => s.id));
    const unseen = filteredStickers.filter((s) => !alreadyIds.has(s.id));
    const pool = unseen.length >= needed ? unseen : filteredStickers.length > 0 ? filteredStickers : stickers;
    if (pool.length === 0) return;

    const additions: StudioSticker[] = [];
    const shuffled = [...pool].sort(() => 0.5 - Math.random());
    for (let i = 0; i < needed; i++) {
      additions.push(shuffled[i % shuffled.length]);
    }
    setActiveLogId(null);
    setSelectedStickers((prev) => [...prev, ...additions].slice(0, targetCount));
  };

  const requireSheetName = (focusTarget: "STAGE1" | "STAGE2"): string | null => {
    const clean = sheetTitle.trim();
    if (!clean) {
      setSheetNameError("Sheet name is required before saving or downloading.");
      if (focusTarget === "STAGE1") stage1NameInputRef.current?.focus();
      else stage2NameInputRef.current?.focus();
      return null;
    }
    setSheetNameError(null);
    return clean;
  };

  const slugifySheetName = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "sheet";

  const formatExportVariantTag = (format: "PNG" | "PDF" | "SVG" | "DXF") => {
    const modeText =
      contentMode === "stickers"
        ? "STICKERS"
        : contentMode === "cutout"
          ? "CUTOUT"
          : "STICKERS+CUTOUT";
    if (format === "DXF") {
      return `DXF (${offsetMm === 0 ? "0MM" : `+${offsetMm}MM`} CUTOUT)`;
    }
    return `${format} (${modeText} · ${backgroundMode.toUpperCase()})`;
  };

  const syncSheetLog = async (exportFormat: string): Promise<boolean> => {
    if (!targetCount || selectedStickers.length === 0) return false;
    const cleanTitle = requireSheetName(stage === "SELECT" ? "STAGE1" : "STAGE2");
    if (!cleanTitle) return false;

    const payload = {
      id: activeLogId || undefined,
      title: cleanTitle,
      sheet_count: targetCount,
      sticker_ids: selectedStickers.map((s) => s.id),
      background_mode: backgroundMode,
      content_mode: contentMode,
      offset_mm: offsetMm,
      stroke_color: CUTCONTOUR_COLOR,
      stroke_width_mm: strokeWidthMm,
      auto_rotate_fit: autoRotateFit,
      export_format: exportFormat,
    };

    try {
      const res = await fetch("/api/admin/print-sheets", {
        method: activeLogId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const saved: PrintSheetLogRecord = await res.json();
        setActiveLogId(saved.id);
        setSheetLogs((prev) => {
          const exists = prev.some((l) => l.id === saved.id);
          return exists ? prev.map((l) => (l.id === saved.id ? saved : l)) : [saved, ...prev];
        });
        return true;
      }
    } catch (err) {
      console.error("Failed to record sheet log:", err);
    }
    return false;
  };

  const loadLogIntoStudio = (log: PrintSheetLogRecord) => {
    const byId = new Map(stickers.map((s) => [s.id, s]));
    const items = log.sticker_ids
      .map((id) => byId.get(id))
      .filter((s): s is StudioSticker => Boolean(s));
    skipInitialRestoreRef.current = true;
    setTargetCount((log.sheet_count === 25 ? 25 : 35) as SheetCount);
    setSelectedStickers(items);
    setBackgroundMode((log.background_mode as BackgroundMode) || "transparent");
    setContentMode((log.content_mode as ContentMode) || "stickers");
    setOffsetMm(log.offset_mm ?? 0.5);
    setStrokeWidthMm(log.stroke_width_mm ?? 0.35);
    setAutoRotateFit(Boolean(log.auto_rotate_fit));
    setSheetTitle(log.title || "");
    setSheetNameError(null);
    setActiveLogId(log.id);
    setStage("STUDIO");
  };

  const startNewSheet = () => {
    setActiveLogId(null);
    setSelectedStickers([]);
    setSheetTitle("");
    setSheetNameError(null);
    setStage("SELECT");
  };

  const handleSaveSelectionAndBuild = () => {
    if (!targetCount || selectedStickers.length !== targetCount) return;
    if (!requireSheetName("STAGE1")) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEY_PREFIX}${targetCount}`,
        JSON.stringify(selectedStickers.map((s) => s.id))
      );
    } catch {
      // Ignore storage quota errors
    }
    setStage("STUDIO");
  };

  // Render A3 300 DPI sheet whenever Studio parameters change
  useEffect(() => {
    if (stage !== "STUDIO" || !targetCount || selectedStickers.length === 0) return;
    let cancelled = false;

    const run = async () => {
      const canvas = mainCanvasRef.current;
      if (!canvas) return;
      setIsRendering(true);

      const { contoursPerSlot } = await renderA3SheetCanvas({
        canvas,
        stickers: selectedStickers,
        count: targetCount,
        backgroundMode,
        contentMode,
        offsetMm,
        strokeColor: CUTCONTOUR_COLOR,
        strokeWidthMm,
        autoRotateFit,
        cachedImages: imageCacheRef.current,
        cachedCrops: cropCacheRef.current,
        cachedContours: contourCacheRef.current,
      });

      if (cancelled) return;
      latestContoursRef.current = contoursPerSlot;
      setPreviewDataUrl(canvas.toDataURL("image/png"));
      setIsRendering(false);
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [stage, targetCount, selectedStickers, backgroundMode, contentMode, offsetMm, strokeWidthMm, autoRotateFit]);

  const buildCleanArtworkCanvasData = async (): Promise<{
    pngBytes: Uint8Array;
    dataUrl: string;
  }> => {
    const cleanCanvas = document.createElement("canvas");
    await renderA3SheetCanvas({
      canvas: cleanCanvas,
      stickers: selectedStickers,
      count: targetCount || 35,
      backgroundMode,
      contentMode: "stickers",
      offsetMm,
      strokeColor: CUTCONTOUR_COLOR,
      strokeWidthMm,
      autoRotateFit,
      cachedImages: imageCacheRef.current,
      cachedCrops: cropCacheRef.current,
      cachedContours: contourCacheRef.current,
    });
    const pngBlob = await canvasTo300DpiPngBlob(cleanCanvas);
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const dataUrl = cleanCanvas.toDataURL("image/png");
    return { pngBytes, dataUrl };
  };

  const handleDownloadPng = async () => {
    const canvas = mainCanvasRef.current;
    if (!canvas || !targetCount) return;
    const cleanName = requireSheetName("STAGE2");
    if (!cleanName) return;
    setExportingKind("PNG");
    try {
      const blob = await canvasTo300DpiPngBlob(canvas);
      triggerBlobDownload(
        blob,
        `dott-${slugifySheetName(cleanName)}-${targetCount}stickers-${contentMode}-${backgroundMode}-300dpi.png`
      );
      await syncSheetLog(formatExportVariantTag("PNG"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadCutContourPdf = async () => {
    if (!targetCount) return;
    const cleanName = requireSheetName("STAGE2");
    if (!cleanName) return;
    setExportingKind("PDF");
    try {
      const includeArtwork = contentMode !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkCanvasData() : null;
      const pdfBlob = await generateCutContourPdfBlob({
        contoursPerSlot: latestContoursRef.current,
        artworkPngBytes: artwork?.pngBytes || null,
        backgroundMode,
        includeArtwork,
        strokeWidthMm,
      });
      triggerBlobDownload(
        pdfBlob,
        `dott-${slugifySheetName(cleanName)}-${targetCount}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}-${backgroundMode}.pdf`
      );
      await syncSheetLog(formatExportVariantTag("PDF"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadSvg = async () => {
    if (!targetCount) return;
    const cleanName = requireSheetName("STAGE2");
    if (!cleanName) return;
    setExportingKind("SVG");
    try {
      const includeArtwork = contentMode !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkCanvasData() : null;
      const svgBlob = generatePlotterSvgBlob({
        contoursPerSlot: latestContoursRef.current,
        artworkDataUrl: artwork?.dataUrl || null,
        backgroundMode,
        includeArtwork,
        strokeColor: CUTCONTOUR_COLOR,
        strokeWidthMm,
      });
      triggerBlobDownload(
        svgBlob,
        `dott-${slugifySheetName(cleanName)}-${targetCount}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}.svg`
      );
      await syncSheetLog(formatExportVariantTag("SVG"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadDxf = async () => {
    if (!targetCount) return;
    const cleanName = requireSheetName("STAGE2");
    if (!cleanName) return;
    setExportingKind("DXF");
    try {
      const dxfBlob = generatePlotterDxfBlob(latestContoursRef.current);
      triggerBlobDownload(dxfBlob, `dott-${slugifySheetName(cleanName)}-${targetCount}stickers-cutcontour.dxf`);
      await syncSheetLog(formatExportVariantTag("DXF"));
    } finally {
      setExportingKind(null);
    }
  };

  // Landing screen if visited without ?count=25 or ?count=35
  if (!targetCount) {
    return (
      <div className="space-y-8">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 text-xs font-mono text-white/50 hover:text-white mb-3"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> BACK TO ADMIN DASHBOARD
            </Link>
            <h2 className="font-display font-black text-2xl sm:text-3xl tracking-tight">
              PRINT STUDIO // CHOOSE SHEET SIZE
            </h2>
            <p className="text-xs font-mono text-white/50 mt-1">
              Select 25 or 35 stickers to pick directly from the full database and export gridless A3 sheets &amp; cutter files.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <button
            type="button"
            onClick={() => handleChooseCount(25)}
            className="text-left border border-white/15 hover:border-[#b4ff39] bg-[#111] p-8 transition-all cursor-pointer group"
          >
            <div className="text-[10px] font-pixel text-[#b4ff39] tracking-widest mb-2">
              5 × 5 GRIDLESS ARRANGEMENT
            </div>
            <div className="font-display font-black text-3xl text-white group-hover:text-[#b4ff39] transition-colors mb-2">
              25 STICKERS SHEET →
            </div>
            <p className="text-xs font-mono text-white/50">
              Max A3 (297×420 mm) · 52.0×76.6 mm auto-trimmed cells · 7.5 mm gap · Zero grid lines
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleChooseCount(35)}
            className="text-left border border-white/15 hover:border-[#b4ff39] bg-[#111] p-8 transition-all cursor-pointer group"
          >
            <div className="text-[10px] font-pixel text-[#b4ff39] tracking-widest mb-2">
              5 × 7 GRIDLESS ARRANGEMENT
            </div>
            <div className="font-display font-black text-3xl text-white group-hover:text-[#b4ff39] transition-colors mb-2">
              35 STICKERS SHEET →
            </div>
            <p className="text-xs font-mono text-white/50">
              Max A3 (297×420 mm) · 52.0×52.6 mm auto-trimmed cells · 7.5 mm gap · Zero grid lines
            </p>
          </button>
        </div>

        <div className="bg-[#111] border border-white/15 p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-mono font-bold tracking-wider text-white">
            <History className="w-4 h-4 text-[#b4ff39]" />
            <span>GENERATED SHEETS LOG ({sheetLogs.length})</span>
          </div>
          <PrintSheetHistoryPanel
            logs={sheetLogs}
            stickers={stickers}
            onSelectLogForStudio={loadLogIntoStudio}
            onLogUpdated={(updated) =>
              setSheetLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
            }
          />
        </div>
      </div>
    );
  }

  const activeLogRecord = activeLogId ? sheetLogs.find((l) => l.id === activeLogId) || null : null;

  return (
    <div className="space-y-5 sm:space-y-6 pb-20 min-w-0">
      {/* Studio Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#111] border border-white/15 p-3.5 sm:p-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <Link
            href="/admin"
            className="border border-white/20 hover:border-white text-white/70 hover:text-white px-2.5 sm:px-3 py-2 text-xs font-mono flex items-center gap-1.5 transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>ADMIN</span>
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-[#b4ff39] shrink-0" />
              <h2 className="font-display font-black text-base sm:text-xl tracking-wide truncate">
                PRINT STUDIO — {targetCount} STICKERS A3
              </h2>
            </div>
            <p className="text-[10px] sm:text-[11px] font-mono text-white/50 break-words">
              Max A3 (297×420 mm @ 300 DPI) · 5×{targetCount === 25 ? 5 : 7} ·{" "}
              {getSheetLayout(targetCount).cellWMm.toFixed(1)}×{getSheetLayout(targetCount).cellHMm.toFixed(1)} mm · 7.5 mm gap · CutContour
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[10px] font-mono text-white/40 uppercase mr-1">Mode:</span>
          {([25, 35] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => handleChooseCount(cnt)}
              className={`px-3 py-1.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${
                targetCount === cnt
                  ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                  : "bg-black text-white/60 border-white/20 hover:text-white"
              }`}
            >
              {cnt} STICKERS
            </button>
          ))}
        </div>
      </div>

      {/* Stage Stepper */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono">
        {activeLogId ? (
          <div className="px-3.5 py-2 border border-[#b4ff39]/40 bg-[#b4ff39]/10 text-[#b4ff39] flex items-center gap-1.5 font-bold">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>1. STICKERS LOCKED IN LOG</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setStage("SELECT")}
            className={`px-3.5 sm:px-4 py-2 border transition-colors cursor-pointer ${
              stage === "SELECT"
                ? "bg-white text-black border-white font-bold"
                : "bg-[#111] text-white/70 border-white/20 hover:text-white"
            }`}
          >
            1. PICK {targetCount} STICKERS ({selectedStickers.length}/{targetCount})
          </button>
        )}
        <span className="text-white/30 hidden sm:inline">→</span>
        <button
          type="button"
          disabled={selectedStickers.length !== targetCount}
          onClick={handleSaveSelectionAndBuild}
          className={`px-3.5 sm:px-4 py-2 border transition-colors ${
            stage === "STUDIO"
              ? "bg-[#b4ff39] text-black border-[#b4ff39] font-bold cursor-pointer"
              : selectedStickers.length === targetCount
                ? "bg-[#111] text-[#b4ff39] border-[#b4ff39]/50 hover:bg-[#b4ff39]/10 cursor-pointer"
                : "bg-[#111] text-white/30 border-white/10 cursor-not-allowed"
          }`}
        >
          2. SHEET STUDIO &amp; DOWNLOADS
        </button>
        {activeLogId && (
          <button
            type="button"
            onClick={startNewSheet}
            className="px-3.5 py-2 border border-white/25 bg-black hover:bg-white hover:text-black text-white font-bold transition-colors cursor-pointer"
          >
            + START NEW SHEET
          </button>
        )}
        <button
          type="button"
          onClick={() => setStage("HISTORY")}
          className={`sm:ml-auto w-full sm:w-auto justify-center px-3.5 sm:px-4 py-2 border transition-colors flex items-center gap-2 cursor-pointer ${
            stage === "HISTORY"
              ? "bg-[#b4ff39] text-black border-[#b4ff39] font-bold"
              : "bg-[#111] text-white/80 border-white/20 hover:border-[#b4ff39] hover:text-[#b4ff39]"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>GENERATED SHEETS LOG ({sheetLogs.length})</span>
        </button>
      </div>

      {/* ================= STAGE 1: DATABASE STICKER PICKER ================= */}
      {stage === "SELECT" && (
        <div className="space-y-5">
          {/* Selected Progress & Tray */}
          <div className="bg-[#111] border border-white/15 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-bold tracking-wider">
                  SELECTED: <span className="text-[#b4ff39]">{selectedStickers.length}</span> / {targetCount}
                </span>
                {statusNote && (
                  <span className="text-[11px] font-mono text-amber-400">{statusNote}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fillRemainingRandom}
                  disabled={selectedStickers.length >= targetCount}
                  className="bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white text-xs font-mono font-bold px-3 py-2 flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#b4ff39]" />
                  <span>FILL REMAINING RANDOM</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStickers([]);
                    setActiveLogId(null);
                  }}
                  disabled={selectedStickers.length === 0}
                  className="bg-white/5 hover:bg-red-500/20 disabled:opacity-30 text-white/70 hover:text-red-300 text-xs font-mono px-3 py-2 flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>CLEAR</span>
                </button>
                <button
                  type="button"
                  disabled={selectedStickers.length !== targetCount}
                  onClick={handleSaveSelectionAndBuild}
                  className="bg-[#b4ff39] hover:bg-white disabled:bg-white/10 disabled:text-white/30 text-black font-mono font-black text-xs px-5 py-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {selectedStickers.length === targetCount
                    ? `BUILD SHEET STUDIO →`
                    : `SELECT ${targetCount - selectedStickers.length} MORE`}
                </button>
              </div>
            </div>

            {/* Required Sheet Name Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-white/10">
              <label className="text-[11px] font-mono font-bold text-white/80 shrink-0">
                SHEET NAME <span className="text-red-400">*</span>
              </label>
              <input
                ref={stage1NameInputRef}
                type="text"
                value={sheetTitle}
                onChange={(e) => {
                  setSheetTitle(e.target.value);
                  if (e.target.value.trim()) setSheetNameError(null);
                }}
                placeholder={`Enter required sheet name (e.g. A3 ${targetCount} Drop #1)...`}
                className={`flex-1 bg-black border px-3 py-2 text-xs font-mono text-white outline-none ${
                  sheetNameError && !sheetTitle.trim()
                    ? "border-red-500"
                    : "border-white/25 focus:border-[#b4ff39]"
                }`}
              />
              {sheetNameError && (
                <span className="text-[11px] font-mono text-red-400">{sheetNameError}</span>
              )}
            </div>

            {/* Visual Slot Strip */}
            <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-1.5 pt-2 border-t border-white/10">
              {Array.from({ length: targetCount }).map((_, idx) => {
                const item = selectedStickers[idx];
                return item ? (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => removeSlotAt(idx)}
                    title={`#${idx + 1}: ${item.name} (click to remove)`}
                    className="aspect-square bg-black border border-[#b4ff39]/60 p-1 relative group cursor-pointer hover:border-red-400"
                  >
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute top-0 left-0 bg-black/80 text-[8px] font-mono px-1 text-[#b4ff39]">
                      {idx + 1}
                    </span>
                    <span className="absolute inset-0 bg-red-500/80 hidden group-hover:flex items-center justify-center text-white">
                      <X className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ) : (
                  <div
                    key={`empty-${idx}`}
                    className="aspect-square bg-black/40 border border-dashed border-white/15 flex items-center justify-center text-[9px] font-mono text-white/25"
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Database Search & Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111] border border-white/15 p-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search full database (${stickers.length} stickers) by name, slot #, or tag...`}
                className="w-full bg-black border border-white/20 focus:border-[#b4ff39] outline-none pl-9 pr-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["ALL", "ALL DB"],
                  ["STICKERS_ONLY", "STICKERS ONLY"],
                  ["CR7", "CR7"],
                  ["VK18", "VK-18"],
                  ["STAMPS", "STAMPS"],
                  ["POSTERS", "POSTERS"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategoryFilter(key)}
                  className={`px-2.5 py-1.5 text-[10px] font-mono font-bold border cursor-pointer transition-colors ${
                    categoryFilter === key
                      ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                      : "bg-black text-white/60 border-white/15 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}

              <label className="ml-2 flex items-center gap-1.5 text-[10px] font-mono text-white/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInactive}
                  onChange={(e) => setIncludeInactive(e.target.checked)}
                  className="accent-[#b4ff39]"
                />
                SHOW INACTIVE
              </label>
            </div>
          </div>

          {/* Full Sticker Database Grid */}
          <div className="text-[11px] font-mono text-white/40">
            Showing {filteredStickers.length} stickers from database · Click any sticker to select, or use{" "}
            <span className="text-white/70">+1</span> to add duplicate copies.
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
            {filteredStickers.map((sticker) => {
              const qty = selectionCountsById.get(sticker.id) || 0;
              const isSelected = qty > 0;
              return (
                <div
                  key={sticker.id}
                  onClick={() => toggleSticker(sticker)}
                  className={`border p-2.5 flex flex-col justify-between cursor-pointer transition-all relative select-none ${
                    isSelected
                      ? "bg-[#b4ff39]/10 border-[#b4ff39] shadow-[0_0_15px_rgba(180,255,57,0.15)]"
                      : "bg-[#111] border-white/10 hover:border-white/40"
                  }`}
                >
                  <div className="flex items-center justify-between text-[9px] font-mono mb-1.5">
                    <span className="text-white/40">
                      #{sticker.slot_number ?? "—"}
                    </span>
                    <div className="flex items-center gap-1">
                      {isSelected && (
                        <button
                          type="button"
                          onClick={(e) => addDuplicateSticker(e, sticker)}
                          title="Add another copy of this sticker to the sheet"
                          className="bg-white/15 hover:bg-[#b4ff39] hover:text-black text-white px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          <span>1</span>
                        </button>
                      )}
                      {isSelected && (
                        <span className="bg-[#b4ff39] text-black font-black px-1.5 py-0.5 rounded flex items-center gap-0.5">
                          <Check className="w-2.5 h-2.5" />
                          {qty > 1 ? `×${qty}` : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="aspect-square flex items-center justify-center bg-black/40 p-1.5 mb-2">
                    <img
                      src={sticker.image_url}
                      alt={sticker.name}
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="text-[10px] font-mono text-white/85 truncate" title={sticker.name}>
                    {sticker.name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= STAGE 2: GRIDLESS SHEET STUDIO & EXPORTS ================= */}
      {stage === "STUDIO" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Hidden full-res 3508x4961 rendering canvas */}
          <canvas ref={mainCanvasRef} className="hidden" />

          {/* Left: High-Res A3 Preview */}
          <div className="lg:col-span-7 bg-[#111] border border-white/15 p-3 sm:p-4 flex flex-col items-center min-w-0">
            <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-3 text-xs font-mono">
              {activeLogId ? (
                <span className="text-[#b4ff39] flex items-center gap-1.5 font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>STICKERS LOCKED ({selectedStickers.length})</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setStage("SELECT")}
                  className="text-white/70 hover:text-[#b4ff39] flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> EDIT SELECTION ({selectedStickers.length})
                </button>
              )}
              <span className="text-white/40 text-[10px] sm:text-[11px]">
                NO GRID LINES · 3508×4961 px (A3 300 DPI)
              </span>
            </div>

            <div
              className="relative w-full max-w-[560px] aspect-[3508/4961] border border-white/25 shadow-2xl overflow-hidden flex items-center justify-center"
              style={
                backgroundMode === "transparent"
                  ? {
                      backgroundImage:
                        "linear-gradient(45deg, #1b1b1e 25%, transparent 25%), linear-gradient(-45deg, #1b1b1e 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1b1e 75%), linear-gradient(-45deg, transparent 75%, #1b1b1e 75%)",
                      backgroundSize: "24px 24px",
                      backgroundPosition: "0 0, 0 12px, 12px -12px, -12px 0",
                      backgroundColor: "#26262a",
                    }
                  : backgroundMode === "white"
                    ? { backgroundColor: "#FFFFFF" }
                    : { backgroundColor: "#000000" }
              }
            >
              {isRendering && (
                <div className="absolute inset-0 z-20 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
                  <RefreshCw className="w-7 h-7 text-[#b4ff39] animate-spin" />
                  <span className="text-xs font-mono tracking-widest text-white">
                    TRACING CONTOURS &amp; RENDERING 300 DPI SHEET...
                  </span>
                </div>
              )}

              {previewDataUrl && (
                <img
                  src={previewDataUrl}
                  alt={`A3 ${targetCount}-sticker sheet preview`}
                  className="w-full h-full object-contain block"
                />
              )}
            </div>
          </div>

          {/* Right: Options & Plotter Export Formats */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Mandatory Sheet Name (auto-saved & locked on first download) */}
            <div className="bg-[#111] border border-white/15 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[10px] font-mono font-bold text-white/80 tracking-wider">
                  SHEET NAME <span className="text-red-400">* REQUIRED TO DOWNLOAD</span>
                </label>
                {activeLogRecord && (
                  <span className="text-[10px] font-mono text-[#b4ff39] font-bold">
                    ✓ LOGGED · {activeLogRecord.download_count || 1}× DOWNLOADED
                  </span>
                )}
              </div>
              <input
                ref={stage2NameInputRef}
                type="text"
                readOnly={Boolean(activeLogId)}
                value={sheetTitle}
                onChange={(e) => {
                  setSheetTitle(e.target.value);
                  if (e.target.value.trim()) setSheetNameError(null);
                }}
                placeholder={`Enter sheet name (e.g. A3 ${targetCount} Drop #1)...`}
                className={`w-full bg-black border outline-none px-3 py-2 text-xs font-mono text-white ${
                  activeLogId
                    ? "border-[#b4ff39]/40 text-white/80 cursor-not-allowed"
                    : sheetNameError && !sheetTitle.trim()
                      ? "border-red-500"
                      : "border-white/25 focus:border-[#b4ff39]"
                }`}
              />
              {sheetNameError && (
                <div className="text-[11px] font-mono text-red-400">{sheetNameError}</div>
              )}
              <div className="text-[10px] font-mono text-white/40">
                {activeLogId
                  ? "Batch stickers & name are locked in Generated Sheets Log. Re-download any format below — each download timestamp is recorded."
                  : "Generates one permanent log entry on first download; subsequent downloads add timestamps & variants to that log."}
              </div>
            </div>

            {/* Layer / Content Mode */}
            <div className="bg-[#111] border border-white/15 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-white/80 tracking-wider">
                <Layers className="w-4 h-4 text-[#b4ff39]" />
                <span>1. SHEET CONTENT MODE</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    ["stickers", "STICKERS ONLY", "Gridless artwork"],
                    ["cutout", "CUTOUT BORDER ONLY", "Die-cut outline only"],
                    ["both", "STICKERS + CUTOUT", "Art + cut preview"],
                  ] as const
                ).map(([mode, title, sub]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setContentMode(mode)}
                    className={`p-2.5 border text-left transition-all cursor-pointer ${
                      contentMode === mode
                        ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                        : "bg-black text-white border-white/15 hover:border-white/40"
                    }`}
                  >
                    <div className="text-[11px] font-mono font-bold leading-tight">{title}</div>
                    <div
                      className={`text-[9px] font-mono mt-0.5 ${
                        contentMode === mode ? "text-black/70" : "text-white/45"
                      }`}
                    >
                      {sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Background Mode */}
            <div className="bg-[#111] border border-white/15 p-4 space-y-3">
              <div className="text-xs font-mono font-bold text-white/80 tracking-wider">
                2. SHEET BACKGROUND
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["transparent", "TRANSPARENT", "No background"],
                    ["white", "WHITE BG", "#FFFFFF sheet"],
                    ["black", "BLACK BG", "#000000 sheet"],
                  ] as const
                ).map(([bg, title, sub]) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setBackgroundMode(bg)}
                    className={`p-2.5 border text-left transition-all cursor-pointer ${
                      backgroundMode === bg
                        ? "bg-white text-black border-white"
                        : "bg-black text-white border-white/15 hover:border-white/40"
                    }`}
                  >
                    <div className="text-[11px] font-mono font-bold">{title}</div>
                    <div
                      className={`text-[9px] font-mono mt-0.5 ${
                        backgroundMode === bg ? "text-black/70" : "text-white/45"
                      }`}
                    >
                      {sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Cutout Border Controls */}
            <div className="bg-[#111] border border-white/15 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-white/80 tracking-wider">
                <Scissors className="w-4 h-4 text-[#b4ff39]" />
                <span>3. CUTOUT BORDER SETTINGS</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                <div>
                  <div className="text-[10px] text-white/45 mb-1.5">CUTOUT GAP / OFFSET</div>
                  <div className="flex gap-1">
                    {[0.5, 1.0, 1.5, 0].map((mm) => (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => setOffsetMm(mm)}
                        className={`flex-1 py-1.5 border text-[10px] font-bold cursor-pointer ${
                          offsetMm === mm
                            ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                            : "bg-black text-white/70 border-white/15"
                        }`}
                      >
                        {mm === 0 ? "0mm" : `+${mm}mm`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] text-white/45 mb-1.5">STROKE WIDTH</div>
                  <div className="flex gap-1">
                    {[0.25, 0.35, 0.8].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setStrokeWidthMm(w)}
                        className={`flex-1 py-1.5 border text-[10px] font-bold cursor-pointer ${
                          strokeWidthMm === w
                            ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                            : "bg-black text-white/70 border-white/15"
                        }`}
                      >
                        {w}mm
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-[10px] text-white/45">ROTATE WIDE STICKERS FOR MAX A3 FIT:</span>
                <button
                  type="button"
                  onClick={() => setAutoRotateFit((v) => !v)}
                  className={`px-3 py-1.5 border text-[10px] font-bold cursor-pointer transition-colors ${
                    autoRotateFit
                      ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                      : "bg-black text-white/70 border-white/15 hover:border-white/40"
                  }`}
                >
                  {autoRotateFit ? "✓ AUTO-ROTATE 90° ON" : "AUTO-ROTATE 90° OFF"}
                </button>
              </div>

              <div className="text-[10px] font-mono text-white/45 flex items-center gap-2 pt-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF00FF] inline-block shrink-0" />
                <span>CUTOUT VECTOR STROKE: FIXED SPOT COLOR CUTCONTOUR (#FF00FF)</span>
              </div>
            </div>

            {/* Download Panel: Raster PNG + Cutter/Printer Machine Formats */}
            <div className="bg-[#111] border border-[#b4ff39]/40 p-4 space-y-3">
              <div className="text-xs font-mono font-bold text-[#b4ff39] tracking-wider">
                4. DOWNLOAD SHEET &amp; CUTTING MACHINE FILES
              </div>

              {/* 300 DPI PNG Download */}
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={isRendering || exportingKind !== null || !previewDataUrl}
                className="w-full bg-[#b4ff39] hover:bg-white disabled:opacity-50 text-black font-mono font-black text-xs px-4 py-3 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Download className="w-4 h-4" />
                  <span>
                    {exportingKind === "PNG"
                      ? "EXPORTING PNG..."
                      : `DOWNLOAD 300 DPI PNG (${backgroundMode.toUpperCase()})`}
                  </span>
                </span>
                <span className="text-[10px] opacity-75">3508×4961 px</span>
              </button>

              {/* Standard Plotter / Printer Vector Formats */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="text-[10px] font-mono text-white/50 uppercase">
                  Cutout Border Standard Printer &amp; Plotter Formats:
                </div>

                {/* PDF CutContour Spot Color */}
                <button
                  type="button"
                  onClick={handleDownloadCutContourPdf}
                  disabled={isRendering || exportingKind !== null}
                  className="w-full bg-black hover:bg-white/10 border border-white/25 hover:border-[#FF00FF] text-white font-mono text-left px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-xs font-bold flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#FF00FF]" />
                      <span>
                        {exportingKind === "PDF"
                          ? "GENERATING CUTCONTOUR PDF..."
                          : "PDF — CUTCONTOUR SPOT COLOR (.pdf)"}
                      </span>
                    </div>
                    <div className="text-[10px] text-white/45 mt-0.5">
                      {contentMode === "cutout"
                        ? "Vector CutContour spot-color lines only · Roland / Mimaki / Graphtec / RIP"
                        : "Clean artwork + /CutContour spot-color vector layer · Commercial Print & Cut"}
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-white/60 shrink-0" />
                </button>

                {/* SVG Vector */}
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  disabled={isRendering || exportingKind !== null}
                  className="w-full bg-black hover:bg-white/10 border border-white/25 hover:border-[#b4ff39] text-white font-mono text-left px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-xs font-bold flex items-center gap-2">
                      <FileCode2 className="w-4 h-4 text-[#b4ff39]" />
                      <span>
                        {exportingKind === "SVG"
                          ? "GENERATING PLOTTER SVG..."
                          : "SVG — VECTOR CUT PATH (.svg)"}
                      </span>
                    </div>
                    <div className="text-[10px] text-white/45 mt-0.5">
                      {contentMode === "cutout"
                        ? "297×420mm pure <g id='CutContour'> paths · Cricut / Silhouette / Illustrator"
                        : "Layered Artwork + <g id='CutContour'> vectors · Cricut / Silhouette / CorelDRAW"}
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-white/60 shrink-0" />
                </button>

                {/* DXF Cutter */}
                <button
                  type="button"
                  onClick={handleDownloadDxf}
                  disabled={isRendering || exportingKind !== null}
                  className="w-full bg-black hover:bg-white/10 border border-white/25 hover:border-cyan-400 text-white font-mono text-left px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div>
                    <div className="text-xs font-bold flex items-center gap-2">
                      <Scissors className="w-4 h-4 text-cyan-400" />
                      <span>
                        {exportingKind === "DXF"
                          ? "GENERATING DXF..."
                          : "DXF — CUTTING MACHINE CAD (.dxf)"}
                      </span>
                    </div>
                    <div className="text-[10px] text-white/45 mt-0.5">
                      Closed POLYLINE cut borders in mm · Silhouette Basic / Laser / CNC / Plotters
                    </div>
                  </div>
                  <Download className="w-4 h-4 text-white/60 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= STAGE 3: GENERATED SHEETS HISTORY LOG ================= */}
      {stage === "HISTORY" && (
        <div className="space-y-4">
          <div className="bg-[#111] border border-white/15 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-mono font-bold text-white">
                GENERATED STICKER SHEETS LOG ({sheetLogs.length})
              </h3>
              <p className="text-xs font-mono text-white/50">
                View any past 25 or 35 sticker sheet, inspect its full preview, or download again in PNG / PDF / SVG / DXF.
              </p>
            </div>
            <button
              type="button"
              onClick={startNewSheet}
              className="bg-[#b4ff39] hover:bg-white text-black font-mono font-black text-xs px-4 py-2 cursor-pointer"
            >
              + CREATE NEW SHEET
            </button>
          </div>
          <PrintSheetHistoryPanel
            logs={sheetLogs}
            stickers={stickers}
            onSelectLogForStudio={loadLogIntoStudio}
            onLogUpdated={(updated) =>
              setSheetLogs((prev) => prev.map((l) => (l.id === updated.id ? updated : l)))
            }
          />
        </div>
      )}
    </div>
  );
}
