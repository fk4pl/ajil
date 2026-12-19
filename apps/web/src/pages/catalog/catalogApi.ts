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
