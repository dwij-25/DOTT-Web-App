"use client";

import { useEffect, useState } from "react";

const InstaIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const GdgLogoMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 48 26" fill="none" className={className} aria-hidden="true">
    <path d="M14.5 3.5L5.5 13L14.5 22.5" stroke="#EA4335" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M14.5 13L5.5 13" stroke="#4285F4" strokeWidth="5" strokeLinecap="round" opacity="0.95" />
    <path d="M33.5 3.5L42.5 13L33.5 22.5" stroke="#34A853" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M33.5 13L42.5 13" stroke="#FBBC05" strokeWidth="5" strokeLinecap="round" opacity="0.95" />
  </svg>
);

export default function DevFestInstagramBox() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-[160px] w-full max-w-7xl mx-auto my-6 bg-[#050505]" />;
  }

  return (
    <div className="block w-full mt-6 mb-6 px-4 md:px-0">
      <div className="relative w-full border-y-[4px] border-x-[4px] md:border-x-0 border-[#4285F4] rounded-xl md:rounded-none overflow-hidden bg-[#07090D] shadow-[0_6px_0_#1a3e7a] md:shadow-[0_8px_0_#1a3e7a] transition-all duration-150">
        {/* GDG 4-Color Top Accent Strip */}
        <div className="absolute top-0 left-0 right-0 h-1.5 flex pointer-events-none z-20">
          <div className="flex-1 bg-[#4285F4]" />
          <div className="flex-1 bg-[#EA4335]" />
          <div className="flex-1 bg-[#FBBC05]" />
          <div className="flex-1 bg-[#34A853]" />
        </div>

        {/* Pixel Dot-Matrix Background */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(circle, rgba(255,255,255,0.22) 1px, transparent 1px)",
            backgroundSize: "14px 14px",
          }}
        />
        <div className="absolute -left-6 top-6 w-24 h-24 bg-[#4285F4]/20 blur-2xl pointer-events-none" />
        <div className="absolute -right-6 bottom-6 w-24 h-24 bg-[#34A853]/20 blur-2xl pointer-events-none" />

        {/* Content */}
        <div className="relative z-10 max-w-7xl mx-auto px-5 md:px-10 py-6 md:py-8 flex flex-col lg:flex-row items-center justify-between gap-6">
          {/* Left: Official DOTT x GDG DevFest Identity from Envelope + Tag for Free Stickers */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4 md:gap-6 mb-4">
              <img
                src="/images/dott-gdg-collab.png"
                alt="DOTT x Google Developer Groups Ahmedabad"
                className="h-7 sm:h-8 md:h-9 w-auto object-contain"
              />
              <div className="w-[1px] h-6 bg-white/20 hidden sm:block" />
              <img
                src="/images/devfest-ahmedabad-logo.png"
                alt="DevFest Ahmedabad"
                className="h-7 sm:h-8 md:h-9 w-auto object-contain"
              />
            </div>

            <h3
              className="text-sm sm:text-lg md:text-2xl text-white uppercase tracking-tight leading-relaxed"
              style={{ fontFamily: "var(--font-start2p)" }}
            >
              TAG{" "}
              <span className="text-[#b4ff39]">@DOTT.DROP</span>
              {" "}ON INSTA · GET FREE STICKERS
            </h3>

            <p className="text-white/75 text-xs md:text-sm font-mono mt-2.5 max-w-2xl leading-relaxed">
              Post a story or reel from <strong className="text-white">DevFest Ahmedabad 2026 featuring DOTT</strong> (our stickers, envelope, or talk) &amp; tag <strong className="text-white">@dott.drop</strong> on Instagram to get <span className="text-[#FBBC05] font-bold">FREE DOTT stickers</span>!
            </p>
          </div>

          {/* Right: Instagram CTA */}
          <div className="flex flex-col gap-3 w-full sm:w-[320px] lg:w-[340px] shrink-0">
            <a
              href="https://www.instagram.com/dott.drop/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-12 inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] hover:brightness-110 text-white font-mono font-extrabold text-xs tracking-[0.12em] uppercase px-5 rounded border-2 border-white/40 shadow-[4px_4px_0_#000] active:translate-y-0.5 transition-all whitespace-nowrap"
            >
              <InstaIcon className="w-4 h-4 shrink-0" />
              <span>TAG @DOTT.DROP ↗</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
