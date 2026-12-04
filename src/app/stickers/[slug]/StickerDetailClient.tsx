"use client";

import { useState } from "react";
import { Sticker } from "@prisma/client";
import { useCartStore, useUIStore } from "@/lib/store";
import {
  DEFAULT_STICKER_SIZE,
  STICKER_SIZE_OPTIONS,
  getStickerSizeOption,
  getUnitPriceForSize,
  normalizeStickerSize,
  formatRupees,
} from "@/lib/sticker-sizes";
import { motion } from "framer-motion";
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

  const [selectedSize, setSelectedSize] = useState<string>(DEFAULT_STICKER_SIZE);
  const selectedSizeObj = getStickerSizeOption(selectedSize);

  const currentCartItem = items.find(
    (i) => i.sticker.id === sticker.id && normalizeStickerSize(i.customSize) === selectedSize
  );
  const currentQty = currentCartItem ? currentCartItem.quantity : 0;

  const basePricePaise = sticker.price || 3300;
  const activeUnitPricePaise = getUnitPriceForSize(basePricePaise, selectedSize);
  const priceInRs = activeUnitPricePaise / 100;
  const devfest70OffPaise = Math.round(activeUnitPricePaise * 0.3);
  const devfest70OffLabel = selectedSize === DEFAULT_STICKER_SIZE ? "10" : formatRupees(devfest70OffPaise);
  const basePriceInRs = basePricePaise / 100;
  const freeShippingThreshold = 350;
  const minStickersForFreeShipping = Math.max(1, Math.ceil(freeShippingThreshold / basePriceInRs));

  const handleIncrement = (itemToModify: Sticker = sticker, customSizeOverride?: string) => {
    const sizeToUse =
      itemToModify.id === sticker.id
        ? (customSizeOverride || selectedSize)
        : DEFAULT_STICKER_SIZE;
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
        : DEFAULT_STICKER_SIZE;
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
      
      {/* Left: Image Viewer */}
      <motion.div 
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        className="flex-1"
      >
        <div className="relative w-full aspect-square border border-[#1A1A1A] bg-[#0D0D0D] flex items-center justify-center overflow-hidden">
          {/* Subtle noise */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px]" />
          <Image 
            src={sticker.image_url} 
            alt={cleanDisplayName(sticker.name)} 
            fill
            priority
            sizes="(max-width: 768px) 100vw, 50vw"
            className="p-8 md:p-16 object-contain z-10" 
          />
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
          <span className="text-[11px] font-mono font-bold bg-[#b4ff39]/15 text-[#b4ff39] border border-[#b4ff39]/40 px-2.5 py-1 rounded tracking-wider">
            ₹{devfest70OffLabel} WITH DEVFESTAHM (70% OFF)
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
              3 SIZES AVAILABLE
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
            {STICKER_SIZE_OPTIONS.map((opt) => {
              const isSelected = selectedSize === opt.id;
              const optPricePaise = getUnitPriceForSize(basePricePaise, opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedSize(opt.id)}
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
                    <div className={`font-display font-black text-[9.5px] sm:text-[13px] tracking-tight whitespace-nowrap truncate ${isSelected ? "text-[#b4ff39]" : "text-white"}`}>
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

        {/* Highlighted Specs: Gloss Finish & Selected Size */}
        <div className="mb-8 grid grid-cols-2 gap-3 p-4 bg-[#141414] border-2 border-white/20 rounded-xl shadow-[0_4px_25px_rgba(0,0,0,0.6)]">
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
                      (i) => i.sticker.id === rec.id && normalizeStickerSize(i.customSize) === DEFAULT_STICKER_SIZE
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
