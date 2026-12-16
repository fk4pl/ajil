import { useSyncExternalStore } from 'react';

/**
 * The cart lives in the browser (localStorage) until the order is placed.
 * Prices here are only for display: the server takes the current catalogue
 * price when the order is created.
 */
export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number; // kuruş
  quantity: number;
}

const STORAGE_KEY = 'ajil_cart';
const listeners = new Set<() => void>();
let items: CartItem[] = load();

function load(): CartItem[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as CartItem[]) : [];
  } catch {
    return [];
  }
}

function save(next: CartItem[]): void {
  items = next;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const cart = {
  add(item: Omit<CartItem, 'quantity'>, quantity: number): void {
    const existing = items.find((i) => i.productId === item.productId);
    if (existing) {
      save(items.map((i) => (i === existing ? { ...i, quantity: i.quantity + quantity } : i)));
    } else {
      save([...items, { ...item, quantity }]);
    }
  },
  setQuantity(productId: string, quantity: number): void {
    save(items.map((i) => (i.productId === productId ? { ...i, quantity } : i)));
  },
  remove(productId: string): void {
    save(items.filter((i) => i.productId !== productId));
  },
  clear(): void {
    save([]);
  },
};

/** React hook: re-renders when the cart changes. */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, () => items);
}

export function cartTotal(cartItems: CartItem[]): number {
  return cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}
