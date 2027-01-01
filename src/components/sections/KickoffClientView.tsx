"use client";

import dynamic from "next/dynamic";
import { Sticker } from "@prisma/client";
import KickoffOverlays from "@/components/sections/KickoffOverlays";
import { useCartStore, useUIStore } from "@/lib/store";
import { DEFAULT_STICKER_SIZE, normalizeStickerSize, formatRupees } from "@/lib/sticker-sizes";
import Image from "next/image";
import Link from "next/link";

// Dynamically import the 3D experience to avoid SSR issues with Three.js
const KickoffExperience = dynamic(
  () => import("@/components/sections/KickoffExperience"),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-[#E83C3C] border-t-transparent rounded-full animate-spin" />
      </div>
    ),
  }
);

function cleanDisplayName(name?: string) {
  if (!name) return "KICKOFF DROP";
  return name.replace(/\s*#\d+\s*$/, "").trim();
}

export default function KickoffClientView({ stickers }: { stickers: Sticker[] }) {
  const items = useCartStore((state) => state.items);
  const addItem = useCartStore((state) => state.addItem);
  const updateQuantity = useCartStore((state) => state.updateQuantity);

  const handleAdd = (sticker: Sticker) => {
    addItem(sticker, DEFAULT_STICKER_SIZE);
    useUIStore.getState().setToastMessage(`ADDED ${cleanDisplayName(sticker.name)} TO PACK`);
    setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
  };

  return (
    <main className="relative w-full bg-[#050505]">
      {/* Fixed 3D Canvas in background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <KickoffExperience />
      </div>

      {/* Scrollable HTML Overlays */}
      <div className="relative z-10 w-full overflow-hidden">
        <KickoffOverlays />
      </div>

      {/* LIVE FOOTBALL STICKER DROP SECTION */}
      <section
        id="kickoff-drop"
        className="relative z-20 w-full bg-[#080808]/95 border-t-4 border-[#E83C3C] py-20 px-6 md:px-14 lg:px-20 backdrop-blur-md"
      >
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 border-b border-white/15 pb-8">
            <div>
              <div className="inline-flex items-center gap-2 bg-[#E83C3C]/15 border border-[#E83C3C]/50 px-3 py-1 rounded-full mb-4">
                <span className="w-2 h-2 rounded-full bg-[#b4ff39] animate-pulse" />
                <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#b4ff39] uppercase">
                  DROP 001 // LIVE ON THE PITCH
                </span>
              </div>
              <h2
                className="text-3xl md:text-5xl text-white uppercase leading-tight"
                style={{ fontFamily: "var(--font-start2p)" }}
              >
                DOTT X <span className="text-[#E83C3C]">KICKOFF</span>
              </h2>
              <p className="text-white/60 text-xs md:text-sm font-mono mt-3 max-w-2xl">
                Official football &amp; soccer vinyl editions. Click any sticker to pick custom sizes (35×35 mm Phone, 45×45 mm Standard, 10×10 cm, or A4 Poster) or add directly to your pack.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <Link
                href="/vault"
                className="border border-white/25 text-white hover:bg-white hover:text-black font-mono text-xs font-bold tracking-widest px-5 py-3 uppercase transition-colors"
              >
                FULL VAULT ↗
              </Link>
            </div>
          </div>

          {/* Football Stickers Grid */}
          {stickers.length === 0 ? (
            <div className="py-20 text-center border border-white/10 font-mono text-white/50 text-sm">
              PITCH DROP RESTOCKING SOON.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 md:gap-6">
              {stickers.map((sticker) => {
                const cartItem = items.find(
                  (i) =>
                    i.sticker.id === sticker.id &&
                    normalizeStickerSize(i.customSize) === DEFAULT_STICKER_SIZE
                );
                const qty = cartItem ? cartItem.quantity : 0;
                const isOutOfStock = sticker.stock === 0;
                const pricePaise = sticker.price || 2500;

                return (
                  <div
                    key={sticker.id}
                    className="group relative border-2 border-white/15 hover:border-[#E83C3C] bg-[#0D0D0D] rounded-lg overflow-hidden flex flex-col justify-between transition-all duration-300 shadow-[0_6px_25px_rgba(0,0,0,0.6)]"
                  >
                    {/* Top Image */}
                    <Link
                      href={`/stickers/${sticker.slug}`}
                      className="relative aspect-square w-full bg-black/70 p-5 flex items-center justify-center overflow-hidden border-b border-white/10"
                    >
                      <div
                        className="absolute inset-0 opacity-10 pointer-events-none"
                        style={{
                          backgroundImage:
                            "linear-gradient(rgba(232,60,60,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(232,60,60,0.4) 1px, transparent 1px)",
                          backgroundSize: "16px 16px",
                        }}
                      />
                      <span className="absolute top-2.5 left-2.5 text-[9px] font-mono font-bold tracking-widest bg-[#E83C3C] text-white px-2 py-0.5 rounded z-10">
                        KICKOFF
                      </span>
                      <Image
                        src={sticker.image_url}
                        alt={cleanDisplayName(sticker.name)}
                        fill
                        sizes="(max-width: 768px) 50vw, 20vw"
                        className="object-contain p-4 group-hover:scale-110 transition-transform duration-300 relative z-10"
                      />
                    </Link>

                    {/* Info + Actions */}
                    <div className="p-3.5 flex flex-col gap-3 flex-1 justify-between bg-[#111]">
                      <div>
                        <Link
                          href={`/stickers/${sticker.slug}`}
                          className="font-display font-bold text-xs md:text-sm text-white hover:text-[#b4ff39] transition-colors line-clamp-2 uppercase leading-snug"
                          title={cleanDisplayName(sticker.name)}
                        >
                          {cleanDisplayName(sticker.name)}
                        </Link>
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex items-baseline gap-1.5 font-mono">
                            <span className="text-white/35 line-through text-[10px]">₹79</span>
                            <span className="text-white font-extrabold text-sm">
                              ₹{formatRupees(pricePaise)}
                            </span>
                          </div>
                          <Link
                            href={`/stickers/${sticker.slug}`}
                            className="text-[9px] font-mono text-[#b4ff39] hover:underline tracking-wider uppercase"
                          >
                            SIZES →
                          </Link>
                        </div>
                      </div>

                      {isOutOfStock ? (
                        <div className="w-full py-2.5 bg-zinc-900 border border-white/10 text-center text-[10px] font-mono text-red-400 font-bold tracking-widest uppercase">
                          SOLD OUT
                        </div>
                      ) : qty === 0 ? (
                        <button
                          onClick={() => handleAdd(sticker)}
                          className="w-full py-2.5 bg-[#E83C3C] hover:bg-[#b4ff39] text-white hover:text-black font-display font-black text-[10px] tracking-[0.15em] uppercase rounded transition-colors cursor-pointer"
                        >
                          ADD TO PACK +
                        </button>
                      ) : (
                        <div className="w-full flex items-center justify-between bg-black border border-[#b4ff39] rounded px-1 py-1">
                          <button
                            onClick={() => {
                              updateQuantity(sticker.id, qty - 1, DEFAULT_STICKER_SIZE);
                            }}
                            className="w-7 h-7 bg-white/10 hover:bg-[#E83C3C] text-white font-bold rounded flex items-center justify-center cursor-pointer"
                          >
                            −
                          </button>
                          <span className="font-mono font-bold text-xs text-[#b4ff39]">
                            {qty} IN PACK
                          </span>
                          <button
                            onClick={() => handleAdd(sticker)}
                            className="w-7 h-7 bg-[#b4ff39] hover:bg-white text-black font-bold rounded flex items-center justify-center cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
