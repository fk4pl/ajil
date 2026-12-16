import { useSyncExternalStore } from 'react';

/**
 * The cart lives in the browser (localStorage, one entry per user) until the
 * order is placed; it is emptied on logout.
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

/** Each user has their own cart, so a shared browser never mixes carts. */
const storageKey = (userId: string) => `ajil_cart:${userId}`;
const listeners = new Set<() => void>();
let ownerId: string | null = null;
let items: CartItem[] = [];

function load(userId: string): CartItem[] {
  try {
    const saved = localStorage.getItem(storageKey(userId));
    return saved ? (JSON.parse(saved) as CartItem[]) : [];
  } catch {
    return [];
  }
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function save(next: CartItem[]): void {
  items = next;
  if (ownerId) localStorage.setItem(storageKey(ownerId), JSON.stringify(next));
  notify();
}

/**
 * Switches the cart to the logged-in user (null after logout). Called by
 * AuthProvider whenever the current user changes.
 */
export function setCartOwner(userId: string | null): void {
  if (userId === ownerId) return;
  ownerId = userId;
  items = userId ? load(userId) : [];
  notify();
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
  /** Empties the cart of the current user and removes it from localStorage. */
  clear(): void {
    if (ownerId) localStorage.removeItem(storageKey(ownerId));
    items = [];
    notify();
  },
};

/** React hook: re-renders when the cart changes. */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, () => items);
}

export function cartTotal(cartItems: CartItem[]): number {
  return cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
}
