"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Copy, Check, ArrowRight } from "lucide-react";
import { useUIStore } from "@/lib/store";

export default function DevFestPromoBox() {
  const [mounted, setMounted] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleCopyCode = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("DEVFESTAHM").catch(() => {});
    }
    setCopied(true);
    useUIStore.getState().setToastMessage("COPIED DEVFESTAHM · 70% OFF!");
    setTimeout(() => {
      setCopied(false);
      useUIStore.getState().setToastMessage(null);
    }, 2500);
  };

  if (!mounted) {
    return <div className="h-[160px] w-full max-w-7xl mx-auto my-6 bg-[#050505]" />;
  }

  return (
    <div className="block w-full mt-6 mb-8 px-4 md:px-0">
      <div className="relative w-full border-y-[4px] border-x-[4px] md:border-x-0 border-[#b4ff39] rounded-xl md:rounded-none overflow-hidden bg-[#070B05] shadow-[0_6px_0_#2b5e10] md:shadow-[0_8px_0_#2b5e10] transition-all duration-150">
        {/* Subtle Pixel Grid */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              "linear-gradient(rgba(180,255,57,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(180,255,57,0.22) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="absolute -right-8 -top-8 w-36 h-36 bg-[#b4ff39]/15 blur-3xl pointer-events-none" />

        {/* Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-5 md:px-10 py-6 md:py-8 flex flex-col lg:flex-row items-center justify-between gap-6">
          {/* Left: Promo Code Details */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 mb-3.5">
              <img
                src="/images/devfest-ahmedabad-logo.png"
                alt="DevFest Ahmedabad"
                className="h-7 md:h-8 w-auto object-contain shrink-0"
              />
              <div className="text-[10px] md:text-xs font-mono font-bold tracking-[0.2em] text-[#b4ff39] uppercase">
                /// SPECIAL OFFER · VALID TILL 7TH DEC, 23:59 PM
              </div>
            </div>

            <h3
              className="text-sm sm:text-lg md:text-2xl text-white uppercase tracking-tight leading-relaxed"
              style={{ fontFamily: "var(--font-start2p)" }}
            >
              CODE: <span className="text-[#b4ff39]">DEVFESTAHM</span> ·{" "}
              <span className="whitespace-nowrap">70% OFF CART</span>
            </h3>

            <p className="text-white/75 text-xs md:text-sm font-mono mt-2.5 max-w-2xl leading-relaxed">
              Apply code <strong className="text-white">DEVFESTAHM</strong> at checkout to get <span className="text-[#b4ff39] font-bold">70% OFF your entire pack</span> (stickers at just ₹11.70 each) for the next 2 days.
            </p>
          </div>

          {/* Right: Stacked Actions (Copy Code + Shop Vault) */}
          <div className="flex flex-col gap-3 w-full sm:w-[320px] lg:w-[340px] shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="w-full h-12 inline-flex items-center justify-center gap-2 bg-[#b4ff39] hover:bg-white text-black font-mono font-extrabold text-xs tracking-[0.12em] uppercase px-5 rounded border-2 border-black shadow-[4px_4px_0_#000] active:translate-y-0.5 transition-all whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
              <span>{copied ? "COPIED DEVFESTAHM" : "COPY DEVFESTAHM"}</span>
            </button>

            <Link
              href="/vault"
              className="w-full h-12 inline-flex items-center justify-center gap-2 bg-black hover:bg-white text-white hover:text-black font-mono font-extrabold text-xs tracking-[0.12em] uppercase px-5 rounded border-2 border-white/40 shadow-[4px_4px_0_#000] active:translate-y-0.5 transition-all whitespace-nowrap"
            >
              <span>SHOP STICKERS</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
