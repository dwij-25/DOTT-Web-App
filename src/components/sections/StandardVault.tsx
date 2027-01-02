"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Sticker } from "@prisma/client";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { useCartStore, useUIStore } from "@/lib/store";
import { getDefaultSizeForSticker, isPosterItem, normalizeStickerSize } from "@/lib/sticker-sizes";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";

const TAB_THEME = {
  STICKERS: {
    textAccent: "text-[#E83C3C]",
    borderAccentSoft: "border-[#E83C3C]/60",
    hoverBorderSoft: "hover:border-[#E83C3C]/50",
    focusBorder: "focus-within:border-[#E83C3C]",
    groupHoverText: "group-hover:text-[#E83C3C]",
    groupHoverBtn: "group-hover:bg-[#E83C3C] group-hover:text-white group-hover:shadow-[0_0_20px_rgba(232,60,60,0.25)]",
    activePill: "bg-[#E83C3C] text-white font-extrabold shadow-[0_0_12px_rgba(232,60,60,0.4)]",
    activeCountText: "text-white/80 font-bold",
    inactiveHoverPill: "bg-white/5 border border-white/15 text-white/70 hover:bg-[#E83C3C] hover:text-white hover:border-[#E83C3C]",
    hoverTagBtn: "bg-white/10 hover:bg-[#E83C3C] hover:text-white",
    loadMoreBtn: "border border-[#E83C3C] text-[#E83C3C] hover:bg-[#E83C3C] hover:text-white shadow-[0_0_15px_rgba(232,60,60,0.25)]",
    slotsCountText: "text-[#E83C3C]/80",
    fullVaultBtn: "border border-[#E83C3C]/60 text-[#E83C3C] hover:bg-[#E83C3C] hover:text-white shadow-[0_0_15px_rgba(232,60,60,0.25)]",
  },
  STAMPS: {
    textAccent: "text-[#A855F7]",
    borderAccentSoft: "border-[#A855F7]/60",
    hoverBorderSoft: "hover:border-[#A855F7]/50",
    focusBorder: "focus-within:border-[#A855F7]",
    groupHoverText: "group-hover:text-[#A855F7]",
    groupHoverBtn: "group-hover:bg-[#A855F7] group-hover:text-white group-hover:shadow-[0_0_20px_rgba(168,85,247,0.25)]",
    activePill: "bg-[#A855F7] text-white font-extrabold shadow-[0_0_12px_rgba(168,85,247,0.4)]",
    activeCountText: "text-white/80 font-bold",
    inactiveHoverPill: "bg-white/5 border border-white/15 text-white/70 hover:bg-[#A855F7] hover:text-white hover:border-[#A855F7]",
    hoverTagBtn: "bg-white/10 hover:bg-[#A855F7] hover:text-white",
    loadMoreBtn: "border border-[#A855F7] text-[#A855F7] hover:bg-[#A855F7] hover:text-white shadow-[0_0_15px_rgba(168,85,247,0.25)]",
    slotsCountText: "text-[#A855F7]/80",
    fullVaultBtn: "border border-[#A855F7]/60 text-[#A855F7] hover:bg-[#A855F7] hover:text-white shadow-[0_0_15px_rgba(168,85,247,0.25)]",
  },
  POSTERS: {
    textAccent: "text-[#b4ff39]",
    borderAccentSoft: "border-[#b4ff39]/60",
    hoverBorderSoft: "hover:border-[#b4ff39]/50",
    focusBorder: "focus-within:border-[#b4ff39]",
    groupHoverText: "group-hover:text-[#b4ff39]",
    groupHoverBtn: "group-hover:bg-[#b4ff39] group-hover:text-black group-hover:shadow-[0_0_20px_rgba(180,255,57,0.25)]",
    activePill: "bg-[#b4ff39] text-black font-extrabold shadow-[0_0_12px_rgba(180,255,57,0.4)]",
    activeCountText: "text-black/70 font-bold",
    inactiveHoverPill: "bg-white/5 border border-white/15 text-white/70 hover:bg-[#b4ff39] hover:text-black hover:border-[#b4ff39]",
    hoverTagBtn: "bg-white/10 hover:bg-[#b4ff39] hover:text-black",
    loadMoreBtn: "border border-[#b4ff39] text-[#b4ff39] hover:bg-[#b4ff39] hover:text-black shadow-[0_0_15px_rgba(180,255,57,0.25)]",
    slotsCountText: "text-[#b4ff39]/80",
    fullVaultBtn: "border border-[#b4ff39]/60 text-[#b4ff39] hover:bg-[#b4ff39] hover:text-black shadow-[0_0_15px_rgba(180,255,57,0.25)]",
  },
} as const;

