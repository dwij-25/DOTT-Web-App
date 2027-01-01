"use client";

import { useState } from "react";
import { Sticker } from "@prisma/client";
import { useCartStore, useUIStore } from "@/lib/store";
import {
  STICKER_SIZE_OPTIONS,
  PHONE_STICKER_SIZE,
  STANDARD_STICKER_SIZE,
  LARGE_STICKER_SIZE,
  A4_POSTER_SIZE,
  getDefaultSizeForSticker,
  getStickerSizeOption,
  getUnitPriceForSize,
  isPosterItem,
  normalizeStickerSize,
  formatRupees,
} from "@/lib/sticker-sizes";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import Link from "next/link";

function cleanDisplayName(name?: string) {
  if (!name) return "VINYL STICKER";
  const trimmed = name.trim();
  if (/^STANDARD\s+\d+$/i.test(trimmed)) {
    return "AESTHETIC VINYL DROP";
  }
  if (/^BOOT\s+(STICKER\s+)?\d+$/i.test(trimmed)) {
    return "BOOTLEG CULTURE DROP";
  }
  return trimmed.replace(/\s*#\d+\s*$/, "").trim();
}

export default function StickerDetailClient({ 
  sticker,
  recommendations = []
}: { 
  sticker: Sticker;
  recommendations?: Sticker[];
}) {
  const items = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const isOutOfStock = sticker.stock === 0;

  const isPoster = isPosterItem(sticker);
  const [selectedSize, setSelectedSize] = useState<string>(() => getDefaultSizeForSticker(sticker));
  const selectedSizeObj = getStickerSizeOption(selectedSize);
  const [activeSlide, setActiveSlide] = useState<0 | 1>(0);
  const [previewDevice, setPreviewDevice] = useState<"PHONE" | "LAPTOP">("PHONE");
  const [deviceFinish, setDeviceFinish] = useState<"DARK" | "LIGHT">("DARK");
  const [posterBg, setPosterBg] = useState<"BLACK" | "WHITE">("BLACK");
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const isA4Selected = selectedSize === A4_POSTER_SIZE;

  const handleSelectSize = (sizeId: string) => {
    setSelectedSize(sizeId);
    if (sizeId === LARGE_STICKER_SIZE) {
      setPreviewDevice("LAPTOP");
    } else if (sizeId === PHONE_STICKER_SIZE) {
      setPreviewDevice("PHONE");
    }
  };

  const currentCartItem = items.find(
    (i) => i.sticker.id === sticker.id && normalizeStickerSize(i.customSize) === selectedSize
  );
  const currentQty = currentCartItem ? currentCartItem.quantity : 0;

  const basePricePaise = sticker.price || (isPoster ? 9900 : 2500);
  const activeUnitPricePaise = getUnitPriceForSize(basePricePaise, selectedSize, isPoster);
  const priceInRs = activeUnitPricePaise / 100;
  const basePriceInRs = isPoster ? 25 : basePricePaise / 100;
  const freeShippingThreshold = 350;
  const minStickersForFreeShipping = Math.max(1, Math.ceil(freeShippingThreshold / basePriceInRs));

  // True physical scale on a ~71.5mm x 147mm phone back & ~312mm x 221mm laptop lid
  const phoneStickerWidthPct =
    selectedSize === STANDARD_STICKER_SIZE
      ? 63
      : selectedSize === LARGE_STICKER_SIZE
      ? 84
      : 49; // 35mm / 71.5mm = 48.95%

  const laptopStickerWidthPct =
    selectedSize === LARGE_STICKER_SIZE
      ? 33
      : selectedSize === STANDARD_STICKER_SIZE
      ? 16.5
      : 13; // ~35mm vs 45mm vs 100mm on a 312mm laptop backside

  const handleIncrement = (itemToModify: Sticker = sticker, customSizeOverride?: string) => {
    const sizeToUse =
      itemToModify.id === sticker.id
        ? (customSizeOverride || selectedSize)
        : getDefaultSizeForSticker(itemToModify);
    addItem(itemToModify, sizeToUse);
    const existing = items.find(
      (i) => i.sticker.id === itemToModify.id && normalizeStickerSize(i.customSize) === normalizeStickerSize(sizeToUse)
    );
    const nextQty = (existing ? existing.quantity : 0) + 1;
    useUIStore.getState().setToastMessage(`PACK: ${cleanDisplayName(itemToModify.name)} [${getStickerSizeOption(sizeToUse).shortLabel}] (${nextQty})`);
    setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
  };

  const handleDecrement = (itemToModify: Sticker = sticker, customSizeOverride?: string) => {
    const sizeToUse =
      itemToModify.id === sticker.id
        ? (customSizeOverride || selectedSize)
        : getDefaultSizeForSticker(itemToModify);
    const existing = items.find(
      (i) => i.sticker.id === itemToModify.id && normalizeStickerSize(i.customSize) === normalizeStickerSize(sizeToUse)
    );
    const cur = existing ? existing.quantity : 0;
    if (cur > 0) {
      updateQuantity(itemToModify.id, cur - 1, sizeToUse);
      if (cur - 1 === 0) {
        useUIStore.getState().setToastMessage(`REMOVED ${cleanDisplayName(itemToModify.name)}`);
      } else {
        useUIStore.getState().setToastMessage(`PACK: ${cleanDisplayName(itemToModify.name)} (${cur - 1})`);
      }
      setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
    }
  };

  return (
    <>
      <div className="max-w-7xl mx-auto w-full px-5 sm:px-8 md:px-16 lg:px-24 pb-24 flex flex-col lg:flex-row gap-10 lg:gap-24">
      
      {/* Left: Image Carousel (1: Sticker Artwork, 2: Phone Device Preview) */}
      <motion.div 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex-1 flex flex-col gap-3"
      >
        <div
          className="relative w-full aspect-square border border-[#1A1A1A] bg-[#0D0D0D] flex items-center justify-center overflow-hidden select-none group"
          onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const delta = e.changedTouches[0].clientX - touchStartX;
            if (delta < -40) setActiveSlide(1);
            else if (delta > 40) setActiveSlide(0);
            setTouchStartX(null);
          }}
        >
          {/* Subtle grid background */}
          <div className="absolute inset-0 opacity-[0.04] pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px]" />

          {/* Slide 1 vs Slide 2 */}
          <AnimatePresence mode="wait">
            {activeSlide === 0 ? (
              <motion.div
                key="slide-artwork"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="relative w-full h-full flex items-center justify-center"
              >
                <Image 
                  src={sticker.image_url} 
                  alt={cleanDisplayName(sticker.name)} 
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="p-8 md:p-16 object-contain z-10" 
                />
                <div className="absolute top-3 left-3 z-20 px-2.5 py-1 bg-black/75 border border-white/15 rounded font-mono text-[10px] tracking-widest text-white/75 uppercase">
                  01 / STICKER ARTWORK
                </div>
              </motion.div>
            ) : isA4Selected ? (
              <motion.div
                key="slide-a4-poster"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="relative w-full h-full flex flex-col justify-between p-3 sm:p-4 bg-gradient-to-b from-[#111315] via-[#090A0B] to-[#050505]"
              >
                {/* Row 1: Poster Header & Black/White Sheet Toggle */}
                <div className="shrink-0 z-30 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 bg-black/80 border border-[#b4ff39]/40 rounded font-mono text-[9px] sm:text-[10px] tracking-widest text-[#b4ff39] uppercase whitespace-nowrap">
                    02 / A4 POSTER (21×29.7 CM)
                  </span>
                  <div className="flex items-center bg-black/80 border border-white/15 rounded p-0.5 text-[9px] font-mono shrink-0">
                    <button
                      type="button"
                      onClick={() => setPosterBg("BLACK")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        posterBg === "BLACK" ? "bg-white text-black font-bold" : "text-white/60 hover:text-white"
                      }`}
                    >
                      BLACK
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosterBg("WHITE")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        posterBg === "WHITE" ? "bg-white text-black font-bold" : "text-white/60 hover:text-white"
                      }`}
                    >
                      WHITE
                    </button>
                  </div>
                </div>

                {/* Row 2: A4 Sheet Portrait Frame (No Device — Maximum Fit Print Preview) */}
                <div className="flex-1 min-h-0 flex items-center justify-center py-2 sm:py-3">
                  <div
                    className={`relative h-full max-h-[370px] w-auto aspect-[210/297] rounded-[3px] border transition-colors duration-300 overflow-hidden flex items-center justify-center ${
                      posterBg === "BLACK"
                        ? "bg-[#09090B] border-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.95)]"
                        : "bg-[#F7F7F5] border-black/15 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
                    }`}
                  >
                    <div className="relative w-full h-full p-2 sm:p-2.5 flex items-center justify-center">
                      <Image
                        src={sticker.image_url}
                        alt={`${cleanDisplayName(sticker.name)} A4 Poster`}
                        fill
                        sizes="300px"
                        className="object-contain p-1.5 sm:p-2"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 3: Scale Confirmation Label */}
                <div className="shrink-0 flex items-center justify-center z-30">
                  <span className="px-3 py-1 rounded bg-black/80 border border-white/15 font-mono text-[9px] sm:text-[10px] tracking-wider text-white/80 uppercase whitespace-nowrap">
                    MAX FIT ON A4 ({posterBg} SHEET) · 21×29.7 CM
                  </span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`slide-device-${previewDevice}`}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="relative w-full h-full flex flex-col justify-between p-3 sm:p-4 bg-gradient-to-b from-[#111315] via-[#090A0B] to-[#050505]"
              >
                {/* Row 1: Device Type Switcher (Phone / Laptop) & Finish Switcher */}
                <div className="shrink-0 z-30 flex items-center justify-between gap-2">
                  <div className="flex items-center bg-black/80 border border-[#b4ff39]/40 rounded p-0.5 text-[9px] font-mono shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDevice("PHONE")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        previewDevice === "PHONE" ? "bg-[#b4ff39] text-black font-bold" : "text-white/65 hover:text-white"
                      }`}
                    >
                      PHONE
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewDevice("LAPTOP")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        previewDevice === "LAPTOP" ? "bg-[#b4ff39] text-black font-bold" : "text-white/65 hover:text-white"
                      }`}
                    >
                      LAPTOP
                    </button>
                  </div>

                  <span className="hidden sm:inline-block font-mono text-[9px] tracking-widest text-white/55 uppercase whitespace-nowrap">
                    {selectedSizeObj.shortLabel}
                  </span>

                  <div className="flex items-center bg-black/80 border border-white/15 rounded p-0.5 text-[9px] font-mono shrink-0">
                    <button
                      type="button"
                      onClick={() => setDeviceFinish("DARK")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        deviceFinish === "DARK" ? "bg-white text-black font-bold" : "text-white/60 hover:text-white"
                      }`}
                    >
                      DARK
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeviceFinish("LIGHT")}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer whitespace-nowrap ${
                        deviceFinish === "LIGHT" ? "bg-white text-black font-bold" : "text-white/60 hover:text-white"
                      }`}
                    >
                      SILVER
                    </button>
                  </div>
                </div>

                {/* Row 2: Device Backside Mockup (Phone OR Laptop Lid) */}
                <div className="flex-1 min-h-0 flex items-center justify-center py-2 sm:py-3">
                  {previewDevice === "PHONE" ? (
                    <div
                      className={`relative h-full max-h-[355px] w-auto aspect-[71.5/147] rounded-[24px] sm:rounded-[30px] border-[3px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] overflow-hidden transition-colors duration-300 ${
                        deviceFinish === "DARK"
                          ? "bg-gradient-to-br from-[#23252a] via-[#121316] to-[#08090a] border-[#4b4f58]"
                          : "bg-gradient-to-br from-[#f2f3f5] via-[#dcdfe4] to-[#c4c8d0] border-[#ffffff]"
                      }`}
                    >
                      {/* Side Hardware Buttons */}
                      <div className="absolute -right-[3px] top-[28%] w-[2px] h-9 bg-white/30 rounded-l" />
                      <div className="absolute -left-[3px] top-[23%] w-[2px] h-6 bg-white/30 rounded-r" />
                      <div className="absolute -left-[3px] top-[33%] w-[2px] h-6 bg-white/30 rounded-r" />

                      {/* Glossy glass reflection */}
                      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.08] to-transparent pointer-events-none" />

                      {/* Top-Left Pro Camera Bump */}
                      <div
                        className={`absolute top-[4.5%] left-[7%] w-[38%] aspect-square rounded-[12px] sm:rounded-[16px] border p-1 sm:p-1.5 grid grid-cols-2 grid-rows-2 gap-1 shadow-md ${
                          deviceFinish === "DARK"
                            ? "bg-[#0d0e10]/95 border-white/15"
                            : "bg-[#e9ebef]/95 border-black/15"
                        }`}
                      >
                        <div className="rounded-full bg-[#090b0f] border-2 border-[#393d47] flex items-center justify-center">
                          <div className="w-[45%] h-[45%] rounded-full bg-[#1b2b48]" />
                        </div>
                        <div className="flex items-center justify-center">
                          <div className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-amber-100/80 border border-black/30" />
                        </div>
                        <div className="rounded-full bg-[#090b0f] border-2 border-[#393d47] flex items-center justify-center">
                          <div className="w-[45%] h-[45%] rounded-full bg-[#1b2b48]" />
                        </div>
                        <div className="rounded-full bg-[#090b0f] border-2 border-[#393d47] flex items-center justify-center">
                          <div className="w-[45%] h-[45%] rounded-full bg-[#142038]" />
                        </div>
                      </div>

                      {/* Subtle Brand Watermark near bottom */}
                      <div
                        className={`absolute bottom-[6%] inset-x-0 text-center font-display font-black tracking-[0.28em] text-[8px] sm:text-[9px] select-none pointer-events-none ${
                          deviceFinish === "DARK" ? "text-white/15" : "text-black/20"
                        }`}
                      >
                        DOTT.
                      </div>

                      {/* Placed Sticker to Scale */}
                      <div className="absolute inset-x-0 top-[42%] flex flex-col items-center justify-center pointer-events-none">
                        <div
                          style={{ width: `${phoneStickerWidthPct}%` }}
                          className="relative aspect-square transition-all duration-300 flex items-center justify-center"
                        >
                          <Image
                            src={sticker.image_url}
                            alt={`${cleanDisplayName(sticker.name)} on phone`}
                            fill
                            sizes="220px"
                            className="object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Realistic Laptop Lid Backside (~312mm x 221mm proportion) */
                    <div
                      className={`relative w-[88%] max-w-[385px] aspect-[312/221] rounded-[14px] sm:rounded-[18px] border-[3px] shadow-[0_24px_60px_rgba(0,0,0,0.9)] overflow-hidden transition-colors duration-300 flex items-center justify-center ${
                        deviceFinish === "DARK"
                          ? "bg-gradient-to-br from-[#23252a] via-[#131418] to-[#08090b] border-[#4b4f58]"
                          : "bg-gradient-to-br from-[#f0f2f5] via-[#dcdfe6] to-[#c3c7d0] border-[#ffffff]"
                      }`}
                    >
                      {/* Anodized metallic sheen */}
                      <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.08] to-transparent pointer-events-none" />

                      {/* Corner screw/foot dots for lid detail */}
                      <div className={`absolute top-2.5 left-2.5 w-1.5 h-1.5 rounded-full ${deviceFinish === "DARK" ? "bg-white/10" : "bg-black/10"}`} />
                      <div className={`absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full ${deviceFinish === "DARK" ? "bg-white/10" : "bg-black/10"}`} />

                      {/* Subtle Center-Top / Bottom Hinge Lip */}
                      <div
                        className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-[52%] h-2.5 sm:h-3 rounded-t-md ${
                          deviceFinish === "DARK" ? "bg-black/55 border-t border-white/10" : "bg-black/15 border-t border-black/10"
                        }`}
                      />
                      <div
                        className={`absolute bottom-5 inset-x-0 text-center font-display font-black tracking-[0.35em] text-[8px] sm:text-[9px] select-none pointer-events-none ${
                          deviceFinish === "DARK" ? "text-white/15" : "text-black/20"
                        }`}
                      >
                        DOTT.
                      </div>

                      {/* Placed Sticker to Scale on Laptop Lid */}
                      <div
                        style={{ width: `${laptopStickerWidthPct}%` }}
                        className="relative aspect-square transition-all duration-300 flex items-center justify-center pointer-events-none -translate-y-1"
                      >
                        <Image
                          src={sticker.image_url}
                          alt={`${cleanDisplayName(sticker.name)} on laptop backside`}
                          fill
                          sizes="220px"
                          className="object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.6)]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Row 3: Quick Sticker Size Comparison Pills */}
                <div className="shrink-0 flex flex-col items-center gap-1 z-30">
                  <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSelectSize(PHONE_STICKER_SIZE)}
                      className={`px-2 sm:px-2.5 py-1 rounded text-[8.5px] sm:text-[9.5px] font-mono font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedSize === PHONE_STICKER_SIZE
                          ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                          : "bg-black/80 text-white/70 border-white/20 hover:border-white/50"
                      }`}
                    >
                      35×35 · ₹25
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectSize(STANDARD_STICKER_SIZE)}
                      className={`px-2 sm:px-2.5 py-1 rounded text-[8.5px] sm:text-[9.5px] font-mono font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedSize === STANDARD_STICKER_SIZE
                          ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                          : "bg-black/80 text-white/70 border-white/20 hover:border-white/50"
                      }`}
                    >
                      45×45 · ₹29
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectSize(LARGE_STICKER_SIZE)}
                      className={`px-2 sm:px-2.5 py-1 rounded text-[8.5px] sm:text-[9.5px] font-mono font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedSize === LARGE_STICKER_SIZE
                          ? "bg-[#b4ff39] text-black border-[#b4ff39]"
                          : "bg-black/80 text-white/70 border-white/20 hover:border-white/50"
                      }`}
                    >
                      10×10CM · ₹49
                    </button>
                  </div>
                  {selectedSize === LARGE_STICKER_SIZE && previewDevice === "PHONE" && (
                    <div className="text-[8.5px] font-mono text-amber-300/90 tracking-wider uppercase text-center whitespace-nowrap">
                      10×10 CM IS WIDER THAN PHONE — SWITCH TO LAPTOP ABOVE
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Left / Right Carousel Navigation Arrows */}
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => setActiveSlide((prev) => (prev === 0 ? 1 : 0))}
            className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/75 border border-white/25 hover:border-[#b4ff39] text-white hover:text-[#b4ff39] flex items-center justify-center text-lg font-bold transition-colors cursor-pointer"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={() => setActiveSlide((prev) => (prev === 1 ? 0 : 1))}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/75 border border-white/25 hover:border-[#b4ff39] text-white hover:text-[#b4ff39] flex items-center justify-center text-lg font-bold transition-colors cursor-pointer"
          >
            ›
          </button>
        </div>

        {/* Carousel Thumbnails / Slide Selector */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSlide(0)}
            className={`flex items-center gap-3 p-2.5 border rounded-lg transition-all cursor-pointer text-left ${
              activeSlide === 0
                ? "border-[#b4ff39] bg-[#b4ff39]/10"
                : "border-white/15 bg-[#0D0D0D] hover:border-white/40"
            }`}
          >
            <div className="relative w-10 h-10 bg-black border border-white/10 rounded p-1 shrink-0">
              <Image
                src={sticker.image_url}
                alt="Sticker artwork"
                fill
                sizes="40px"
                className="object-contain p-1"
              />
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-[10px] font-bold tracking-wider uppercase whitespace-nowrap ${activeSlide === 0 ? "text-[#b4ff39]" : "text-white"}`}>
                01 · ARTWORK
              </div>
              <div className="font-mono text-[9px] text-white/50 truncate">
                Full Artwork Cut
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveSlide(1)}
            className={`flex items-center gap-3 p-2.5 border rounded-lg transition-all cursor-pointer text-left ${
              activeSlide === 1
                ? "border-[#b4ff39] bg-[#b4ff39]/10"
                : "border-white/15 bg-[#0D0D0D] hover:border-white/40"
            }`}
          >
            <div className="w-10 h-10 bg-black border border-white/10 rounded flex items-center justify-center shrink-0">
              {isA4Selected ? (
                <div className={`w-5 h-7 rounded-[2px] border flex items-center justify-center ${
                  posterBg === "WHITE" ? "bg-white border-black/30" : "bg-[#141416] border-white/50"
                }`}>
                  <div className="w-3.5 h-3.5 rounded-[1px] bg-[#b4ff39]/80" />
                </div>
              ) : (
                <div className="w-4 h-7 rounded-[4px] border border-white/60 bg-[#1a1c20] relative flex items-center justify-center">
                  <div className="w-2 h-2 rounded-[1px] bg-[#b4ff39]/80 mt-1" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className={`font-mono text-[10px] font-bold tracking-wider uppercase whitespace-nowrap ${activeSlide === 1 ? "text-[#b4ff39]" : "text-white"}`}>
                {isA4Selected ? "02 · A4 POSTER" : "02 · ON DEVICE"}
              </div>
              <div className="font-mono text-[9px] text-white/50 truncate">
                {isA4Selected ? "Black / White Sheet" : "Phone & Laptop"}
              </div>
            </div>
          </button>
        </div>
      </motion.div>

      {/* Right: Details & Add to Cart */}
      <motion.div 
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.1 }}
        className="flex-1 flex flex-col justify-center"
      >
        <div className="text-[#b4ff39] font-pixel text-xs tracking-[0.2em] mb-4 uppercase">
          /// {sticker.collection} DROP · OFFICIAL VINYL EDITION
        </div>
        
        <h1 className="font-display font-black text-2xl sm:text-4xl md:text-6xl uppercase tracking-tighter mb-4">
          {cleanDisplayName(sticker.name)}
        </h1>
        
        <div className="font-display font-bold text-3xl mb-6 text-white flex flex-wrap items-center gap-3">
          <span>₹{formatRupees(activeUnitPricePaise)}</span>
          <span className="text-xs font-mono text-white/40 tracking-wider font-normal">
            / {selectedSizeObj.shortLabel.toLowerCase()}
          </span>
        </div>

        <p className="text-white/60 text-sm md:text-base mb-6 leading-relaxed font-body">
          {sticker.description}
        </p>

        <div className="flex gap-2 flex-wrap mb-6">
          {sticker.tags.map(tag => (
            <span key={tag} className="border border-white/20 px-3 py-1 text-[10px] md:text-xs tracking-widest text-white/70 uppercase">
              {tag}
            </span>
          ))}
        </div>

        {/* Size Selector (Sneaker/Apparel-style size picker) */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[11px] font-mono font-bold tracking-[0.2em] text-white/80 uppercase">
              SELECT SIZE <span className="text-[#b4ff39]">({selectedSizeObj.dimensions})</span>
            </span>
            <span className="text-[10px] font-mono text-white/40 uppercase tracking-wider">
              {STICKER_SIZE_OPTIONS.length} SIZES AVAILABLE
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
            {STICKER_SIZE_OPTIONS.map((opt) => {
              const isSelected = selectedSize === opt.id;
              const optPricePaise = getUnitPriceForSize(basePricePaise, opt.id, isPoster);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectSize(opt.id)}
                  className={`relative p-2 sm:p-3 border-2 rounded-lg text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-w-0 overflow-hidden ${
                    isSelected
                      ? "border-[#b4ff39] bg-[#b4ff39]/10 shadow-[0_0_20px_rgba(180,255,57,0.2)]"
                      : "border-white/15 bg-[#121212] hover:border-white/40"
                  }`}
                >
                  <div className="min-w-0">
                    <span className={`inline-block text-[7.5px] sm:text-[8px] font-mono px-1.5 py-0.5 rounded uppercase mb-1.5 whitespace-nowrap ${
                      isSelected ? "bg-[#b4ff39] text-black font-bold" : "bg-white/10 text-white/60"
                    }`}>
                      {opt.badge}
                    </span>
                    <div className={`font-mono font-extrabold text-[11px] sm:text-sm tracking-tight whitespace-nowrap ${isSelected ? "text-[#b4ff39]" : "text-white"}`}>
                      {opt.shortLabel}
                    </div>
                    <div className="text-[8.5px] sm:text-[10px] font-mono text-white/50 truncate mt-0.5">{opt.label}</div>
                  </div>
                  <div className="font-mono font-extrabold text-xs sm:text-sm text-white pt-1 border-t border-white/10">
                    ₹{formatRupees(optPricePaise)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Highlighted Specs: Finish, Selected Size & Anti-Fade Material Formula */}
        <div className="mb-8 p-4 bg-[#141414] border-2 border-white/20 rounded-xl shadow-[0_4px_25px_rgba(0,0,0,0.6)] flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/40 flex items-center justify-center text-xl shrink-0">
                ✨
              </div>
              <div>
                <span className="block text-[9px] text-white/50 font-mono tracking-widest uppercase">FINISH</span>
                <span className="text-white font-extrabold text-sm md:text-base tracking-wide uppercase font-mono">
                  {sticker.finish || "GLOSS"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#b4ff39]/20 to-[#b4ff39]/5 border border-[#b4ff39]/40 flex items-center justify-center text-xl shrink-0">
                📐
              </div>
              <div>
                <span className="block text-[9px] text-white/50 font-mono tracking-widest uppercase">SIZE</span>
                <span className="text-white font-extrabold text-sm md:text-base tracking-wide uppercase font-mono">
                  {selectedSizeObj.dimensions}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded bg-[#b4ff39]/20 border border-[#b4ff39]/50 text-[#b4ff39] font-mono text-[9px] font-bold tracking-widest uppercase whitespace-nowrap shrink-0">
                NEW FORMULA
              </span>
              <span className="text-white/90 font-mono text-[10.5px] sm:text-[11px] font-bold tracking-wide">
                ANTI-FADE VINYL · WILL NOT FADE
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSlide(1)}
              className="text-[10px] font-mono text-[#b4ff39] hover:underline uppercase tracking-wider cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              {isA4Selected ? "PREVIEW A4 POSTER →" : "PREVIEW ON PHONE / LAPTOP →"}
            </button>
          </div>
        </div>

        {/* Enhanced Decorative Add to Pack Button & Reactive Quantity Controls */}
        <div className="pt-2 flex flex-col gap-4">
          {sticker.stock > 0 && sticker.stock <= 5 && (
            <div className="text-[#FF4E50] font-pixel text-[10px] tracking-[0.2em] text-center animate-pulse">
              /// WARNING: ONLY {sticker.stock} LEFT IN STOCK
            </div>
          )}
          
          {currentQty === 0 ? (
            <button 
              onClick={() => handleIncrement(sticker)}
              disabled={isOutOfStock}
              className="relative group w-full bg-[#b4ff39] hover:bg-white text-black font-display font-black tracking-[0.2em] text-sm md:text-base px-8 py-4 text-center transition-all duration-300 uppercase disabled:opacity-50 disabled:hover:bg-white cursor-pointer shadow-[0_0_25px_rgba(180,255,57,0.35)] hover:shadow-[0_0_35px_rgba(255,255,255,0.6)] rounded-sm overflow-hidden"
            >
              {/* Cyberpunk corner notches */}
              <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-black z-10" />
              <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-black z-10" />
              <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-black z-10" />
              <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-black z-10" />

              {/* Premium Glass reflection highlight edge */}
              <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none z-15" />
              {/* Glass subtle glossy wash */}
              <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-white/10 to-transparent pointer-events-none z-10 opacity-70 group-hover:opacity-100 transition-opacity" />
              
              <span className="relative z-10 flex items-center justify-center gap-2 group-hover:scale-105 transition-transform">
                <span>{isOutOfStock ? "SOLD OUT" : "CLICK TO ADD TO PACK"}</span>
                {!isOutOfStock && <span className="text-xl leading-none font-sans font-bold">+</span>}
              </span>
            </button>
          ) : (
            <div className="relative w-full bg-[#141414] border-2 border-[#b4ff39] text-white flex items-center justify-between p-1 rounded-sm shadow-[0_0_30px_rgba(180,255,57,0.3)]">
              {/* Corner brackets */}
              <div className="absolute -top-1 -left-1 w-2 h-2 border-t-2 border-l-2 border-[#b4ff39] pointer-events-none" />
              <div className="absolute -top-1 -right-1 w-2 h-2 border-t-2 border-r-2 border-[#b4ff39] pointer-events-none" />
              <div className="absolute -bottom-1 -left-1 w-2 h-2 border-b-2 border-l-2 border-[#b4ff39] pointer-events-none" />
              <div className="absolute -bottom-1 -right-1 w-2 h-2 border-b-2 border-r-2 border-[#b4ff39] pointer-events-none" />

              {/* Left Minus Button */}
              <button
                onClick={() => handleDecrement(sticker)}
                className="w-14 h-12 bg-white/10 hover:bg-[#FF4E50] text-white hover:text-black font-display font-black text-2xl flex items-center justify-center rounded transition-all cursor-pointer shrink-0"
                title="Decrease quantity"
              >
                −
              </button>

              {/* Center Quantity Display */}
              <div className="flex flex-col items-center justify-center px-4">
                <div className="flex items-baseline gap-2">
                  <span className="font-display font-black text-2xl md:text-3xl text-[#b4ff39] tracking-wider leading-none">
                    {currentQty}
                  </span>
                  <span className="text-xs md:text-sm font-mono font-bold text-white tracking-widest uppercase">
                    IN PACK
                  </span>
                </div>
                <span className="text-[10px] font-mono tracking-widest text-white/50 uppercase mt-0.5">
                  TOTAL ₹{currentQty * priceInRs}
                </span>
              </div>

              {/* Right Plus Button */}
              <button
                onClick={() => handleIncrement(sticker)}
                className="w-14 h-12 bg-[#b4ff39] hover:bg-white text-black font-display font-black text-2xl flex items-center justify-center rounded transition-all cursor-pointer shrink-0 shadow-[0_0_15px_rgba(180,255,57,0.4)]"
                title="Increase quantity"
              >
                +
              </button>
            </div>
          )}
        </div>

        {/* Bundle & Save Recommendation */}
        <div className="mt-8 border border-white/15 bg-black/70 p-4 rounded-lg shadow-lg">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="text-[#b4ff39] text-xs font-mono font-bold">⚡</span>
              <span className="font-mono text-xs font-bold tracking-wider text-white uppercase">BUY IN PACKS & SAVE</span>
            </div>
            <span className="bg-[#b4ff39]/20 text-[#b4ff39] font-mono text-[9px] px-2 py-0.5 rounded font-bold tracking-widest border border-[#b4ff39]/30">SAVINGS PERK</span>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="border border-[#b4ff39]/30 bg-[#b4ff39]/10 p-3 rounded-md">
              <div className="font-bold text-white text-xs mb-1 flex items-center justify-between">
                <span>CART OVER ₹250</span>
                <span className="text-[#b4ff39] font-mono text-[10px] font-bold">5 FREE STICKERS</span>
              </div>
              <p className="text-white/80 text-[11px] leading-relaxed">
                Reach ₹250 in your pack to get the <strong className="text-[#b4ff39]">next 5 stickers 100% FREE</strong> automatically.
              </p>
            </div>
            <div className="border border-white/10 bg-white/5 p-3 rounded-md">
              <div className="font-bold text-white text-xs mb-1 flex items-center justify-between">
                <span>FREE DELIVERY</span>
                <span className="text-[#b4ff39] font-mono text-[10px] font-bold">₹{freeShippingThreshold}+</span>
              </div>
              <p className="text-white/70 text-[11px] leading-relaxed">
                Cross ₹{freeShippingThreshold} to unlock 100% free express delivery anywhere in India.
              </p>
            </div>
            <div className="border border-white/10 bg-white/5 p-3 rounded-md">
              <div className="font-bold text-white text-xs mb-1 flex items-center justify-between">
                <span>TIER PERKS</span>
                <span className="text-[#b4ff39] font-mono text-[10px] font-bold">UP TO 15% OFF</span>
              </div>
              <p className="text-white/70 text-[11px] leading-relaxed">
                Advance toward GRID & MARK member tiers for extra automatic checkout discounts.
              </p>
            </div>
          </div>
        </div>
      </motion.div>

    </div>

    {/* Recommendations Section */}
    {recommendations.length > 0 && (
      <div className="max-w-7xl mx-auto w-full px-8 md:px-16 lg:px-24 pb-20 border-t border-white/10 pt-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <div className="text-[#b4ff39] font-pixel text-[10px] tracking-[0.2em] mb-1">/// COMPLETE YOUR PACK</div>
            <h2 className="font-display font-extrabold text-2xl md:text-3xl uppercase tracking-tight">RECOMMENDED SIGNALS</h2>
          </div>
          <div className="text-xs font-mono text-white/50">
            Pick {minStickersForFreeShipping} or more stickers for free delivery across India
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
          {recommendations.map((rec) => (
            <div 
              key={rec.id} 
              className="group border border-white/10 bg-[#111] p-4 flex flex-col justify-between hover:border-[#b4ff39]/50 transition-all rounded"
            >
              <Link href={`/stickers/${rec.slug}`} className="block relative aspect-square w-full mb-3 bg-black/60 border border-white/5 rounded p-4 overflow-hidden">
                <Image 
                  src={rec.image_url} 
                  alt={cleanDisplayName(rec.name)} 
                  fill 
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="object-contain p-2 group-hover:scale-105 transition-transform duration-300" 
                />
              </Link>
              
              <div>
                <div className="text-[10px] text-white/50 font-mono tracking-widest uppercase mb-1">
                  {rec.collection} EDITION
                </div>
                <Link href={`/stickers/${rec.slug}`} className="font-bold text-sm md:text-base text-white hover:text-[#b4ff39] transition-colors truncate block">
                  {cleanDisplayName(rec.name)}
                </Link>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-white/10">
                  <span className="font-display font-bold text-sm text-white">₹{rec.price / 100}</span>
                  {(() => {
                    const recItem = items.find(
                      (i) => i.sticker.id === rec.id && normalizeStickerSize(i.customSize) === getDefaultSizeForSticker(rec)
                    );
                    const recQty = recItem ? recItem.quantity : 0;
                    
                    if (recQty === 0) {
                      return (
                        <button 
                          onClick={(e) => {
                            e.preventDefault();
                            handleIncrement(rec);
                          }}
                          className="bg-white/10 hover:bg-[#b4ff39] hover:text-black text-white text-[9px] font-mono font-bold px-2.5 py-1.5 rounded transition-colors uppercase tracking-wider cursor-pointer"
                        >
                          + ADD
                        </button>
                      );
                    }

                    return (
                      <div className="inline-flex items-center bg-[#1a1a1a] border border-[#b4ff39] rounded overflow-hidden shadow-[0_0_10px_rgba(180,255,57,0.25)]">
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            handleDecrement(rec);
                          }}
                          className="w-7 h-7 flex items-center justify-center text-white/80 hover:bg-[#FF4E50] hover:text-black font-bold text-sm transition-colors cursor-pointer"
                          title="Decrease"
                        >
                          −
                        </button>
                        <span className="font-mono font-extrabold text-xs text-[#b4ff39] px-2 select-none">
                          {recQty}
                        </span>
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            handleIncrement(rec);
                          }}
                          className="w-7 h-7 flex items-center justify-center bg-[#b4ff39] text-black hover:bg-white font-bold text-sm transition-colors cursor-pointer"
                          title="Increase"
                        >
                          +
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )}
  </>
  );
}
