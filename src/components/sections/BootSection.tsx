"use client";

import { Sticker } from "@prisma/client";
import { motion } from "framer-motion";
import { useCartStore, useUIStore } from "@/lib/store";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { getDefaultSizeForSticker } from "@/lib/sticker-sizes";

const LAUNCH_DATE = new Date("2026-06-13T05:17:00+05:30").getTime();

export default function BootSection({ stickers }: { stickers: Sticker[] }) {
  // Always display slots even if empty. Ensure 6 slots minimum for layout.
  const slots = Array.from({ length: Math.max(stickers.length, 6) }, (_, i) => 
    stickers.find(s => s.slot_number === i + 1) || null
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [isLive, setIsLive] = useState(true);
  const [timeLeft, setTimeLeft] = useState("");

  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEndEvent = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    
    if (isLeftSwipe) {
      handleNext();
    } else if (isRightSwipe) {
      handlePrev();
    }
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slots.length);
  };
  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slots.length) % slots.length);
  };

  useEffect(() => {
    const autoScroll = setInterval(() => {
      handleNext();
    }, 3000);
    return () => clearInterval(autoScroll);
  }, [slots.length]);

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date().getTime();
      const distance = LAUNCH_DATE - now;
      
      if (distance <= 0) {
        setIsLive(true);
        setTimeLeft("00:00:00:00");
      } else {
        setIsLive(false);
        const days = Math.floor(distance / (1000 * 60 * 60 * 24));
        const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((distance % (1000 * 60)) / 1000);
        
        setTimeLeft(`${days.toString().padStart(2, '0')}:${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      }
    };
    
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  const getRelativeIndex = (index: number) => {
    const half = Math.floor(slots.length / 2);
    let rel = (index - activeIndex) % slots.length;
    if (rel < -half) rel += slots.length;
    if (rel > half) rel -= slots.length;
    return rel;
  };

  const getCardStyle = (relativeIndex: number) => {
    const abs = Math.abs(relativeIndex);
    const sign = Math.sign(relativeIndex);
    
    if (abs === 0) {
      return { x: "0%", scale: 1, opacity: 1, zIndex: 10, filter: "blur(0px)" };
    } else if (abs === 1) {
      return { x: `${sign * 90}%`, scale: 0.8, opacity: 0.8, zIndex: 5, filter: "blur(1px)" }; 
    } else if (abs === 2) {
      return { x: `${sign * 160}%`, scale: 0.6, opacity: 0.3, zIndex: 3, filter: "blur(4px)" };
    } else {
      return { x: `${sign * 200}%`, scale: 0.4, opacity: 0, zIndex: 1, filter: "blur(8px)" };
    }
  };

  return (
    <section id="boot-section" className="relative w-full min-h-screen bg-[#050505] p-8 md:p-16 lg:p-24 overflow-hidden text-white font-body">
      {/* Background layer */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
      
      {/* Borders and Brackets */}
      <div className="absolute inset-4 border border-white/15 pointer-events-none" />
      
      {/* Corner L-brackets */}
      <div className="absolute top-4 left-4 w-[30px] h-[30px] border-t-2 border-l-2 border-white pointer-events-none" />
      <div className="absolute top-4 right-4 w-[30px] h-[30px] border-t-2 border-r-2 border-white pointer-events-none" />
      <div className="absolute bottom-4 left-4 w-[30px] h-[30px] border-b-2 border-l-2 border-white pointer-events-none" />
      <div className="absolute bottom-4 right-4 w-[30px] h-[30px] border-b-2 border-r-2 border-white pointer-events-none" />

      {/* Left Edge Gradient Bar */}
      <div className="absolute top-8 left-4 bottom-8 w-[3px] bg-gradient-to-b from-white to-transparent opacity-80 pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto">
        {/* Header Block */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end mb-16 gap-8">
          <div>
            <h2 className="font-display font-extrabold text-[50px] sm:text-[80px] md:text-[140px] leading-[0.9] tracking-[-0.05em] mb-6 text-glitch" data-text="BOOT">
              BOOT
            </h2>
            <div className="text-white/60 max-w-md">
              <p className="mb-2">Built for builders. Terminal culture. First runs.</p>
              <p>For the ones who start from nothing.</p>
            </div>
          </div>
          
          <div className="flex flex-col items-start lg:items-end gap-4">
            <div className="font-display font-bold text-4xl">₹{stickers[0]?.price ? stickers[0].price / 100 : 25} <span className="text-sm font-body text-white/50">/ sticker</span></div>

            <div className="border border-white/30 px-4 py-2 text-xs tracking-widest">
              DOTT BOOT COLLECTION
            </div>
            
            {/* Conditional Display: Countdown when locked */}
            {!isLive && (
              <div className="w-full lg:w-64 mt-2">
                <div className="flex flex-col">
                   <div className="flex flex-col sm:flex-row justify-between sm:items-center text-[10px] tracking-widest mb-2 text-[#FF4E50] gap-1">
                     <span>SYSTEM LOCKED</span>
                     <span className="animate-pulse">WAITING FOR UPLINK</span>
                   </div>
                   <div className="font-mono text-xl font-bold tracking-widest text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]">
                     T-{timeLeft}
                   </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Coverflow Container */}
        <div 
          className="relative w-full h-[500px] md:h-[600px] flex items-center justify-center mt-12"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEndEvent}
        >
          {/* Left Arrow */}
          <button 
            onClick={handlePrev}
            className="absolute left-0 lg:left-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 bg-black/50 border border-white/20 flex items-center justify-center opacity-30 hover:opacity-100 hover:bg-white hover:text-black transition-all"
          >
            ←
          </button>

          {/* Right Arrow */}
          <button 
            onClick={handleNext}
            className="absolute right-0 lg:right-8 top-1/2 -translate-y-1/2 z-50 w-12 h-12 bg-black/50 border border-white/20 flex items-center justify-center opacity-30 hover:opacity-100 hover:bg-white hover:text-black transition-all"
          >
            →
          </button>

          {/* Cards */}
          {slots.map((sticker, idx) => {
            const rel = getRelativeIndex(idx);
            const style = getCardStyle(rel);
            
            return (
              <motion.div
                key={sticker?.id || `empty-${idx}`}
                initial={false}
                animate={{
                  x: style.x,
                  scale: style.scale,
                  opacity: style.opacity,
                  zIndex: style.zIndex,
                  filter: style.filter
                }}
                transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
                className="absolute w-[280px] md:w-[350px] lg:w-[400px] cursor-pointer"
                onClick={() => {
                  if (rel !== 0) setActiveIndex(idx);
                }}
              >
                <div className={`transition-all duration-300 w-full h-full ${rel !== 0 ? 'pointer-events-none' : ''}`}>
                  <BootCard 
                    sticker={sticker} 
                    index={idx + 1} 
                    isActive={rel === 0} 
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function BootCard({ sticker, index, isActive }: { sticker: Sticker | null; index: number; isActive?: boolean }) {
  const router = useRouter();
  const addItem = useCartStore(state => state.addItem);
  const [isLive, setIsLive] = useState(true);

  useEffect(() => {
    setIsLive(new Date().getTime() >= LAUNCH_DATE);
    const timer = setInterval(() => {
      setIsLive(new Date().getTime() >= LAUNCH_DATE);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  if (!sticker) {
    return (
      <div className="relative aspect-[3/4] border border-white/15 bg-black/40 flex items-center justify-center">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:10px_10px]" />
        <div className="text-center z-10">
          <div className="text-white/20 font-display text-3xl mb-2">✦</div>
          <div className="text-xs tracking-widest text-white/40 border border-white/20 px-3 py-1">UPLOADING SOON</div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="relative w-full h-full aspect-[3/4]"
      onClick={() => {
        if (isActive && isLive && sticker) {
          router.push(`/stickers/${sticker.slug}`);
        }
      }}
    >
      <motion.div 
        className="group relative aspect-[3/4] w-full h-full border border-white/35 bg-[#0A0A0A] overflow-hidden flex flex-col transition-colors duration-500 hover:border-white/70"
        whileHover={isActive ? { y: -5 } : {}}
      >
        {/* Top Header Bar */}
        <div className="h-8 border-b border-white/35 flex justify-between items-center px-3 z-20 bg-black">
          <span className="text-[10px] tracking-widest">DOTT — BOOT</span>
          <div className="border border-white/30 w-4 h-4 flex items-center justify-center text-[10px]">✕</div>
        </div>

        <div className="flex-1 flex relative">
          {/* Measurement Ruler (left) */}
          <div className="w-6 border-r border-white/20 flex flex-col items-center py-2 z-20 bg-black">
            {[...Array(15)].map((_, i) => (
              <div key={i} className="flex-1 w-full flex items-center justify-end pr-1 border-b border-white/10 text-[8px] text-white/30">
                {i % 5 === 0 && i !== 0 ? i : "-"}
              </div>
            ))}
          </div>

          {/* Center Image Zone */}
          <div className="flex-1 relative flex items-center justify-center overflow-hidden">
            {/* Subtle Grid */}
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:20px_20px]" />
            
            {/* Target marks */}
            <div className="absolute top-1/2 left-0 w-full h-[1px] bg-white/20" />
            <div className="absolute left-1/2 top-0 h-full w-[1px] bg-white/20" />
            <div className="absolute top-4 left-4 text-xs text-white/30">○</div>
            <div className="absolute top-4 right-4 text-xs text-white/30">○</div>
            <div className="absolute bottom-4 left-4 text-xs text-white/30">○</div>
            <div className="absolute bottom-4 right-4 text-xs text-white/30">○</div>

            {/* Sparkles */}
            <div className="absolute top-12 right-12 text-white/40 text-[10px]">✦</div>
            <div className="absolute bottom-20 left-10 text-white/40 text-[8px]">✦</div>

            {/* Hover Glow & Scan Line */}
            <div className="absolute inset-0 bg-white/0 group-hover:bg-white/5 transition-colors duration-500 z-0" />
            <div className="absolute top-0 left-0 w-full h-1 bg-white opacity-0 group-hover:opacity-100 group-hover:animate-[scan_2s_linear_infinite] z-30" />

            {/* The Sticker Image */}
            <Image 
              src={sticker.image_url} 
              alt={sticker.name} 
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              priority={index <= 3}
              className={`relative z-10 p-6 object-contain drop-shadow-2xl transition-all duration-500 ${isLive ? 'group-hover:scale-105' : 'blur-md opacity-50'}`} 
            />
            
            {/* Locked Overlay */}
            {!isLive && (
              <div className="absolute inset-0 flex items-center justify-center z-50 backdrop-blur-md bg-black/40">
                <div className="border border-white/30 bg-black px-4 py-2 text-xs font-bold tracking-widest text-white/70">
                  UNLOCKS AT LAUNCH
                </div>
              </div>
            )}
            
            {/* Hover CTA */}
            {isLive && (
              <div className="absolute inset-0 flex items-center justify-center z-40 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-300 pointer-events-auto">
                <div className="flex gap-2 mt-32 transform translate-y-0 md:translate-y-4 md:group-hover:translate-y-0 transition-transform">
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      addItem(sticker, getDefaultSizeForSticker(sticker)); 
                      useUIStore.getState().setToastMessage(`ADDED ${sticker.name} TO PACK`);
                      setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
                    }}
                    className="bg-white text-black font-bold px-4 py-2 tracking-widest text-[10px] hover:bg-gray-200 shadow-xl border border-black/10 cursor-pointer"
                  >
                    ADD TO PACK +
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Data Panel & Footer Customize Link */}
        <div className="border-t border-white/35 bg-black p-3 z-20 flex flex-col justify-between gap-2.5">
          <div className="flex justify-between items-start">
            <div className="flex-1 pr-2 overflow-hidden">
              <h4 className="text-white font-bold text-[11px] md:text-xs tracking-wide uppercase truncate max-w-[220px] font-display" title={sticker.name}>
                {sticker.name}
              </h4>
            </div>
            <div className="font-body font-bold text-sm shrink-0">₹{sticker.price / 100}</div>
          </div>
          
          <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-white/15">
            <span className="text-white/50 text-[9px] font-mono tracking-widest uppercase">
              OFFICIAL EDITION
            </span>
            <Link
              href={`/stickers/${sticker.slug}`}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#b4ff39] hover:bg-white text-black font-mono font-black text-[9.5px] tracking-widest uppercase px-2.5 py-1 transition-colors shrink-0"
            >
              CUSTOMIZE SIZE →
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