export default function StandardVault({ initialStickers, limit }: { initialStickers: Sticker[], limit?: number }) {
  const [search, setSearch] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeTab, setActiveTab] = useState<"STICKERS" | "STAMPS" | "POSTERS">("STICKERS");
  const tabTheme = TAB_THEME[activeTab];
  const pathname = usePathname();
  const router = useRouter();
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tagParam = new URLSearchParams(window.location.search).get("tag");
    if (tagParam) {
      setSelectedTag(tagParam.trim().toUpperCase());
      setActiveTab("STICKERS");
    }
  }, []);

  // Compute tag frequencies across all active stickers, sorted by most used first
  const tagFrequencies = useMemo(() => {
    const counts: Record<string, number> = {};
    initialStickers.forEach(st => {
      (st.tags || []).forEach(rawTag => {
        const t = rawTag.trim().toUpperCase();
        if (t && t !== "STANDARD" && t !== "BOOT" && t !== "DROP") {
          counts[t] = (counts[t] || 0) + 1;
        }
      });
    });
    // Most used tag first, least used last
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [initialStickers]);

  // Handle click outside to close suggestions
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute live suggestions when user types in search
  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { tags: [], stickers: [] };

    const matchingTags = tagFrequencies
      .filter(([tag]) => tag.toLowerCase().includes(q))
      .slice(0, 5);

    const matchingStickers = initialStickers
      .filter(st => {
        const nameMatch = st.name.toLowerCase().includes(q);
        const tagMatch = st.tags?.some(t => t.toLowerCase().includes(q));
        return nameMatch || tagMatch;
      })
      .slice(0, 6);

    return { tags: matchingTags, stickers: matchingStickers };
  }, [search, tagFrequencies, initialStickers]);

  // We generate at least 250 slots, but if there are more stickers we extend the vault.
  const maxSlot = Math.max(250, ...initialStickers.map(st => st.slot_number || 0));
  const slots = useMemo(() => {
    return Array.from({ length: maxSlot }, (_, i) => {
      const s = initialStickers.find(st => st.slot_number === i + 1);
      return s || { slot_number: i + 1, is_empty: true };
    });
  }, [maxSlot, initialStickers]);

  const filteredSlots = useMemo(() => {
    return slots.filter((slot: any) => {
      const tags: string[] = slot.tags || [];
      const isStamp = tags.includes("STAMP");
      const isPoster = tags.includes("POSTER");
      
      if (activeTab === "STAMPS" && !isStamp) return false;
      if (activeTab === "POSTERS" && !isPoster) return false;
      if (activeTab === "STICKERS" && (isStamp || isPoster)) return false;

      // Empty slot handling
      if (slot.is_empty) {
        if (activeTab !== "STICKERS") return false;
        // If user is searching or has selected a tag, hide empty slots
        if (search.trim() !== "" || selectedTag !== null) return false;
        return true;
      }
      
      // Selected tag filter
      if (selectedTag) {
        const hasTag = tags.some(t => t.toUpperCase() === selectedTag.toUpperCase());
        if (!hasTag) return false;
      }

      // Search text filter: matches sticker name OR any of its tags
      if (search.trim() !== "") {
        const q = search.toLowerCase();
        const nameMatch = slot.name?.toLowerCase().includes(q);
        const tagMatch = tags.some((t: string) => t.toLowerCase().includes(q));
        if (!nameMatch && !tagMatch) return false;
      }
        
      return true;
    });
  }, [slots, activeTab, search, selectedTag]);

  const [visibleCount, setVisibleCount] = useState(limit || 40);
  const displayedSlots = limit ? filteredSlots.slice(0, limit) : filteredSlots.slice(0, visibleCount);

  return (
    <section className="relative w-full min-h-screen bg-[#0A0A0A] px-3 py-8 sm:p-8 md:p-16 lg:p-24 overflow-hidden z-10 font-body">
      <div className="max-w-7xl mx-auto">
        {/* Futuristic Marquee Header */}
        <div className="relative overflow-hidden mb-10 md:mb-12 border-y border-white/20 py-5 md:py-6 -mx-3 sm:-mx-8 md:-mx-16 lg:-mx-24 bg-white/5">
          <div className="absolute inset-0 bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px] opacity-10 pointer-events-none" />
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ repeat: Infinity, duration: 25, ease: "linear" }}
            className="flex w-max"
          >
            {[...Array(2)].map((_, i) => (
              <div key={i} className="flex gap-16 px-8 text-2xl md:text-4xl font-pixel text-white tracking-[0.2em] uppercase items-center">
                <span className="text-[#b4ff39]">///</span>
                <span>THE VAULT</span>
                <span className="text-[#b4ff39]">///</span>
                <span>SECURE YOUR MANIFEST</span>
                <span className="text-[#b4ff39]">///</span>
                <span>THE VAULT</span>
                <span className="text-[#b4ff39]">///</span>
                <span>SYSTEM OVERRIDE</span>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Custom Stickers Long Button (Only on full vault) */}
        {!limit && (
          <div className="mb-12">
            <Link 
              href="/custom"
              className={`group relative flex flex-col md:flex-row md:items-center justify-between w-full border border-white/20 bg-[#0D0D0D] p-6 ${tabTheme.hoverBorderSoft} transition-colors overflow-hidden gap-6`}
            >
              <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px]" />
              <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-4">
                <div className="flex flex-col">
                  <h2 className={`font-display font-black text-2xl uppercase ${tabTheme.groupHoverText} transition-colors`}>CREATE CUSTOM STICKERS</h2>
                </div>
                <p className="text-white/50 text-xs max-w-xl md:ml-8 leading-relaxed">
                  Your identity. Your design. Upload your own artwork at ₹35/sticker.
                </p>
              </div>
              <div className="relative z-10 flex-shrink-0">
                <span className={`inline-block bg-white text-black font-bold tracking-widest text-[10px] px-6 py-4 transition-colors uppercase shadow-[0_0_15px_rgba(255,255,255,0.1)] ${tabTheme.groupHoverBtn}`}>
                  ACCESS STUDIO ↗
                </span>
              </div>
            </Link>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex justify-center mb-8 relative z-40">
          <div className="inline-flex bg-black border-2 border-white/20 p-1 font-pixel text-xs">
            {(["STICKERS", "STAMPS", "POSTERS"] as const).map(tab => {
              const isActive = activeTab === tab;
              const bgColorClass = tab === "STICKERS" ? "bg-[#E83C3C]" : tab === "STAMPS" ? "bg-[#A855F7]" : "bg-[#b4ff39]";
              const textColorClass = isActive 
                ? (tab === "POSTERS" ? "text-black" : "text-white") 
                : "text-white hover:text-white/70";
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`relative px-6 py-3 transition-colors ${textColorClass}`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeTabIndicator"
                      className={`absolute inset-0 ${bgColorClass}`}
                      style={{ zIndex: 0 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">{tab}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Popular Tags Section */}
        {pathname !== '/' && (
          <div ref={searchRef} className="mb-12 relative z-50">
            {/* Search Input Bar */}
            <div className={`bg-[#121212] border-2 border-white/20 p-3.5 flex items-center gap-3 rounded-lg shadow-xl ${tabTheme.focusBorder} transition-colors relative`}>
              <span className={`${tabTheme.textAccent} font-mono text-sm`}>✦</span>
              <input
                type="text"
                placeholder="Search stickers by name or tag (e.g. anime, cassette, retro)..."
                className="bg-transparent border-none outline-none text-white w-full font-body text-sm placeholder:text-white/30"
                value={search}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setShowSuggestions(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setShowSuggestions(false);
                }}
              />
              {search && (
                <button 
                  onClick={() => {
                    setSearch("");
                    setShowSuggestions(false);
                  }} 
                  className="text-white/50 hover:text-white px-2 text-sm font-mono cursor-pointer"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Live Autocomplete Suggestions Dropdown */}
            {showSuggestions && search.trim().length > 0 && (suggestions.tags.length > 0 || suggestions.stickers.length > 0) && (
              <div className={`absolute left-0 right-0 top-full mt-2 bg-[#0E0E0E] border-2 ${tabTheme.borderAccentSoft} rounded-lg shadow-[0_10px_35px_rgba(0,0,0,0.9)] overflow-hidden z-[60] backdrop-blur-xl animate-in fade-in duration-200`}>
                {/* Matching Tags */}
                {suggestions.tags.length > 0 && (
                  <div className="p-3 border-b border-white/10">
                    <div className={`text-[10px] font-mono uppercase tracking-widest ${tabTheme.textAccent} mb-2 flex items-center gap-2`}>
                      <span>🏷️</span> MATCHING TAGS
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.tags.map(([tag, count]) => (
                        <button
                          key={tag}
                          onClick={() => {
                            setSelectedTag(tag);
                            setSearch("");
                            setShowSuggestions(false);
                          }}
                          className={`${tabTheme.hoverTagBtn} text-white text-xs px-2.5 py-1 rounded font-mono uppercase tracking-wide transition-colors flex items-center gap-1.5 cursor-pointer`}
                        >
                          <span>{tag}</span>
                          <span className="text-[10px] opacity-60">({count})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Matching Stickers */}
                {suggestions.stickers.length > 0 && (
                  <div className="p-2">
                    <div className={`text-[10px] font-mono uppercase tracking-widest ${tabTheme.textAccent} px-2 py-1 flex items-center gap-2`}>
                      <span>⚡</span> MATCHING STICKERS
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 mt-1">
                      {suggestions.stickers.map((stk) => (
                        <Link
                          key={stk.id}
                          href={`/stickers/${stk.slug}`}
                          onClick={() => setShowSuggestions(false)}
                          className="flex items-center gap-3 p-2 hover:bg-white/10 rounded-md transition-colors group cursor-pointer"
                        >
                          <div className="relative w-10 h-10 bg-black/60 rounded border border-white/10 shrink-0 overflow-hidden">
                            <Image
                              src={stk.image_url}
                              alt={cleanDisplayName(stk.name)}
                              fill
                              sizes="40px"
                              className="object-contain p-1"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className={`text-xs font-bold text-white ${tabTheme.groupHoverText} truncate uppercase font-display`}>
                              {cleanDisplayName(stk.name)}
                            </div>
                            <div className="text-[10px] font-mono text-white/50 flex items-center gap-2">
                              <span>₹{stk.price / 100}</span>
                              {stk.tags?.[0] && <span>· {stk.tags[0]}</span>}
                            </div>
                          </div>
                          <span className={`text-white/40 ${tabTheme.groupHoverText} text-xs font-mono`}>→</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Popular Tags Horizontal Bar (Ordered: Most used first -> least used last) */}
            {tagFrequencies.length > 0 && (
              <div className="mt-4 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/50 font-mono text-[10px] tracking-widest uppercase flex items-center gap-1.5">
                    <span className={tabTheme.textAccent}>///</span> FILTER BY POPULAR TAGS (MOST USED FIRST):
                  </span>
                  {(selectedTag || search) && (
                    <button
                      onClick={() => {
                        setSelectedTag(null);
                        setSearch("");
                      }}
                      className={`${tabTheme.textAccent} hover:underline text-[10px] font-mono uppercase tracking-wider cursor-pointer`}
                    >
                      RESET FILTERS ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent">
                  {/* ALL Pill */}
                  <button
                    onClick={() => setSelectedTag(null)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer ${
                      selectedTag === null
                        ? tabTheme.activePill
                        : tabTheme.inactiveHoverPill
                    }`}
                  >
                    ALL ({initialStickers.length})
                  </button>

                  {/* Individual Tags sorted by frequency: highest to lowest */}
                  {tagFrequencies.map(([tag, count]) => {
                    const isSelected = selectedTag?.toUpperCase() === tag.toUpperCase();
                    return (
                      <button
                        key={tag}
                        onClick={() => setSelectedTag(isSelected ? null : tag)}
                        className={`group shrink-0 px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? tabTheme.activePill
                            : tabTheme.inactiveHoverPill
                        }`}
                      >
                        <span>{tag}</span>
                        <span className={`text-[10px] transition-colors ${isSelected ? tabTheme.activeCountText : activeTab === "POSTERS" ? "text-white/40 group-hover:text-black/70" : "text-white/40 group-hover:text-white/80"}`}>
                          ({count})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dynamic Grid Layouts */}
        {activeTab === "STICKERS" && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 md:gap-6">
            {displayedSlots.map((slot: any) => (
              <VaultCard key={`slot-${slot.slot_number}`} slot={slot} />
            ))}
          </div>
        )}

        {activeTab === "STAMPS" && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 md:gap-6">
            {displayedSlots.length === 0 ? (
              <div className="col-span-full py-20 text-center font-pixel text-white/50">NO STAMPS ACQUIRED</div>
            ) : (
              displayedSlots.map((slot: any) => (
                <StampCard key={`stamp-${slot.slot_number}`} slot={slot} />
              ))
            )}
          </div>
        )}

        {activeTab === "POSTERS" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {displayedSlots.length === 0 ? (
              <div className="col-span-full py-32 text-center font-pixel text-white/50 border border-white/10 border-dashed">NO POSTERS ARCHIVED</div>
            ) : (
              displayedSlots.map((slot: any) => (
                <VaultCard key={`poster-${slot.slot_number}`} slot={slot} />
              ))
            )}
          </div>
        )}

        {/* Progressive Load More Button for Full Vault */}
        {!limit && visibleCount < filteredSlots.length && (
          <div className="mt-16 flex flex-col items-center justify-center">
            <button 
              onClick={() => setVisibleCount(prev => prev + 40)}
              className={`${tabTheme.loadMoreBtn} font-mono tracking-widest text-xs px-10 py-4 transition-all font-bold uppercase cursor-pointer`}
            >
              LOAD MORE SIGNALS ({filteredSlots.length - visibleCount} REMAINING) ↓
            </button>
            <span className={`text-[10px] ${tabTheme.slotsCountText} font-mono tracking-widest mt-3`}>
              SHOWING {displayedSlots.length} OF {filteredSlots.length} SLOTS
            </span>
          </div>
        )}

        {/* View More Link for Homepage */}
        {limit && (
          <div className="mt-16 flex justify-center">
            <Link 
              href="/vault" 
              className={`${tabTheme.fullVaultBtn} font-pixel tracking-widest text-xs px-12 py-5 transition-colors`}
            >
              ACCESS FULL VAULT DIRECTORY →
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

const DotChevron = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 12 16" className={`w-2.5 h-3.5 fill-current ${className}`}>
    <circle cx="2" cy="2" r="1.2" />
    <circle cx="5" cy="5" r="1.2" />
    <circle cx="8" cy="8" r="1.2" />
    <circle cx="5" cy="11" r="1.2" />
    <circle cx="2" cy="14" r="1.2" />
  </svg>
);

function cleanDisplayName(name?: string) {
  if (!name) return "VINYL DROP";
  const trimmed = name.trim();
  if (/^STANDARD\s+\d+$/i.test(trimmed)) {
    return "AESTHETIC VINYL";
  }
  if (/^BOOT\s+(STICKER\s+)?\d+$/i.test(trimmed)) {
    return "BOOTLEG CULTURE";
  }
  return trimmed.replace(/\s*#\d+\s*$/, "").trim();
}

function Y2KSliderButton({ 
  slot, 
  themeColor = "#E83C3C", 
  onAdd, 
  isOutOfStock 
}: { 
  slot: any; 
  themeColor?: string; 
  onAdd: () => void; 
  isOutOfStock: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragX = useMotionValue(0);
  const [isSliding, setIsSliding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const items = useCartStore(state => state.items);
  const addItem = useCartStore(state => state.addItem);
  const updateQuantity = useCartStore(state => state.updateQuantity);

  const defaultSize = getDefaultSizeForSticker(slot);
  const cartItem = items.find(
    (i) => i.sticker.id === slot.id && normalizeStickerSize(i.customSize) === defaultSize
  );
  const qty = cartItem ? cartItem.quantity : 0;

  const [dragWidth, setDragWidth] = useState(0);

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        const w = containerRef.current.offsetWidth;
        const kSize = window.innerWidth >= 768 ? 30 : 28;
        setDragWidth(Math.max(10, w - kSize - 8));
      }
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  // Fill bar grows strictly when dragged/sliding - strictly 0 at rest so NO outer halo/circle appears
  const bgWidth = useTransform(dragX, [0, dragWidth || 1], [0, (dragWidth || 1) + 36]);
  const fillOpacity = useTransform(dragX, [0, 4], [0, 1]);

  const triggerAdd = () => {
    if (isSliding || isOutOfStock) return;
    setIsSliding(true);
    setJustAdded(true);
    
    // Animate knob to full width
    animate(dragX, dragWidth, { type: "tween", duration: 0.28, ease: "easeOut" });

    // Add item to cart
    addItem(slot as Sticker, defaultSize);
    useUIStore.getState().setToastMessage(`ADDED ${cleanDisplayName(slot.name)} TO PACK`);
    setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);

    // After brief celebration showing "ADDED", transition to - / + controls
    setTimeout(() => {
      setJustAdded(false);
      setIsSliding(false);
      dragX.set(0);
    }, 700);
  };

  const handleDragEnd = () => {
    const currentX = dragX.get();
    if (currentX >= dragWidth - 12) {
      triggerAdd();
    } else {
      animate(dragX, 0, { type: "spring", stiffness: 350, damping: 28 });
    }
  };

  const handleMinus = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (qty > 0) {
      updateQuantity(slot.id, qty - 1, defaultSize);
      if (qty - 1 === 0) {
        useUIStore.getState().setToastMessage(`REMOVED ${cleanDisplayName(slot.name)}`);
      }
      setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
    }
  };

  const handlePlus = (e: React.MouseEvent) => {
    e.stopPropagation();
    addItem(slot as Sticker, defaultSize);
    useUIStore.getState().setToastMessage(`PACK: ${cleanDisplayName(slot.name)} (${qty + 1})`);
    setTimeout(() => useUIStore.getState().setToastMessage(null), 2000);
  };

  const PIXEL_NOTCH_CLIP =
    "polygon(0 4px, 2px 4px, 2px 2px, 4px 2px, 4px 0, calc(100% - 4px) 0, calc(100% - 4px) 2px, calc(100% - 2px) 2px, calc(100% - 2px) 4px, 100% 4px, 100% calc(100% - 4px), calc(100% - 2px) calc(100% - 4px), calc(100% - 2px) calc(100% - 2px), calc(100% - 4px) calc(100% - 2px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 2px), 2px calc(100% - 2px), 2px calc(100% - 4px), 0 calc(100% - 4px))";

  // If already in pack (and not celebrating justAdded), show - / + controls
  if (qty > 0 && !justAdded) {
    return (
      <div className="w-full select-none" onClick={e => e.stopPropagation()}>
        <div 
          className="relative w-full h-[34px] md:h-[38px] bg-[#000000] flex items-center justify-between px-1 transition-all"
          style={{ clipPath: PIXEL_NOTCH_CLIP }}
        >
          {/* Minus Button */}
          <button
            onClick={handleMinus}
            className="relative z-10 w-[26px] h-[26px] md:w-[30px] md:h-[30px] bg-white/15 hover:bg-[#FF4E50] active:scale-90 text-white flex items-center justify-center text-sm md:text-base font-bold transition-all cursor-pointer shrink-0"
            style={{ clipPath: PIXEL_NOTCH_CLIP }}
            title="Decrease quantity"
          >
            <span className="relative z-40">−</span>
          </button>

          {/* Middle: Qty in Pack & Price */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center select-none overflow-hidden px-1">
            <div className="flex items-center gap-1 leading-none">
              <span className="font-mono font-bold text-[11px] md:text-sm text-white leading-none">
                {qty}
              </span>
              <span className="text-[7px] md:text-[8px] font-mono font-bold text-white/80 tracking-wider uppercase leading-none">
                IN PACK
              </span>
            </div>
            <span className="text-[9px] md:text-[10px] font-mono font-extrabold tracking-tight leading-none mt-0.5" style={{ color: themeColor }}>
              ₹{(qty * ((slot.price || 2500) / 100))}
            </span>
          </div>

          {/* Plus Button */}
          <button
            onClick={handlePlus}
            className={`relative z-10 w-[26px] h-[26px] md:w-[30px] md:h-[30px] ${themeColor === "#b4ff39" ? "text-black" : "text-white"} flex items-center justify-center text-sm md:text-base font-bold transition-all cursor-pointer hover:brightness-110 active:scale-90 shrink-0`}
            style={{ backgroundColor: themeColor, clipPath: PIXEL_NOTCH_CLIP }}
            title="Increase quantity"
          >
            <span className="relative z-40">+</span>
          </button>
        </div>
      </div>
    );
  }

  // SWIPE TO ADD (Mobile) / CLICK TO ADD (Desktop) Pixel Slidebar
  return (
    <div className="w-full select-none" onClick={e => e.stopPropagation()}>
      <div 
        ref={containerRef}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative w-full h-[34px] md:h-[38px] bg-[#000000] overflow-hidden group cursor-pointer"
        style={{ clipPath: PIXEL_NOTCH_CLIP }}
        onClick={() => {
          if (!isOutOfStock && !isSliding) triggerAdd();
        }}
      >
        {/* Dynamic sliding fill bar in theme color */}
        <motion.div 
          className="absolute left-0 top-0 bottom-0 z-10 overflow-hidden pointer-events-none"
          style={{ 
            width: isSliding ? "100%" : bgWidth, 
            opacity: isSliding ? 1 : fillOpacity,
            backgroundColor: themeColor,
            clipPath: PIXEL_NOTCH_CLIP,
            transition: isSliding ? "width 0.28s cubic-bezier(0.16, 1, 0.3, 1)" : "none"
          }}
        >
          {/* ADDED text */}
          <div 
            className={`absolute inset-0 flex items-center justify-center font-display font-extrabold text-[11px] md:text-sm ${themeColor === "#b4ff39" ? "text-black" : "text-white"} tracking-[0.18em] uppercase leading-none`}
            style={{ opacity: isSliding || justAdded ? 1 : 0, transition: "opacity 0.15s" }}
          >
            ADDED
          </div>
        </motion.div>

        {/* Track Text: SWIPE TO ADD on Mobile, CLICK TO ADD on Desktop */}
        <div 
          className="absolute inset-y-0 left-[32px] md:left-[40px] right-[8px] md:right-[10px] flex items-center justify-center pointer-events-none z-10"
          style={{ opacity: isSliding || justAdded ? 0 : 1, transition: "opacity 0.2s" }}
        >
          <div
            className="font-display font-bold text-[8.5px] sm:text-[9.5px] md:text-[10.5px] tracking-[0.09em] md:tracking-[0.14em] uppercase whitespace-nowrap leading-none transition-colors duration-150"
            style={{ color: isHovered ? themeColor : "#FFFFFF" }}
          >
            <span className="md:hidden">SWIPE TO ADD</span>
            <span className="hidden md:inline">CLICK TO ADD</span>
          </div>
        </div>

        {/* Pixelated Slider Box with 4 DOTT Logo Dots */}
        {!isOutOfStock && !justAdded && (
          <motion.div
            drag="x"
            dragConstraints={{ left: 0, right: dragWidth }}
            dragElastic={0.05}
            dragMomentum={false}
            onDragEnd={handleDragEnd}
            style={{ x: dragX }}
            className="absolute left-[3px] md:left-[4px] top-1/2 -translate-y-1/2 w-[26px] h-[26px] md:w-[30px] md:h-[30px] z-20 flex items-center justify-center cursor-grab active:cursor-grabbing"
          >
            <div 
              className="relative w-full h-full flex items-center justify-center"
              style={{ backgroundColor: themeColor, clipPath: PIXEL_NOTCH_CLIP }}
            >
              <div className="relative z-40 grid grid-cols-2 gap-[2px] items-center justify-center">
                <span className="w-[4.5px] h-[4.5px] md:w-[5px] md:h-[5px] bg-black" />
                <span className="w-[4.5px] h-[4.5px] md:w-[5px] md:h-[5px] bg-black" />
                <span className="w-[4.5px] h-[4.5px] md:w-[5px] md:h-[5px] bg-black" />
                <span className="w-[4.5px] h-[4.5px] md:w-[5px] md:h-[5px] bg-black" />
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

function VaultCard({ slot }: { slot: any }) {
  const router = useRouter();
  const addItem = useCartStore(state => state.addItem);
  const [notifyMode, setNotifyMode] = useState(false);
  const [email, setEmail] = useState("");
  const [notifyStatus, setNotifyStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [isFlipped, setIsFlipped] = useState(false);

  if (slot.is_empty) {
    return (
      <div className="aspect-[3/4] rounded-lg border border-[#1A1A1A] bg-[#0D0D0D] flex flex-col items-center justify-center p-4 text-center">
        <div className="text-white/10 font-display text-2xl md:text-3xl mb-2">✦</div>
        <div className="text-[10px] text-white/30 tracking-widest animate-pulse font-pixel">COMING SOON</div>
      </div>
    );
  }

  const isOutOfStock = slot.stock === 0;
  const soldPercentage = slot.stock + slot.sold > 0 
    ? (slot.sold / (slot.stock + slot.sold)) * 100 
    : 0;

  const handleNotifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!email) return;
    
    setNotifyStatus("loading");
    try {
      const res = await fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, sticker_id: slot.id })
      });
      const data = await res.json();
      
      if (res.ok) {
        setNotifyStatus("success");
      } else {
        setNotifyStatus("error");
        setErrorMessage(data.error || "Failed to subscribe.");
      }
    } catch (err) {
      setNotifyStatus("error");
      setErrorMessage("Network error.");
    }
  };

  // Determine card color based on tags
  const colors = ["#00FFFF", "#FF00FF", "#b4ff39", "#FFA500", "#FF1493", "#39ff14"];
  let cardColor = "#b4ff39"; // default neon green
  if (slot.tags && slot.tags.length > 0) {
    const tag = slot.tags[0].toUpperCase();
    if (tag.includes("RARE") || tag.includes("HOLO")) cardColor = "#FF00FF";
    else if (tag.includes("SECRET")) cardColor = "#00FFFF";
    else cardColor = colors[tag.charCodeAt(0) % colors.length];
  }

  // Generate some deterministic random pixel positions for this card
  const pixelBlocks = useMemo(() => {
    const blocks = [];
    const seed = slot.slot_number * 1337;
    for (let i = 0; i < 8; i++) {
      blocks.push({
        left: `${((seed * (i + 1)) % 90)}%`,
        top: `${((seed * (i + 7)) % 80) + 10}%`,
        size: ((seed * i) % 3) + 1 // 1, 2, or 3
      });
    }
    return blocks;
  }, [slot.slot_number]);

  const handleCardClick = (e: React.MouseEvent) => {
    if (
      (e.target as HTMLElement).closest('button') || 
      (e.target as HTMLElement).closest('form') || 
      (e.target as HTMLElement).closest('input')
    ) {
      return;
    }
    router.push(`/stickers/${slot.slug}`);
  };

  return (
    <div 
      onClick={handleCardClick}
      className="group relative w-full aspect-[3/4] cursor-pointer"
    >
      <div className="w-full h-full rounded-lg overflow-hidden flex flex-col bg-[#111] border border-white/10 shadow-lg">
        {/* Top Image Section */}
        <div className="relative flex-1 min-h-0 bg-black overflow-hidden flex items-center justify-center">
          {/* Retro subtle texture */}
          <div className="absolute inset-0 bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px] opacity-10 z-10 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/50 z-0 pointer-events-none" />
          
          {/* Floating color pixels behind the image */}
          {pixelBlocks.map((px, i) => (
            <div 
              key={i}
              className="absolute z-10 pointer-events-none mix-blend-screen"
              style={{
                left: px.left,
                top: px.top,
                width: `${px.size * 6}px`,
                height: `${px.size * 6}px`,
                backgroundColor: isPosterItem(slot) ? "#b4ff39" : "#E83C3C"
              }}
            />
          ))}

          <Image 
            src={slot.image_url} 
            fill 
            sizes="(max-width: 768px) 50vw, 20vw"
            className={`object-contain p-3.5 md:p-6 z-20 filter transition-all duration-500 sepia-[0.3] ${isOutOfStock ? 'opacity-30 grayscale' : 'group-hover:scale-105'}`} 
            alt={slot.name} 
          />

          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none">
              <div className="bg-black/90 text-[#E83C3C] border-2 border-[#E83C3C] px-3 py-1 font-pixel font-bold tracking-widest text-[10px] shadow-[2px_2px_0_0_#E83C3C]">
                SOLD OUT
              </div>
            </div>
          )}
        </div>

        {/* Bottom Info Section (Solid Color Block - intrinsic height so button never clips on mobile) */}
        <div className="relative shrink-0 z-30 flex flex-col justify-between px-2 md:px-2.5 pt-2 pb-2.5 gap-2" style={{ backgroundColor: "#FFFFFF" }}>
          
          {/* Pixelated transition edge at the top */}
          <div className="absolute top-0 left-0 w-full h-5 md:h-7 -translate-y-full flex items-end opacity-100 text-white pointer-events-none">
            {/* Manual stepped pixel pattern */}
            <div className="w-[15%] h-[9px] md:h-[12px] bg-current" />
            <div className="w-[10%] h-[3px] md:h-[4px] bg-current" />
            <div className="w-[12%] h-[16px] md:h-[22px] bg-current" />
            <div className="w-[8%] h-[6px] md:h-[8px] bg-current" />
            <div className="w-[20%] h-[12px] md:h-[16px] bg-current" />
            <div className="w-[15%] h-[4px] md:h-[6px] bg-current" />
            <div className="w-[10%] h-[14px] md:h-[20px] bg-current" />
            <div className="w-[10%] h-[8px] md:h-[10px] bg-current" />
          </div>

          {/* Top metadata tags & Price */}
          <div className="px-0.5 flex items-center justify-between gap-1.5 relative z-10">
            <span 
              className="text-black font-bold text-[8.5px] md:text-[9.5px] font-display uppercase tracking-wider truncate min-w-0 flex-1" 
              title={cleanDisplayName(slot.name)}
            >
              {cleanDisplayName(slot.name)}
            </span>
            
            {/* Price display with discounted original price for stickers or A4 tag for posters */}
            <div className="flex items-baseline gap-1 font-sans text-[11px] md:text-xs shrink-0">
              {isPosterItem(slot) ? (
                <>
                  <span className="bg-black text-[#b4ff39] text-[8px] font-mono font-bold px-1 py-0.5 rounded">A4</span>
                  <span className="text-black font-extrabold tracking-tight">₹{slot.price ? (slot.price / 100) : 99}</span>
                </>
              ) : (
                <>
                  <span className="text-black/35 line-through text-[8.5px] md:text-[9px] font-medium">₹79</span>
                  <span className="text-black font-extrabold tracking-tight">₹{slot.price ? (slot.price / 100) : 25}</span>
                </>
              )}
            </div>
          </div>
          
          {/* Full-width Y2K Dot Chevron Slider Button */}
          <div className="relative w-full z-10">
            <style>{`
              @keyframes pulseChevron {
                0%, 100% { opacity: 0.15; }
                50% { opacity: 1; }
              }
            `}</style>

            {!isOutOfStock ? (
              <Y2KSliderButton 
                slot={slot} 
                themeColor={isPosterItem(slot) ? "#b4ff39" : "#E83C3C"} 
                onAdd={() => addItem(slot as Sticker, getDefaultSizeForSticker(slot))} 
                isOutOfStock={isOutOfStock} 
              />
            ) : !notifyMode ? (
              <button 
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setNotifyMode(true);
                }}
                className={`w-full ${isPosterItem(slot) ? "bg-[#b4ff39] text-black hover:bg-[#9de62b]" : "bg-[#E83C3C] text-white hover:bg-red-700"} h-[52px] text-[9px] font-pixel uppercase font-bold tracking-wider cursor-pointer border-t border-black`}
              >
                NOTIFY ME
              </button>
            ) : notifyStatus === "success" ? (
              <div className="w-full bg-zinc-800 text-zinc-400 h-[52px] flex items-center justify-center text-[9px] font-pixel uppercase font-bold tracking-wider text-center border-t border-black">
                SUBBED
              </div>
            ) : (
              <form onSubmit={handleNotifySubmit} className="flex border-t border-black w-full h-[52px] overflow-hidden" onClick={e => e.stopPropagation()}>
                <input 
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="EMAIL..."
                  required
                  className="bg-white text-black px-3 py-1 text-[8px] font-pixel outline-none min-w-0 flex-1"
                />
                <button type="submit" className={`bg-black ${isPosterItem(slot) ? "text-[#b4ff39]" : "text-[#E83C3C]"} text-[9px] font-pixel px-3`}>→</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StampCard({ slot }: { slot: any }) {
  const router = useRouter();
  const addItem = useCartStore(state => state.addItem);
  const isOutOfStock = slot.stock === 0;

  if (slot.is_empty) return null;

  // Generate some deterministic random pixel positions for this card
  const pixelBlocks = useMemo(() => {
    const blocks = [];
    const seed = slot.slot_number * 1337;
    for (let i = 0; i < 8; i++) {
      blocks.push({
        left: `${((seed * (i + 1)) % 90)}%`,
        top: `${((seed * (i + 7)) % 80) + 10}%`,
        size: ((seed * i) % 3) + 1 // 1, 2, or 3
      });
    }
    return blocks;
  }, [slot.slot_number]);

  const handleCardClick = (e: React.MouseEvent) => {
    if (
      (e.target as HTMLElement).closest('button') || 
      (e.target as HTMLElement).closest('form') || 
      (e.target as HTMLElement).closest('input')
    ) {
      return;
    }
    router.push(`/stickers/${slot.slug}`);
  };

  return (
    <div 
      onClick={handleCardClick}
      className="group relative w-full aspect-[3/4] cursor-pointer"
    >
      <div className="w-full h-full rounded-lg overflow-hidden flex flex-col bg-[#111] border border-white/10 shadow-lg">
        {/* Top Image Section */}
        <div className="relative flex-1 min-h-0 bg-black overflow-hidden flex items-center justify-center">
          {/* Retro subtle texture */}
          <div className="absolute inset-0 bg-[radial-gradient(#fff_1px,transparent_1px)] bg-[size:16px_16px] opacity-10 z-10 pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/50 z-0 pointer-events-none" />
          
          {/* Floating color pixels behind the image - PURPLE */}
          {pixelBlocks.map((px, i) => (
            <div 
              key={i}
              className="absolute z-10 pointer-events-none mix-blend-screen"
              style={{
                left: px.left,
                top: px.top,
                width: `${px.size * 6}px`,
                height: `${px.size * 6}px`,
                backgroundColor: "#A855F7" // PURPLE
              }}
            />
          ))}

          <Image 
            src={slot.image_url} 
            fill 
            sizes="(max-width: 768px) 50vw, 20vw"
            className={`object-contain p-3.5 md:p-6 z-20 filter transition-all duration-500 sepia-[0.3] ${isOutOfStock ? 'opacity-30 grayscale' : 'group-hover:scale-105'}`} 
            alt={slot.name} 
          />

          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none">
              <div className="bg-black/90 text-[#E83C3C] border-2 border-[#E83C3C] px-3 py-1 font-pixel font-bold tracking-widest text-[10px] shadow-[2px_2px_0_0_#E83C3C]">
                SOLD OUT
              </div>
            </div>
          )}
        </div>

        {/* Bottom Info Section (Solid Color Block - intrinsic height so button never clips on mobile) */}
        <div className="relative shrink-0 z-30 flex flex-col justify-between px-2 md:px-2.5 pt-2 pb-2.5 gap-2" style={{ backgroundColor: "#FFFFFF" }}>
          
          {/* Pixelated transition edge at the top */}
          <div className="absolute top-0 left-0 w-full h-5 md:h-7 -translate-y-full flex items-end opacity-100 text-white pointer-events-none">
            {/* Manual stepped pixel pattern */}
            <div className="w-[15%] h-[9px] md:h-[12px] bg-current" />
            <div className="w-[10%] h-[3px] md:h-[4px] bg-current" />
            <div className="w-[12%] h-[16px] md:h-[22px] bg-current" />
            <div className="w-[8%] h-[6px] md:h-[8px] bg-current" />
            <div className="w-[20%] h-[12px] md:h-[16px] bg-current" />
            <div className="w-[15%] h-[4px] md:h-[6px] bg-current" />
            <div className="w-[10%] h-[14px] md:h-[20px] bg-current" />
            <div className="w-[10%] h-[8px] md:h-[10px] bg-current" />
          </div>

          {/* Top metadata tags & Price */}
          <div className="px-0.5 flex items-center justify-between gap-1.5 relative z-10">
            <span 
              className="text-black font-bold text-[8.5px] md:text-[9.5px] font-display uppercase tracking-wider truncate min-w-0 flex-1" 
              title={cleanDisplayName(slot.name)}
            >
              {cleanDisplayName(slot.name)}
            </span>
            
            {/* Price display with discounted original price for stickers or A4 tag for posters */}
            <div className="flex items-baseline gap-1 font-sans text-[11px] md:text-xs shrink-0">
              {isPosterItem(slot) ? (
                <>
                  <span className="bg-black text-[#b4ff39] text-[8px] font-mono font-bold px-1 py-0.5 rounded">A4</span>
                  <span className="text-black font-extrabold tracking-tight">₹{slot.price ? (slot.price / 100) : 99}</span>
                </>
              ) : (
                <>
                  <span className="text-black/35 line-through text-[8.5px] md:text-[9px] font-medium">₹79</span>
                  <span className="text-black font-extrabold tracking-tight">₹{slot.price ? (slot.price / 100) : 25}</span>
                </>
              )}
            </div>
          </div>
          
          {/* Full-width Y2K Dot Chevron Slider Button - PURPLE ACCENTED */}
          <div className="relative w-full z-10">
            {!isOutOfStock ? (
              <Y2KSliderButton 
                slot={slot} 
                themeColor="#A855F7" 
                onAdd={() => addItem(slot as Sticker)} 
                isOutOfStock={isOutOfStock} 
              />
            ) : (
              <span className="w-full text-red-500 font-pixel font-bold py-[18px] text-[9px] uppercase tracking-wider text-center block bg-black border-t border-black">
                SOLD OUT
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
