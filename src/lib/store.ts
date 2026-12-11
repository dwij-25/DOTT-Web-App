import { create } from "zustand";
import { persist } from "zustand/middleware";
import { Sticker } from "@prisma/client";
import { DEFAULT_STICKER_SIZE, getDefaultSizeForSticker, normalizeStickerSize } from "@/lib/sticker-sizes";

export interface CartItem {
  sticker: Sticker;
  quantity: number;
  customSize?: string;
}

interface CartState {
  items: CartItem[];
  isDrawerOpen: boolean;
  promoCode: string | null;
  discountAmount: number;
  
  addItem: (sticker: Sticker, customSize?: string) => void;
  removeItem: (stickerId: string, customSize?: string) => void;
  updateQuantity: (stickerId: string, quantity: number, customSize?: string) => void;
  clearCart: () => void;
  
  toggleDrawer: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  
  setPromoCode: (code: string | null, discount: number) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      isDrawerOpen: false,
      promoCode: null,
      discountAmount: 0,

      addItem: (sticker, customSize) => set((state) => {
        const normalizedSize = normalizeStickerSize(customSize ?? getDefaultSizeForSticker(sticker));
        const currentItems = state.items;

        const existing = currentItems.find(
          (i) => i.sticker.id === sticker.id && normalizeStickerSize(i.customSize) === normalizedSize
        );
        if (existing) {
          return {
            items: currentItems.map((i) =>
              i.sticker.id === sticker.id && normalizeStickerSize(i.customSize) === normalizedSize
                ? { ...i, quantity: i.quantity + 1, customSize: normalizedSize }
                : i
            ),
          };
        }
        return {
          items: [...currentItems, { sticker, quantity: 1, customSize: normalizedSize }],
        };
      }),

      removeItem: (stickerId, customSize) => set((state) => {
        const fallback = state.items.find((i) => i.sticker.id === stickerId);
        const normalizedSize = customSize
          ? normalizeStickerSize(customSize)
          : fallback
            ? normalizeStickerSize(fallback.customSize)
            : DEFAULT_STICKER_SIZE;
        return {
          items: state.items.filter(
            (i) => !(i.sticker.id === stickerId && normalizeStickerSize(i.customSize) === normalizedSize)
          ),
        };
      }),

      updateQuantity: (stickerId, quantity, customSize) => set((state) => {
        const fallback = state.items.find((i) => i.sticker.id === stickerId);
        const normalizedSize = customSize
          ? normalizeStickerSize(customSize)
          : fallback
            ? normalizeStickerSize(fallback.customSize)
            : DEFAULT_STICKER_SIZE;
        if (quantity <= 0) {
          return {
            items: state.items.filter(
              (i) => !(i.sticker.id === stickerId && normalizeStickerSize(i.customSize) === normalizedSize)
            ),
          };
        }
        return {
          items: state.items.map((i) =>
            i.sticker.id === stickerId && normalizeStickerSize(i.customSize) === normalizedSize
              ? { ...i, quantity, customSize: normalizedSize }
              : i
          ),
        };
      }),

      clearCart: () => set({ items: [], promoCode: null, discountAmount: 0 }),

      toggleDrawer: () => set((state) => ({ isDrawerOpen: !state.isDrawerOpen })),
      openDrawer: () => set({ isDrawerOpen: true }),
      closeDrawer: () => set({ isDrawerOpen: false }),

      setPromoCode: (code, discount) => set({ promoCode: code, discountAmount: discount }),
    }),
    {
      name: "dott-cart-storage",
      partialize: (state) => ({ items: state.items }), // Only persist items
    }
  )
);

interface UIState {
  toastMessage: string | null;
  setToastMessage: (msg: string | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  toastMessage: null,
  setToastMessage: (msg) => set({ toastMessage: msg })
}));

interface AppState {
  soundEnabled: boolean;
  toggleSound: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      soundEnabled: true, // Default to true
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
    }),
    {
      name: "dott-app-storage",
    }
  )
);
