"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  Scissors,
  X,
} from "lucide-react";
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
  renderA3SheetCanvas,
} from "@/lib/print-studio-engine";

export const CUTCONTOUR_COLOR = "#FF00FF";

export interface DownloadHistoryEntry {
  format: string;
  downloaded_at: string;
}

export interface PrintSheetLogRecord {
  id: string;
  title: string | null;
  sheet_count: number;
  sticker_ids: string[];
  background_mode: string;
  content_mode: string;
  offset_mm: number;
  stroke_color: string;
  stroke_width_mm: number;
  auto_rotate_fit: boolean;
  export_format: string;
  download_count?: number;
  download_history?: unknown;
  created_by: string | null;
  created_at: string | Date;
}

export interface HistoryStickerRef {
  id: string;
  name: string;
  image_url: string;
  slot_number?: number | null;
}

interface PrintSheetHistoryPanelProps {
  logs: PrintSheetLogRecord[];
  stickers: HistoryStickerRef[];
  onSelectLogForStudio?: (log: PrintSheetLogRecord) => void;
  onLogUpdated?: (updated: PrintSheetLogRecord) => void;
  compactLimit?: number;
}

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

export function formatIstDateTime(input: string | Date) {
  try {
    const d = new Date(input);
    const datePart = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(d);
    const timePart = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(d);
    return `${datePart} at ${timePart.toUpperCase()} IST`;
  } catch {
    return String(input);
  }
}

export function parseDownloadHistory(raw: unknown): DownloadHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is { format: string; downloaded_at: string } =>
      Boolean(x && typeof x === "object" && "format" in x && "downloaded_at" in x)
    )
    .map((x) => ({
      format: String(x.format),
      downloaded_at: String(x.downloaded_at),
    }));
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "sheet"
  );
}

