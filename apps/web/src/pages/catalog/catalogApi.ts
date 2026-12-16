import { api } from '../../api/client';

/** A product as returned by GET /api/catalog/products. unitPrice is kuruş. */
export interface Product {
  id: string;
  sku: string;
  name: string;
  brand: string;
  compatibility: string;
  unitPrice: number;
  active: boolean;
}

export interface ProductInput {
  sku?: string;
  name: string;
  brand: string;
  compatibility: string;
  unitPrice: number;
  active?: boolean;
}

export function searchProducts(text: string, brand: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (text.trim()) params.set('text', text.trim());
  if (brand) params.set('brand', brand);
  const query = params.toString();
  return api.get<Product[]>(`/catalog/products${query ? `?${query}` : ''}`);
}

export const createProduct = (input: ProductInput) => api.post<Product>('/catalog/products', input);

export const updateProduct = (id: string, changes: Partial<ProductInput>) =>
  api.patch<Product>(`/catalog/products/${id}`, changes);

/** Converts a TRY amount typed by the user ("125,50" or "125.50") to integer kuruş. */
export function parseLiraToKurus(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [lira, kurus = ''] = normalized.split('.');
  return Number(lira) * 100 + Number(kurus.padEnd(2, '0'));
}

/** Integer kuruş to an editable "125.50" string. */
export function kurusToLiraText(kurus: number): string {
  return `${Math.floor(kurus / 100)}.${String(kurus % 100).padStart(2, '0')}`;
}
