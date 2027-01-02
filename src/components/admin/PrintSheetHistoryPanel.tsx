"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  Printer,
  RefreshCw,
  Scissors,
  Trash2,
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
  onDeleteLog?: (id: string) => void;
  onSelectLogForStudio?: (log: PrintSheetLogRecord) => void;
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

function formatIstDate(input: string | Date) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(input));
  } catch {
    return String(input);
  }
}

export default function PrintSheetHistoryPanel({
  logs,
  stickers,
  onDeleteLog,
  onSelectLogForStudio,
  compactLimit,
}: PrintSheetHistoryPanelProps) {
  const [viewingLog, setViewingLog] = useState<PrintSheetLogRecord | null>(null);
  const [isRenderingModal, setIsRenderingModal] = useState(false);
  const [exportingKind, setExportingKind] = useState<string | null>(null);
  const [modalPreviewUrl, setModalPreviewUrl] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  // Render full-resolution sheet whenever a log is opened in the preview modal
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
        backgroundMode: (viewingLog.background_mode as BackgroundMode) || "transparent",
        contentMode: (viewingLog.content_mode as ContentMode) || "stickers",
        offsetMm: viewingLog.offset_mm ?? 0,
        strokeColor: viewingLog.stroke_color || "#FF00FF",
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
  }, [viewingLog, stickerById]);

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this sheet entry from generation log?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/print-sheets?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        onDeleteLog?.(id);
        if (viewingLog?.id === id) setViewingLog(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const buildCleanArtworkData = async (log: PrintSheetLogRecord) => {
    const cleanCanvas = document.createElement("canvas");
    const items = resolveLogStickers(log);
    await renderA3SheetCanvas({
      canvas: cleanCanvas,
      stickers: items,
      count: (log.sheet_count === 25 ? 25 : 35) as SheetCount,
      backgroundMode: (log.background_mode as BackgroundMode) || "transparent",
      contentMode: "stickers",
      offsetMm: log.offset_mm ?? 0,
      strokeColor: log.stroke_color || "#FF00FF",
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
      triggerBlobDownload(
        blob,
        `dott-a3-${viewingLog.sheet_count}stickers-${viewingLog.content_mode}-${viewingLog.background_mode}-300dpi.png`
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadPdf = async () => {
    if (!viewingLog) return;
    setExportingKind("PDF");
    try {
      const includeArtwork = viewingLog.content_mode !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkData(viewingLog) : null;
      const pdfBlob = await generateCutContourPdfBlob({
        contoursPerSlot: modalContoursRef.current,
        artworkPngBytes: artwork?.pngBytes || null,
        backgroundMode: (viewingLog.background_mode as BackgroundMode) || "transparent",
        includeArtwork,
        strokeWidthMm: viewingLog.stroke_width_mm ?? 0.35,
      });
      triggerBlobDownload(
        pdfBlob,
        `dott-a3-${viewingLog.sheet_count}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}.pdf`
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadSvg = async () => {
    if (!viewingLog) return;
    setExportingKind("SVG");
    try {
      const includeArtwork = viewingLog.content_mode !== "cutout";
      const artwork = includeArtwork ? await buildCleanArtworkData(viewingLog) : null;
      const svgBlob = generatePlotterSvgBlob({
        contoursPerSlot: modalContoursRef.current,
        artworkDataUrl: artwork?.dataUrl || null,
        backgroundMode: (viewingLog.background_mode as BackgroundMode) || "transparent",
        includeArtwork,
        strokeColor: viewingLog.stroke_color || "#FF00FF",
        strokeWidthMm: viewingLog.stroke_width_mm ?? 0.35,
      });
      triggerBlobDownload(
        svgBlob,
        `dott-a3-${viewingLog.sheet_count}stickers-${includeArtwork ? "print-and-cut" : "cutcontour-only"}.svg`
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleModalDownloadDxf = () => {
    if (!viewingLog) return;
    setExportingKind("DXF");
    try {
      const dxfBlob = generatePlotterDxfBlob(modalContoursRef.current);
      triggerBlobDownload(dxfBlob, `dott-a3-${viewingLog.sheet_count}stickers-cutcontour.dxf`);
    } finally {
      setExportingKind(null);
    }
  };

  if (logs.length === 0) {
    return (
      <div className="bg-[#111] border border-white/10 p-8 text-center">
        <Printer className="w-8 h-8 text-white/25 mx-auto mb-3" />
        <div className="text-sm font-mono font-bold text-white/70 mb-1">
          NO GENERATED STICKER SHEETS IN LOG YET
        </div>
        <p className="text-xs font-mono text-white/40">
          Pick 25 or 35 stickers in Print Studio and save/export a sheet to record it here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {visibleLogs.map((log) => {
        const items = resolveLogStickers(log);
        return (
          <div
            key={log.id}
            className="bg-[#111] border border-white/15 hover:border-white/30 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
          >
            {/* Left Info & Mini Thumb Strip */}
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-[#b4ff39] text-black font-mono font-black text-[10px] px-2 py-0.5">
                  {log.sheet_count} STICKERS
                </span>
                <span className="text-xs font-mono font-bold text-white">
                  {log.title || `A3 ${log.sheet_count}-Sticker Batch`}
                </span>
                <span className="text-[10px] font-mono text-white/45">
                  · {formatIstDate(log.created_at)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-white/60">
                <span className="bg-black border border-white/15 px-2 py-0.5 uppercase">
                  BG: {log.background_mode}
                </span>
                <span className="bg-black border border-white/15 px-2 py-0.5 uppercase">
                  MODE: {log.content_mode}
                </span>
                <span className="bg-black border border-white/15 px-2 py-0.5">
                  BLEED: {log.offset_mm === 0 ? "0mm" : `+${log.offset_mm}mm`}
                </span>
                <span className="bg-black border border-[#b4ff39]/30 text-[#b4ff39] px-2 py-0.5 uppercase">
                  EXPORTS: {log.export_format || "SAVED"}
                </span>
                {log.auto_rotate_fit && (
                  <span className="bg-black border border-white/15 px-2 py-0.5">AUTO-ROTATE</span>
                )}
              </div>

              {/* Thumbnail Strip (first 10 stickers + remaining count) */}
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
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
                  <span className="text-[10px] font-mono text-white/45 px-2">
                    +{items.length - 10} more
                  </span>
                )}
              </div>
            </div>

            {/* Right Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewingLog(log)}
                className="bg-[#b4ff39] hover:bg-white text-black font-mono font-black text-[11px] px-3.5 py-2 flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>VIEW &amp; DOWNLOAD</span>
              </button>

              {onSelectLogForStudio ? (
                <button
                  type="button"
                  onClick={() => onSelectLogForStudio(log)}
                  className="bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-[11px] px-3 py-2 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>EDIT IN STUDIO</span>
                </button>
              ) : (
                <Link
                  href={`/admin/print-studio?logId=${log.id}`}
                  className="bg-black hover:bg-white/10 border border-white/25 text-white font-mono text-[11px] px-3 py-2 flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>OPEN IN STUDIO</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => handleDelete(log.id)}
                disabled={deletingId === log.id}
                title="Remove from log"
                className="bg-black hover:bg-red-500/20 border border-white/15 hover:border-red-500/50 text-white/50 hover:text-red-300 p-2 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}

      {/* ================= VIEW & RE-DOWNLOAD MODAL ================= */}
      {viewingLog && (
        <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
          <div className="bg-[#0f0f11] border border-white/20 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <canvas ref={modalCanvasRef} className="hidden" />

            {/* Modal Header */}
            <div className="px-5 py-4 bg-black border-b border-white/15 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-[#b4ff39] text-black font-mono font-black text-[10px] px-2 py-0.5">
                    {viewingLog.sheet_count} STICKERS
                  </span>
                  <h3 className="font-display font-bold text-base sm:text-lg text-white">
                    {viewingLog.title || `A3 ${viewingLog.sheet_count}-Sticker Batch`}
                  </h3>
                </div>
                <p className="text-[11px] font-mono text-white/50 mt-0.5">
                  {formatIstDate(viewingLog.created_at)} · BG: {viewingLog.background_mode.toUpperCase()} ·
                  MODE: {viewingLog.content_mode.toUpperCase()} · BLEED:{" "}
                  {viewingLog.offset_mm === 0 ? "0mm" : `+${viewingLog.offset_mm}mm`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingLog(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Preview Sheet Image */}
              <div className="md:col-span-7 flex flex-col items-center">
                <div
                  className="relative w-full max-w-[430px] aspect-[3508/4961] border border-white/25 overflow-hidden flex items-center justify-center"
                  style={
                    viewingLog.background_mode === "transparent"
                      ? {
                          backgroundImage:
                            "linear-gradient(45deg, #1b1b1e 25%, transparent 25%), linear-gradient(-45deg, #1b1b1e 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b1b1e 75%), linear-gradient(-45deg, transparent 75%, #1b1b1e 75%)",
                          backgroundSize: "20px 20px",
                          backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0",
                          backgroundColor: "#26262a",
                        }
                      : viewingLog.background_mode === "white"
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

              {/* Right Re-Download & Sticker List */}
              <div className="md:col-span-5 space-y-4">
                <div className="bg-[#141416] border border-white/15 p-4 space-y-2.5">
                  <div className="text-[11px] font-mono font-bold text-[#b4ff39] tracking-wider">
                    RE-DOWNLOAD THIS SHEET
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
                      <FileCode2 className="w-4 h-4 text-[#b4ff39]" />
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

                {/* Included Stickers List */}
                <div className="bg-[#141416] border border-white/15 p-3">
                  <div className="text-[10px] font-mono text-white/50 mb-2">
                    STICKERS ON THIS SHEET ({resolveLogStickers(viewingLog).length})
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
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
