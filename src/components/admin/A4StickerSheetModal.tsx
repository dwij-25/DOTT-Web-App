"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Download, Shuffle, RefreshCw, Printer, Sparkles, Check, Image as ImageIcon } from "lucide-react";

interface Sticker {
  id: string;
  name: string;
  image_url: string;
  slot_number?: number;
  collection?: string;
  is_active?: boolean;
}

interface A4StickerSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  stickers: Sticker[];
}

export default function A4StickerSheetModal({
  isOpen,
  onClose,
  stickers,
}: A4StickerSheetModalProps) {
  const [selectedStickers, setSelectedStickers] = useState<Sticker[]>([]);
  const [sheetTheme, setSheetTheme] = useState<"light" | "dark">("light");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Pick 10 random stickers
  const pick10Random = () => {
    const pool = stickers.filter((s) => s.is_active !== false && !!s.image_url);
    const candidateList = pool.length >= 10 ? pool : stickers.filter((s) => !!s.image_url);
    if (candidateList.length === 0) return [];
    
    const shuffled = [...candidateList].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 10);
  };

  // Initialize with 10 random stickers when modal opens
  useEffect(() => {
    if (isOpen) {
      const initial = pick10Random();
      setSelectedStickers(initial);
    }
  }, [isOpen]);

  // Re-render canvas whenever selectedStickers or sheetTheme changes
  useEffect(() => {
    if (isOpen && selectedStickers.length > 0) {
      renderSheet();
    }
  }, [isOpen, selectedStickers, sheetTheme]);

  const handleShuffle = () => {
    const next = pick10Random();
    setSelectedStickers(next);
  };

  // Helper to load an image with CORS
  const loadImage = (url: string): Promise<HTMLImageElement | null> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => {
        // Retry without crossOrigin if local or same-origin
        const fallbackImg = new Image();
        fallbackImg.onload = () => resolve(fallbackImg);
        fallbackImg.onerror = () => resolve(null);
        fallbackImg.src = url;
      };
      img.src = url;
    });
  };

  const renderSheet = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsGenerating(true);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setIsGenerating(false);
      return;
    }

    // A4 300 DPI Dimensions: 2480 x 3508 pixels
    const width = 2480;
    const height = 3508;
    canvas.width = width;
    canvas.height = height;

    const isLight = sheetTheme === "light";
    const bgFill = isLight ? "#FFFFFF" : "#0A0A0A";
    const textPrimary = isLight ? "#111111" : "#FFFFFF";
    const textSecondary = isLight ? "#666666" : "#A1A1AA";
    const borderColor = isLight ? "#E5E5E5" : "#222222";
    const gridDotColor = isLight ? "rgba(0, 0, 0, 0.05)" : "rgba(255, 255, 255, 0.06)";
    const cutLineColor = isLight ? "#D1D5DB" : "#3F3F46";
    const accentColor = isLight ? "#000000" : "#b4ff39";

    // 1. Fill Background
    ctx.fillStyle = bgFill;
    ctx.fillRect(0, 0, width, height);

    // 2. Draw subtle fine grid dots across the entire sheet
    const dotSpacing = 40;
    ctx.fillStyle = gridDotColor;
    for (let x = 60; x < width - 60; x += dotSpacing) {
      for (let y = 60; y < height - 60; y += dotSpacing) {
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    }

    // 3. Draw Print Registration Crosshairs at 4 corners
    const drawCrosshair = (cx: number, cy: number) => {
      ctx.save();
      ctx.strokeStyle = textSecondary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 30, cy);
      ctx.lineTo(cx + 30, cy);
      ctx.moveTo(cx, cy - 30);
      ctx.lineTo(cx, cy + 30);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    drawCrosshair(80, 80);
    drawCrosshair(width - 80, 80);
    drawCrosshair(80, height - 80);
    drawCrosshair(width - 80, height - 80);

    // 4. Draw Header
    const headerTop = 130;
    const headerLeft = 140;
    const headerRight = width - 140;

    // DOTT 4-dot logo (2x2 square)
    const dotSize = 14;
    const dotGap = 6;
    ctx.fillStyle = accentColor;
    ctx.fillRect(headerLeft, headerTop, dotSize, dotSize);
    ctx.fillRect(headerLeft + dotSize + dotGap, headerTop, dotSize, dotSize);
    ctx.fillRect(headerLeft, headerTop + dotSize + dotGap, dotSize, dotSize);
    ctx.fillRect(headerLeft + dotSize + dotGap, headerTop + dotSize + dotGap, dotSize, dotSize);

    // Title: DOTT.
    ctx.fillStyle = textPrimary;
    ctx.font = "bold 64px 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("DOTT.", headerLeft + (dotSize * 2 + dotGap) + 24, headerTop + 36);

    // Subtitle
    ctx.fillStyle = textSecondary;
    ctx.font = "bold 22px 'Space Mono', monospace";
    ctx.letterSpacing = "4px";
    ctx.fillText(
      "VINYL STICKER PACK // LIMITED A4 COLLECTOR SHEET (10 DIE-CUT PIXELS)",
      headerLeft,
      headerTop + 84
    );

    // Header Right Specs Box
    ctx.textAlign = "right";
    ctx.fillStyle = textPrimary;
    ctx.font = "bold 20px 'Space Mono', monospace";
    ctx.fillText("SPEC: A4 (210×297MM) · 300 DPI", headerRight, headerTop + 24);
    ctx.fillStyle = textSecondary;
    ctx.font = "17px 'Space Mono', monospace";
    ctx.fillText("WATERPROOF · UV-RESISTANT · NO RESIDUE", headerRight, headerTop + 54);
    ctx.fillText("WWW.DOTTDROP.COM · @DOTT.DROP", headerRight, headerTop + 82);
    ctx.textAlign = "left";

    // Header Divider Line
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(headerLeft, headerTop + 115);
    ctx.lineTo(headerRight, headerTop + 115);
    ctx.stroke();

    // 5. Draw 2 Columns x 5 Rows Grid for 10 Stickers
    const gridTop = 320;
    const gridBottom = height - 160;
    const gridLeft = 140;
    const gridWidth = width - 280;
    const gridHeight = gridBottom - gridTop;

    const cols = 2;
    const rows = 5;
    const gapX = 70;
    const gapY = 45;

    const cellWidth = (gridWidth - (cols - 1) * gapX) / cols;
    const cellHeight = (gridHeight - (rows - 1) * gapY) / rows;

    // Load all 10 images concurrently
    const loadedImages = await Promise.all(
      selectedStickers.map((s) => loadImage(s.image_url))
    );

    for (let i = 0; i < 10; i++) {
      const sticker = selectedStickers[i];
      if (!sticker) continue;

      const col = i % cols;
      const row = Math.floor(i / cols);

      const cellX = gridLeft + col * (cellWidth + gapX);
      const cellY = gridTop + row * (cellHeight + gapY);

      // Card Background with slight tint
      ctx.fillStyle = isLight ? "#FBFBFB" : "#121214";
      ctx.beginPath();
      ctx.roundRect(cellX, cellY, cellWidth, cellHeight, 20);
      ctx.fill();

      // Dashed Die-Cut Guideline Border
      ctx.save();
      ctx.strokeStyle = cutLineColor;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.roundRect(cellX + 10, cellY + 10, cellWidth - 20, cellHeight - 20, 16);
      ctx.stroke();
      ctx.restore();

      // Slot index pill badge in corner
      const badgeText = `SLOT #${sticker.slot_number || (i + 1).toString().padStart(2, "0")}`;
      ctx.font = "bold 15px 'Space Mono', monospace";
      ctx.fillStyle = isLight ? "#E4E4E7" : "#27272A";
      ctx.beginPath();
      ctx.roundRect(cellX + 24, cellY + 24, 110, 28, 6);
      ctx.fill();
      ctx.fillStyle = textPrimary;
      ctx.fillText(badgeText, cellX + 34, cellY + 43);

      // Sticker Name label
      ctx.font = "bold 18px 'Space Grotesk', sans-serif";
      ctx.fillStyle = textPrimary;
      const maxTitleWidth = cellWidth - 220;
      const title = sticker.name.length > 28 ? sticker.name.substring(0, 26) + "…" : sticker.name;
      ctx.fillText(title.toUpperCase(), cellX + 145, cellY + 44);

      // Draw the sticker image centered in the lower area of the cell
      const img = loadedImages[i];
      const maxImgW = cellWidth - 140;
      const maxImgH = cellHeight - 110;
      const targetAreaX = cellX + 70;
      const targetAreaY = cellY + 65;

      if (img && img.naturalWidth > 0) {
        // Calculate aspect ratio fit
        const scale = Math.min(maxImgW / img.naturalWidth, maxImgH / img.naturalHeight, 1.2);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const drawX = targetAreaX + (maxImgW - drawW) / 2;
        const drawY = targetAreaY + (maxImgH - drawH) / 2;

        // Subtle drop shadow under sticker for realistic die-cut feel
        ctx.save();
        ctx.shadowColor = isLight ? "rgba(0, 0, 0, 0.12)" : "rgba(0, 0, 0, 0.6)";
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        // Fallback placeholder if image failed to load
        ctx.fillStyle = isLight ? "#EEEEEE" : "#1E1E22";
        ctx.beginPath();
        ctx.roundRect(targetAreaX + maxImgW / 4, targetAreaY + maxImgH / 4, maxImgW / 2, maxImgH / 2, 12);
        ctx.fill();
        ctx.fillStyle = textSecondary;
        ctx.font = "bold 16px 'Space Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("STICKER PREVIEW", targetAreaX + maxImgW / 2, targetAreaY + maxImgH / 2 + 6);
        ctx.textAlign = "left";
      }

      // Small kiss-cut label at bottom of card
      ctx.font = "13px 'Space Mono', monospace";
      ctx.fillStyle = textSecondary;
      ctx.fillText("✂ DIE-CUT OUTLINE · 5CM VINYL", cellX + 28, cellY + cellHeight - 22);

      // Collection tag right-aligned
      ctx.textAlign = "right";
      ctx.fillText(
        (sticker.collection || "STANDARD").toUpperCase(),
        cellX + cellWidth - 28,
        cellY + cellHeight - 22
      );
      ctx.textAlign = "left";
    }

    // 6. Footer Section
    const footerY = height - 85;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(140, footerY - 35);
    ctx.lineTo(width - 140, footerY - 35);
    ctx.stroke();

    ctx.font = "bold 16px 'Space Mono', monospace";
    ctx.fillStyle = textPrimary;
    ctx.fillText("DOTT. DROP CULTURE · AHMEDABAD, GUJARAT, INDIA", 140, footerY);

    ctx.textAlign = "center";
    ctx.fillStyle = textSecondary;
    ctx.fillText("PRINT AT 100% SCALE (NO SCALING) // DIE-CUT READY", width / 2, footerY);

    ctx.textAlign = "right";
    const batchId = `DOTT-${Date.now().toString(36).toUpperCase()}`;
    ctx.fillText(`SHEET BATCH #${batchId}`, width - 140, footerY);
    ctx.textAlign = "left";

    // Set preview URL
    try {
      const dataUrl = canvas.toDataURL("image/png");
      setPreviewDataUrl(dataUrl);
    } catch (e) {
      console.error("Error creating data URL for canvas:", e);
    }

    setIsGenerating(false);
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsDownloading(true);
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setIsDownloading(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `dott-a4-sticker-sheet-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setIsDownloading(false);
      }, "image/png");
    } catch (err) {
      console.error("Failed to download canvas blob:", err);
      // Fallback using data URL
      if (previewDataUrl) {
        const link = document.createElement("a");
        link.href = previewDataUrl;
        link.download = `dott-a4-sticker-sheet-${Date.now()}.png`;
        link.click();
      }
      setIsDownloading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 md:p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="bg-[#0f0f11] border border-white/20 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl font-body"
        >
          {/* Modal Header */}
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-black shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white">
                <Printer className="w-4 h-4 text-[#b4ff39]" />
              </div>
              <div>
                <h2 className="text-white font-display font-bold text-base md:text-lg tracking-wider flex items-center gap-2">
                  <span>A4 STICKER SHEET GENERATOR</span>
                  <span className="text-[10px] font-mono bg-[#b4ff39] text-black px-2 py-0.5 rounded font-extrabold">
                    10 STICKERS
                  </span>
                </h2>
                <p className="text-white/40 text-[11px] font-mono">
                  Generates print-ready A4 sheet (2480×3508 px @ 300 DPI) with die-cut guidelines
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Action Toolbar */}
          <div className="px-6 py-3 bg-[#141416] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <button
                onClick={handleShuffle}
                disabled={isGenerating}
                className="bg-white/10 hover:bg-white/20 text-white text-xs font-mono font-bold px-3 py-2 rounded flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#b4ff39]" />
                <span>REROLL 10 RANDOM</span>
              </button>

              <button
                onClick={() => renderSheet()}
                disabled={isGenerating}
                className="bg-white/5 hover:bg-white/15 text-white/80 hover:text-white text-xs font-mono px-3 py-2 rounded flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                title="Regenerate Canvas"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? "animate-spin text-[#b4ff39]" : ""}`} />
                <span>REFRESH</span>
              </button>

              {/* Sheet Theme Toggle */}
              <div className="flex items-center bg-black/60 border border-white/10 rounded p-0.5 text-[11px] font-mono">
                <button
                  onClick={() => setSheetTheme("light")}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    sheetTheme === "light"
                      ? "bg-white text-black font-bold"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  PRINT WHITE
                </button>
                <button
                  onClick={() => setSheetTheme("dark")}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    sheetTheme === "dark"
                      ? "bg-white text-black font-bold"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  DARK MODE
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-[11px] font-mono text-white/50 hidden sm:block">
                {selectedStickers.length} stickers selected
              </div>

              <button
                onClick={handleDownload}
                disabled={isGenerating || isDownloading || !previewDataUrl}
                className="bg-[#b4ff39] hover:bg-[#a2f025] text-black font-bold text-xs font-mono px-4 py-2 rounded flex items-center gap-2 shadow-[0_0_15px_rgba(180,255,57,0.3)] transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                <span>{isDownloading ? "DOWNLOADING..." : "DOWNLOAD PNG (A4 300 DPI)"}</span>
              </button>
            </div>
          </div>

          {/* Modal Body: Selected stickers chip bar + Canvas Preview */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-[#0a0a0c] flex flex-col items-center">
            {/* Selected Stickers Strip */}
            <div className="w-full mb-4 bg-black/40 border border-white/10 rounded-lg p-3">
              <div className="text-[10px] font-mono text-white/40 tracking-widest uppercase mb-2">
                SELECTED 10 STICKERS FOR THIS A4 SHEET:
              </div>
              <div className="grid grid-cols-5 md:grid-cols-10 gap-2">
                {selectedStickers.map((s, idx) => (
                  <div
                    key={`${s.id}-${idx}`}
                    className="aspect-square bg-white/5 border border-white/10 rounded p-1 flex flex-col items-center justify-center relative group"
                    title={s.name}
                  >
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono text-white/40">
                      #{idx + 1}
                    </span>
                    <img
                      src={s.image_url}
                      alt={s.name}
                      className="w-3/4 h-3/4 object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Hidden High-Resolution Canvas for 300 DPI rendering */}
            <canvas ref={canvasRef} className="hidden" />

            {/* Interactive Sheet Preview */}
            <div className="relative w-full flex flex-col items-center justify-center min-h-[380px]">
              {isGenerating && (
                <div className="absolute inset-0 z-20 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3 rounded-lg">
                  <RefreshCw className="w-8 h-8 text-[#b4ff39] animate-spin" />
                  <p className="text-white text-xs font-mono tracking-widest">
                    RENDERING HIGH-RES A4 300 DPI SHEET...
                  </p>
                </div>
              )}

              {previewDataUrl ? (
                <div className="border border-white/20 rounded shadow-[0_10px_40px_rgba(0,0,0,0.8)] overflow-hidden max-w-[550px] bg-white">
                  <img
                    src={previewDataUrl}
                    alt="A4 Sticker Sheet Preview"
                    className="w-full h-auto block max-h-[58vh] object-contain"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-white/30 gap-2 py-12">
                  <ImageIcon className="w-12 h-12 stroke-[1.2]" />
                  <p className="text-xs font-mono">Generating preview...</p>
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3 bg-black border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-white/40 shrink-0">
            <span>PRINT RECOMMENDATION: A4 VINYL STICKER PAPER / 100% SCALE</span>
            <span>DOTTDROP.COM ADMIN STUDIO</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
