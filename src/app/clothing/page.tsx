"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import PageLoader from "@/components/ui/PageLoader";

export default function ClothingComingSoonPage() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [statusNote, setStatusNote] = useState("");

  const handleNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes("@")) {
      setStatus("error");
      setStatusNote("Please enter a valid email address.");
      return;
    }

    setStatus("submitting");
    setStatusNote("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: 5,
          email: trimmed,
          message: `CLOTHING DROP EARLY ACCESS WAITLIST REQUEST: ${trimmed}`,
        }),
      });
      if (res.ok) {
        setStatus("done");
        setEmail("");
        setStatusNote("YOU ARE ON THE LIST. FIRST ACCESS UNLOCKED.");
      } else {
        setStatus("error");
        setStatusNote("Could not save right now. DM @dott.drop on Instagram for early access.");
      }
    } catch {
      setStatus("error");
      setStatusNote("Network error. Please try again.");
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#050505] text-white pt-28 pb-24 px-5 sm:px-8 md:px-16 relative overflow-hidden flex flex-col justify-center font-body selection:bg-[#b4ff39] selection:text-black">
      <PageLoader variant="VAULT" />

      {/* Subtle Pixel Grid & Ambient Glow */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:28px_28px] pointer-events-none" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-[#b4ff39]/[0.07] rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-4xl mx-auto w-full relative z-10 flex flex-col items-center text-center">
        {/* Status Pill */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2.5 border border-[#b4ff39]/50 bg-[#b4ff39]/10 px-4 py-1.5 rounded-full mb-8"
        >
          <span className="w-2 h-2 rounded-full bg-[#b4ff39] animate-pulse" />
          <span className="font-pixel text-[10px] tracking-[0.22em] text-[#b4ff39] uppercase">
            DROP 002 // APPAREL DIVISION
          </span>
        </motion.div>

        {/* Main Title */}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="font-display font-black text-4xl sm:text-6xl md:text-8xl tracking-tighter uppercase leading-[0.95] mb-6"
        >
          DOTT <span className="text-[#b4ff39]">CLOTHING</span>
        </motion.h1>

        {/* Coming Soon Lock Banner */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
          className="border-2 border-white/20 bg-[#0B0B0C]/90 px-6 sm:px-10 py-4 mb-8 shadow-[0_0_40px_rgba(0,0,0,0.8)] relative"
        >
          <div className="absolute -top-1 -left-1 w-2.5 h-2.5 border-t-2 border-l-2 border-[#b4ff39]" />
          <div className="absolute -top-1 -right-1 w-2.5 h-2.5 border-t-2 border-r-2 border-[#b4ff39]" />
          <div className="absolute -bottom-1 -left-1 w-2.5 h-2.5 border-b-2 border-l-2 border-[#b4ff39]" />
          <div className="absolute -bottom-1 -right-1 w-2.5 h-2.5 border-b-2 border-r-2 border-[#b4ff39]" />
          <div className="font-pixel text-base sm:text-2xl tracking-[0.25em] text-white uppercase">
            COMING SOON
          </div>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="max-w-xl text-white/65 text-sm sm:text-base leading-relaxed mb-10 font-mono"
        >
          Oversized tees, hoodies, and limited streetwear capsules crafted in 100% pure cotton with the exact same DOTT drop DNA. Launching very soon.
        </motion.p>

        {/* Teaser Spec Tiles */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl mb-10 text-left"
        >
          <div className="border border-white/15 bg-[#0D0D0F] p-4 rounded-lg">
            <div className="text-[10px] font-pixel text-[#b4ff39] tracking-widest mb-1.5">/// 01</div>
            <div className="font-display font-bold text-sm uppercase text-white mb-1">100% PURE COTTON</div>
            <div className="text-xs font-mono text-white/50">Soft breathable pure cotton silhouettes built for daily wear.</div>
          </div>
          <div className="border border-white/15 bg-[#0D0D0F] p-4 rounded-lg">
            <div className="text-[10px] font-pixel text-[#b4ff39] tracking-widest mb-1.5">/// 02</div>
            <div className="font-display font-bold text-sm uppercase text-white mb-1">LIMITED CAPSULES</div>
            <div className="text-xs font-mono text-white/50">Numbered seasonal drops. Zero mass restocks.</div>
          </div>
          <div className="border border-white/15 bg-[#0D0D0F] p-4 rounded-lg">
            <div className="text-[10px] font-pixel text-[#b4ff39] tracking-widest mb-1.5">/// 03</div>
            <div className="font-display font-bold text-sm uppercase text-white mb-1">FIRST ACCESS</div>
            <div className="text-xs font-mono text-white/50">Join the waitlist for early drop links.</div>
          </div>
        </motion.div>

        {/* Waitlist Notify Form */}
        <motion.form
          onSubmit={handleNotify}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.34 }}
          className="w-full max-w-md flex flex-col sm:flex-row gap-2.5 mb-4"
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ENTER YOUR EMAIL FOR EARLY ACCESS..."
            disabled={status === "done" || status === "submitting"}
            className="flex-1 bg-[#111] border border-white/25 focus:border-[#b4ff39] outline-none px-4 py-3.5 text-xs font-mono text-white placeholder:text-white/35 rounded-sm"
          />
          <button
            type="submit"
            disabled={status === "done" || status === "submitting"}
            className="bg-[#b4ff39] hover:bg-white text-black font-display font-black text-xs tracking-[0.2em] uppercase px-6 py-3.5 rounded-sm transition-colors cursor-pointer disabled:opacity-60 shrink-0"
          >
            {status === "submitting" ? "SAVING..." : status === "done" ? "LOCKED IN ✓" : "NOTIFY ME"}
          </button>
        </motion.form>

        {statusNote && (
          <div className={`text-xs font-mono tracking-wider mb-6 ${status === "done" ? "text-[#b4ff39]" : "text-red-400"}`}>
            {statusNote}
          </div>
        )}

        {/* Back to Stickers CTA */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/vault"
            className="border border-white/25 text-white hover:bg-white hover:text-black font-mono text-xs font-bold tracking-widest uppercase px-6 py-3 transition-colors"
          >
            EXPLORE STICKERS VAULT →
          </Link>
          <Link
            href="/"
            className="text-white/50 hover:text-white font-mono text-xs tracking-widest uppercase px-4 py-3 transition-colors"
          >
            ← BACK TO HOME
          </Link>
        </div>
      </div>
    </main>
  );
}
