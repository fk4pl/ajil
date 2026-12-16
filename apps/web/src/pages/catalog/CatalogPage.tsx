import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatMoney } from '../../api/money';
import { cart, useCart } from '../orders/cart';
import { Product, searchProducts } from './catalogApi';

/** Workshop screen: search and filter spare parts, add them to the cart. */
export function CatalogPage() {
  const [text, setText] = useState('');
  const [brand, setBrand] = useState('');
  const cartItems = useCart();

  const products = useQuery({
    queryKey: ['products', text, brand],
    queryFn: () => searchProducts(text, brand),
  });
  // Brand list for the filter, taken from the unfiltered catalogue.
  const allProducts = useQuery({
    queryKey: ['products', '', ''],
    queryFn: () => searchProducts('', ''),
  });
  const brands = [...new Set((allProducts.data ?? []).map((p) => p.brand))].sort();
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Catalogue</h1>
        <Link
          to="/cart"
          className="rounded bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-700"
        >
          Cart ({cartCount})
        </Link>
      </div>

      <div className="mb-4 flex gap-2">
        <input
          type="search"
          placeholder="Search name, SKU, brand or vehicle…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-80 rounded border border-slate-300 px-3 py-2"
        />
        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="rounded border border-slate-300 px-3 py-2"
        >
          <option value="">All brands</option>
          {brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </div>

      {products.isLoading && <p className="text-slate-500">Loading…</p>}
      {products.isError && <p className="text-red-600">{products.error.message}</p>}
      {products.data && products.data.length === 0 && (
        <p className="text-slate-500">No products match your search.</p>
      )}
      {products.data && products.data.length > 0 && (
        <table className="w-full rounded border border-slate-200 bg-white text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">SKU</th>
              <th>Product</th>
              <th>Brand</th>
              <th>Fits</th>
              <th className="text-right">Price</th>
              <th className="px-3 text-right">Add</th>
            </tr>
          </thead>
          <tbody>
            {products.data.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ProductRow({ product }: { product: Product }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  function add() {
    cart.add(
      { productId: product.id, sku: product.sku, name: product.name, unitPrice: product.unitPrice },
      quantity,
    );
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  }

  return (
    <tr className="border-t border-slate-100">
      <td className="px-3 py-2 font-mono text-xs">{product.sku}</td>
      <td>{product.name}</td>
      <td>{product.brand}</td>
      <td className="text-slate-600">{product.compatibility}</td>
      <td className="text-right">{formatMoney(product.unitPrice)}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <input
          type="number"
          min={1}
          max={10000}
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
          className="mr-2 w-16 rounded border border-slate-300 px-2 py-1"
          aria-label={`Quantity of ${product.name}`}
        />
        <button
          onClick={add}
          className="rounded border border-slate-300 px-2 py-1 hover:bg-slate-100"
        >
          {added ? 'Added ✓' : 'Add to cart'}
        </button>
      </td>
    </tr>
  );
}