export default function PrintSheetHistoryPanel({
  logs,
  stickers,
  onSelectLogForStudio,
  onLogUpdated,
  compactLimit,
}: PrintSheetHistoryPanelProps) {
  const [viewingLog, setViewingLog] = useState<PrintSheetLogRecord | null>(null);
  const [modalBg, setModalBg] = useState<BackgroundMode>("transparent");
  const [modalContent, setModalContent] = useState<ContentMode>("stickers");
  const [modalStroke, setModalStroke] = useState<"#FF00FF" | "#000000">(CUTCONTOUR_COLOR);
  const [isRenderingModal, setIsRenderingModal] = useState(false);
  const [exportingKind, setExportingKind] = useState<string | null>(null);
  const [modalPreviewUrl, setModalPreviewUrl] = useState<string | null>(null);
  const [openTimelineIds, setOpenTimelineIds] = useState<Record<string, boolean>>({});

  const toggleTimeline = (logId: string) => {
    setOpenTimelineIds((prev) => ({ ...prev, [logId]: !prev[logId] }));
  };

  const modalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const cropCacheRef = useRef<Map<string, CropBounds>>(new Map());
  const contourCacheRef = useRef<Map<string, Point2D[][]>>(new Map());
  const modalContoursRef = useRef<Point2D[][][]>([]);

  const stickerById = useMemo(() => {
    const map = new Map<string, HistoryStickerRef>();
    for (const s of stickers) map.set(s.id, s);
    return map;
  }, [stickers]);

  const visibleLogs = compactLimit ? logs.slice(0, compactLimit) : logs;

  const resolveLogStickers = (log: PrintSheetLogRecord): HistoryStickerRef[] => {
    return log.sticker_ids
      .map((id) => stickerById.get(id))
      .filter((s): s is HistoryStickerRef => Boolean(s));
  };

  const openViewerModal = (log: PrintSheetLogRecord) => {
    setViewingLog(log);
    setModalBg((log.background_mode as BackgroundMode) || "transparent");
    setModalContent((log.content_mode as ContentMode) || "stickers");
    setModalStroke(log.stroke_color === "#000000" ? "#000000" : CUTCONTOUR_COLOR);
  };

  useEffect(() => {
    if (!viewingLog) {
      setModalPreviewUrl(null);
      return;
    }
    let cancelled = false;

    const renderLog = async () => {
      const canvas = modalCanvasRef.current;
      if (!canvas) return;
      const items = resolveLogStickers(viewingLog);
      if (items.length === 0) return;

      setIsRenderingModal(true);
      const { contoursPerSlot } = await renderA3SheetCanvas({
        canvas,
        stickers: items,
        count: (viewingLog.sheet_count === 25 ? 25 : 35) as SheetCount,
        backgroundMode: modalBg,
        contentMode: modalContent,
        offsetMm: viewingLog.offset_mm ?? 0.5,
        strokeColor: modalStroke,
        strokeWidthMm: viewingLog.stroke_width_mm ?? 0.35,
        autoRotateFit: Boolean(viewingLog.auto_rotate_fit),
        cachedImages: imageCacheRef.current,
        cachedCrops: cropCacheRef.current,
        cachedContours: contourCacheRef.current,
      });

      if (cancelled) return;
      modalContoursRef.current = contoursPerSlot;
      setModalPreviewUrl(canvas.toDataURL("image/png"));
      setIsRenderingModal(false);
    };

    renderLog();
    return () => {
      cancelled = true;
    };
  }, [viewingLog, modalBg, modalContent, modalStroke, stickerById]);

  const recordRedownload = async (log: PrintSheetLogRecord, variantTag: string) => {
    try {
      const res = await fetch("/api/admin/print-sheets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: log.id,
          background_mode: modalBg,
          content_mode: modalContent,
          stroke_color: modalStroke,
          export_format: variantTag,
        }),
      });
      if (res.ok) {
        const updated: PrintSheetLogRecord = await res.json();
        setViewingLog(updated);
        onLogUpdated?.(updated);
      }
    } catch (err) {
      console.error("Failed to log re-download:", err);
    }
  };

  const formatVariantTag = (log: PrintSheetLogRecord, format: "PNG" | "PDF" | "SVG" | "DXF") => {
    const modeText =
      modalContent === "stickers"
        ? "STICKERS"
        : modalContent === "cutout"
          ? "CUTOUT"
          : "STICKERS+CUTOUT";
    if (format === "DXF") {
      return `DXF (${log.offset_mm === 0 ? "0MM" : `+${log.offset_mm}MM`} CUTOUT)`;
    }
    return `${format} (${modeText} · ${modalBg.toUpperCase()})`;
  };

  const buildCleanArtworkData = async (log: PrintSheetLogRecord) => {
    const cleanCanvas = document.createElement("canvas");
    const items = resolveLogStickers(log);
    await renderA3SheetCanvas({
      canvas: cleanCanvas,
      stickers: items,
      count: (log.sheet_count === 25 ? 25 : 35) as SheetCount,
      backgroundMode: modalBg,
      contentMode: "stickers",
      offsetMm: log.offset_mm ?? 0.5,
      strokeColor: CUTCONTOUR_COLOR,
      strokeWidthMm: log.stroke_width_mm ?? 0.35,
      autoRotateFit: Boolean(log.auto_rotate_fit),
      cachedImages: imageCacheRef.current,
      cachedCrops: cropCacheRef.current,
      cachedContours: contourCacheRef.current,
    });
    const blob = await canvasTo300DpiPngBlob(cleanCanvas);
    return {
      pngBytes: new Uint8Array(await blob.arrayBuffer()),
      dataUrl: cleanCanvas.toDataURL("image/png"),
    };
  };

  const handleModalDownloadPng = async () => {
    if (!viewingLog || !modalCanvasRef.current) return;
    setExportingKind("PNG");
    try {
      const blob = await canvasTo300DpiPngBlob(modalCanvasRef.current);
      const slug = slugify(viewingLog.title || `sheet-${viewingLog.sheet_count}`);
      triggerBlobDownload(
        blob,
        `dott-${slug}-${viewingLog.sheet_count}stickers-${modalContent}-${modalBg}-300dpi.png`
      );
      await recordRedownload(viewingLog, formatVariantTag(viewingLog, "PNG"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadPdf = async () => {
    if (!viewingLog) return;
    setExportingKind("PDF");
    try {
      const includeArtwork = modalContent !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkData(viewingLog) : null;
      const pdfBlob = await generateCutContourPdfBlob({
        contoursPerSlot: modalContoursRef.current,
        artworkPngBytes: artwork?.pngBytes || null,
        backgroundMode: modalBg,
        includeArtwork,
        strokeWidthMm: viewingLog.stroke_width_mm ?? 0.35,
        strokeColor: modalStroke,
      });
      const slug = slugify(viewingLog.title || `sheet-${viewingLog.sheet_count}`);
      triggerBlobDownload(
        pdfBlob,
        `dott-${slug}-${viewingLog.sheet_count}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}-${modalBg}.pdf`
      );
      await recordRedownload(viewingLog, formatVariantTag(viewingLog, "PDF"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadSvg = async () => {
    if (!viewingLog) return;
    setExportingKind("SVG");
    try {
      const includeArtwork = modalContent !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkData(viewingLog) : null;
      const svgBlob = generatePlotterSvgBlob({
        contoursPerSlot: modalContoursRef.current,
        artworkDataUrl: artwork?.dataUrl || null,
        backgroundMode: modalBg,
        includeArtwork,
        strokeColor: modalStroke,
        strokeWidthMm: viewingLog.stroke_width_mm ?? 0.35,
      });
      const slug = slugify(viewingLog.title || `sheet-${viewingLog.sheet_count}`);
      triggerBlobDownload(
        svgBlob,
        `dott-${slug}-${viewingLog.sheet_count}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}.svg`
      );
      await recordRedownload(viewingLog, formatVariantTag(viewingLog, "SVG"));
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadDxf = async () => {
    if (!viewingLog) return;
    setExportingKind("DXF");
    try {
      const dxfBlob = generatePlotterDxfBlob(modalContoursRef.current);
      const slug = slugify(viewingLog.title || `sheet-${viewingLog.sheet_count}`);
      triggerBlobDownload(dxfBlob, `dott-${slug}-${viewingLog.sheet_count}stickers-cutcontour.dxf`);
      await recordRedownload(viewingLog, formatVariantTag(viewingLog, "DXF"));
    } finally {
      setExportingKind(null);
    }
  };

  if (logs.length === 0) {
    return (
      <div className="bg-[#111] border border-white/10 p-6 sm:p-8 text-center">
        <Printer className="w-8 h-8 text-white/25 mx-auto mb-3" />
        <div className="text-sm font-mono font-bold text-white/70 mb-1">
          NO GENERATED STICKER SHEETS IN LOG YET
        </div>
        <p className="text-xs font-mono text-white/40">
          Pick 25 or 35 stickers in Print Studio, enter a sheet name, and download any format to record it here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {visibleLogs.map((log) => {
        const items = resolveLogStickers(log);
        const dlHistory = parseDownloadHistory(log.download_history);
        const dlCount = Math.max(log.download_count || 0, dlHistory.length, 1);

        return (
          <div
            key={log.id}
            className="bg-[#111] border border-white/15 hover:border-white/30 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
          >
            {/* Left Info & Mini Thumb Strip */}
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-[#b4ff39] text-black font-mono font-black text-[10px] px-2 py-0.5">
                  {log.sheet_count} STICKERS
                </span>
                <span className="text-xs sm:text-sm font-mono font-bold text-white break-words">
                  {log.title || `A3 ${log.sheet_count}-Sticker Batch`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                <span className="text-[#b4ff39]/90 bg-black border border-white/10 px-2 py-0.5">
                  CREATED: {formatIstDateTime(log.created_at)}
                </span>
                {dlCount > 1 ? (
                  <button
                    type="button"
                    onClick={() => toggleTimeline(log.id)}
                    className="inline-flex items-center gap-1.5 text-white bg-white/10 hover:bg-white/20 border border-white/25 px-2.5 py-0.5 font-bold cursor-pointer transition-colors"
                  >
                    <span>DOWNLOADED: {dlCount} TIMES</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${
                        openTimelineIds[log.id] ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                ) : (
                  <span className="text-white bg-white/10 border border-white/20 px-2 py-0.5 font-bold">
                    DOWNLOADED: 1 TIME
                  </span>
                )}
                <span className="bg-black border border-white/15 text-white/60 px-2 py-0.5">
                  BLEED: {log.offset_mm === 0 ? "0mm" : `+${log.offset_mm}mm`}
                </span>
              </div>

              {/* Download Timeline Dropdown (shown when downloaded more than once) */}
              {dlCount > 1 && openTimelineIds[log.id] && (
                <div className="bg-black/80 border border-white/20 p-2.5 space-y-1.5 max-w-xl">
                  <div className="text-[10px] font-mono font-bold text-[#b4ff39] tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />
                    <span>DOWNLOAD TIMELINE ({dlCount})</span>
                  </div>
                  <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                    {dlHistory.length > 0 ? (
                      dlHistory
                        .slice()
                        .reverse()
                        .map((entry, idx, arr) => (
                          <div
                            key={`${log.id}-tl-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono border-b border-white/10 last:border-b-0 pb-1 last:pb-0"
                          >
                            <span className="text-white/90 font-bold">
                              #{arr.length - idx} · {entry.format}
                            </span>
                            <span className="text-white/55">
                              {formatIstDateTime(entry.downloaded_at)}
                            </span>
                          </div>
                        ))
                    ) : (
                      <div className="text-[10px] font-mono text-white/50">
                        {formatIstDateTime(log.created_at)}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Downloaded Variants */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                {(log.export_format || "")
                  .split("|")
                  .map((item) => item.trim())
                  .filter(Boolean)
                  .map((variant, vIdx) => (
                    <span
                      key={`${log.id}-v-${vIdx}`}
                      className="bg-black border border-[#b4ff39]/40 text-[#b4ff39] px-2 py-0.5 uppercase font-bold"
                    >
                      ✓ {variant}
                    </span>
                  ))}
              </div>

              {/* Thumbnail Strip */}
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto pb-1">
                {items.slice(0, 10).map((s, idx) => (
                  <div
                    key={`${log.id}-${s.id}-${idx}`}
                    title={s.name}
                    className="w-8 h-8 bg-black border border-white/15 p-0.5 shrink-0 flex items-center justify-center"
                  >
                    <img src={s.image_url} alt={s.name} className="w-full h-full object-contain" />
                  </div>
                ))}
                {items.length > 10 && (
                  <span className="text-[10px] font-mono text-white/45 px-2 shrink-0">
                    +{items.length - 10} more
                  </span>
                )}
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openViewerModal(log)}
                className="flex-1 sm:flex-initial justify-center bg-[#b4ff39] hover:bg-white text-black font-mono font-black text-[11px] px-3.5 py-2 flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>VIEW &amp; DOWNLOAD</span>
              </button>

              {onSelectLogForStudio ? (
                <button
                  type="button"
                  onClick={() => onSelectLogForStudio(log)}
                  className="flex-1 sm:flex-initial justify-center bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-[11px] px-3 py-2 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>RE-OPEN IN STUDIO</span>
                </button>
              ) : (
                <Link
                  href={`/admin/print-studio?logId=${log.id}`}
                  className="flex-1 sm:flex-initial justify-center bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-[11px] px-3 py-2 flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>OPEN IN STUDIO</span>
                </Link>
              )}
            </div>
          </div>
        );
      })}

      {/* ================= VIEW & RE-DOWNLOAD MODAL ================= */}
      {viewingLog && (
        <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-6">
          <div className="bg-[#0f0f11] border border-white/20 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
            <canvas ref={modalCanvasRef} className="hidden" />

            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-black border-b border-white/15 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-[#b4ff39] text-black font-mono font-black text-[10px] px-2 py-0.5">
                    {viewingLog.sheet_count} STICKERS
                  </span>
                  <h3 className="font-display font-bold text-sm sm:text-lg text-white truncate">
                    {viewingLog.title || `A3 ${viewingLog.sheet_count}-Sticker Batch`}
                  </h3>
                  <span className="text-[10px] font-mono text-white/60 bg-white/10 px-2 py-0.5">
                    {Math.max(viewingLog.download_count || 0, parseDownloadHistory(viewingLog.download_history).length, 1)}× DOWNLOADED
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono text-white/50 mt-0.5">
                  CREATED: {formatIstDateTime(viewingLog.created_at)} · BLEED:{" "}
                  {viewingLog.offset_mm === 0 ? "0mm" : `+${viewingLog.offset_mm}mm`} · STICKERS LOCKED
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingLog(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Preview Sheet Image */}
              <div className="md:col-span-6 flex flex-col items-center">
                <div
                  className="relative w-full max-w-[420px] aspect-[3508/4961] border border-white/25 overflow-hidden flex items-center justify-center"
                  style={
                    modalBg === "transparent"
                      ? {
                          backgroundImage:
                            "linear-gradient(45deg, #1b1b1e 25%, transparent 25%), linear-gradient(-45deg, #1b1b1e 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1b1e 75%), linear-gradient(-45deg, transparent 75%, #1b1b1e 75%)",
                          backgroundSize: "20px 20px",
                          backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
                          backgroundColor: "#26262a",
                        }
                      : modalBg === "white"
                        ? { backgroundColor: "#FFFFFF" }
                        : { backgroundColor: "#000000" }
                  }
                >
                  {isRenderingModal && (
                    <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2 z-10">
                      <RefreshCw className="w-6 h-6 text-[#b4ff39] animate-spin" />
                      <span className="text-[11px] font-mono text-white">RENDERING SHEET...</span>
                    </div>
                  )}
                  {modalPreviewUrl && (
                    <img
                      src={modalPreviewUrl}
                      alt="Logged sticker sheet preview"
                      className="w-full h-full object-contain block"
                    />
                  )}
                </div>
              </div>

              {/* Right Re-Download, Mode Selector & Audit Log */}
              <div className="md:col-span-6 space-y-4">
                <div className="bg-[#141416] border border-white/15 p-3.5 space-y-3">
                  <div className="text-[11px] font-mono font-bold text-[#b4ff39] tracking-wider">
                    SELECT FORMAT OPTIONS TO RE-DOWNLOAD
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                    {(
                      [
                        ["stickers", "STICKERS"],
                        ["cutout", "CUTOUT ONLY"],
                        ["both", "BOTH"],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModalContent(m)}
                        className={`py-1.5 border font-bold cursor-pointer ${
                          modalContent === m
                            ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                            : "bg-black text-white/70 border-white/15"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
                    {(
                      [
                        ["transparent", "TRANSPARENT"],
                        ["white", "WHITE BG"],
                        ["black", "BLACK BG"],
                      ] as const
                    ).map(([b, label]) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setModalBg(b)}
                        className={`py-1.5 border font-bold cursor-pointer ${
                          modalBg === b
                            ? "bg-white text-black border-white"
                            : "bg-black text-white/70 border-white/15"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                    {(
                      [
                        ["#FF00FF", "PINK BORDER"],
                        ["#000000", "BLACK BORDER"],
                      ] as const
                    ).map(([hex, label]) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setModalStroke(hex)}
                        className={`py-1.5 border font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          modalStroke === hex
                            ? "bg-white text-black border-white"
                            : "bg-black text-white/70 border-white/15"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 inline-block"
                          style={{ backgroundColor: hex }}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleModalDownloadPng}
                    disabled={isRenderingModal || exportingKind !== null || !modalPreviewUrl}
                    className="w-full bg-[#b4ff39] hover:bg-white disabled:opacity-50 text-black font-mono font-black text-xs px-3.5 py-2.5 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="w-4 h-4" />
                      <span>{exportingKind === "PNG" ? "EXPORTING..." : "DOWNLOAD 300 DPI PNG"}</span>
                    </span>
                    <span className="text-[10px] opacity-75">A3</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleModalDownloadPdf}
                    disabled={isRenderingModal || exportingKind !== null}
                    className="w-full bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-xs px-3.5 py-2 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#FF00FF]" />
                      <span>{exportingKind === "PDF" ? "EXPORTING..." : "CutContour PDF (.pdf)"}</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-white/60" />
                  </button>

                  <button
                    type="button"
                    onClick={handleModalDownloadSvg}
                    disabled={isRenderingModal || exportingKind !== null}
                    className="w-full bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-xs px-3.5 py-2 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <FileCode2 className="w-4 h-4 text-[#FF00FF]" />
                      <span>{exportingKind === "SVG" ? "EXPORTING..." : "Plotter SVG (.svg)"}</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-white/60" />
                  </button>

                  <button
                    type="button"
                    onClick={handleModalDownloadDxf}
                    disabled={isRenderingModal || exportingKind !== null}
                    className="w-full bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-xs px-3.5 py-2 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-4 h-4 text-cyan-400" />
                      <span>{exportingKind === "DXF" ? "EXPORTING..." : "Cutter DXF (.dxf)"}</span>
                    </span>
                    <Download className="w-3.5 h-3.5 text-white/60" />
                  </button>
                </div>

                {/* Download Timestamp History */}
                <div className="bg-[#141416] border border-white/15 p-3">
                  <div className="text-[10px] font-mono font-bold text-[#b4ff39] mb-2">
                    DOWNLOAD HISTORY ({parseDownloadHistory(viewingLog.download_history).length || viewingLog.download_count || 1})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {parseDownloadHistory(viewingLog.download_history)
                      .slice()
                      .reverse()
                      .map((entry, idx, arr) => (
                        <div
                          key={`${entry.downloaded_at}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono bg-black/60 px-2.5 py-1.5 border border-white/10"
                        >
                          <span className="text-white font-bold">
                            #{arr.length - idx} · {entry.format}
                          </span>
                          <span className="text-white/50">{formatIstDateTime(entry.downloaded_at)}</span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Locked Stickers List */}
                <div className="bg-[#141416] border border-white/15 p-3">
                  <div className="text-[10px] font-mono text-white/50 mb-2 flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-[#b4ff39]" />
                    <span>LOCKED STICKERS ON THIS SHEET ({resolveLogStickers(viewingLog).length})</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                    {resolveLogStickers(viewingLog).map((s, idx) => (
                      <div
                        key={`${s.id}-${idx}`}
                        className="flex items-center gap-2 text-[11px] font-mono text-white/80 bg-black/50 p-1.5 border border-white/10"
                      >
                        <span className="text-white/40 w-6 text-right">#{idx + 1}</span>
                        <img src={s.image_url} alt={s.name} className="w-6 h-6 object-contain shrink-0" />
                        <span className="truncate">{s.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
