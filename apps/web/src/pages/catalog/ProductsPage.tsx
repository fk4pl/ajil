import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney } from '../../api/money';
import {
  createProduct,
  kurusToLiraText,
  parseLiraToKurus,
  Product,
  searchProducts,
  updateProduct,
} from './catalogApi';

/** Supplier screen: add, edit and deactivate products. */
export function ProductsPage() {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const queryClient = useQueryClient();
  const products = useQuery({
    queryKey: ['products', text, ''],
    queryFn: () => searchProducts(text, ''),
  });

  const toggleActive = useMutation({
    mutationFn: (product: Product) => updateProduct(product.id, { active: !product.active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['products'] }),
  });

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Product management</h1>
        <button
          onClick={() => setEditing('new')}
          className="rounded bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-700"
        >
          New product
        </button>
      </div>

      {editing && (
        <ProductForm
          key={editing === 'new' ? 'new' : editing.id}
          product={editing === 'new' ? null : editing}
          onDone={() => setEditing(null)}
        />
      )}

      <input
        type="search"
        placeholder="Search…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="mb-4 w-80 rounded border border-slate-300 px-3 py-2"
      />
      {toggleActive.isError && <p className="mb-2 text-red-600">{toggleActive.error.message}</p>}
      {products.isError && <p className="text-red-600">{products.error.message}</p>}

      <table className="w-full rounded border border-slate-200 bg-white text-sm">
        <thead className="bg-slate-50 text-left text-slate-600">
          <tr>
            <th className="px-3 py-2">SKU</th>
            <th>Product</th>
            <th>Brand</th>
            <th>Fits</th>
            <th className="text-right">Price</th>
            <th className="px-3">Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {products.data?.map((product) => (
            <tr
              key={product.id}
              className={`border-t border-slate-100 ${product.active ? '' : 'text-slate-400'}`}
            >
              <td className="px-3 py-2 font-mono text-xs">{product.sku}</td>
              <td>{product.name}</td>
              <td>{product.brand}</td>
              <td>{product.compatibility}</td>
              <td className="text-right">{formatMoney(product.unitPrice)}</td>
              <td className="px-3">{product.active ? 'Active' : 'Inactive'}</td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                <button onClick={() => setEditing(product)} className="mr-3 hover:underline">
                  Edit
                </button>
                <button onClick={() => toggleActive.mutate(product)} className="hover:underline">
                  {product.active ? 'Deactivate' : 'Activate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function ProductForm({ product, onDone }: { product: Product | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [sku, setSku] = useState(product?.sku ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [brand, setBrand] = useState(product?.brand ?? '');
  const [compatibility, setCompatibility] = useState(product?.compatibility ?? '');
  const [price, setPrice] = useState(product ? kurusToLiraText(product.unitPrice) : '');
  const [formError, setFormError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (unitPrice: number) =>
      product
        ? updateProduct(product.id, { name, brand, compatibility, unitPrice })
        : createProduct({ sku, name, brand, compatibility, unitPrice }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      onDone();
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const unitPrice = parseLiraToKurus(price);
    if (unitPrice === null || unitPrice <= 0) {
      setFormError('Enter a positive price with at most two decimals, e.g. 125.50');
      return;
    }
    setFormError(null);
    save.mutate(unitPrice);
  }

  const field = 'w-full rounded border border-slate-300 px-3 py-2';
  return (
    <form
      onSubmit={handleSubmit}
      className="mb-6 max-w-2xl rounded border border-slate-200 bg-white p-4"
    >
      <h2 className="mb-3 font-medium">{product ? `Edit ${product.sku}` : 'New product'}</h2>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label>
          SKU
          <input
            required
            disabled={!!product}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            className={field}
          />
        </label>
        <label>
          Name
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={field}
          />
        </label>
        <label>
          Brand
          <input
            required
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className={field}
          />
        </label>
        <label>
          Price (TRY)
          <input
            required
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className={field}
          />
        </label>
        <label className="col-span-2">
          Compatibility
          <input
            required
            value={compatibility}
            onChange={(e) => setCompatibility(e.target.value)}
            className={field}
          />
        </label>
      </div>
      {(formError ?? save.error) && (
        <p className="mt-2 text-sm text-red-600">{formError ?? save.error?.message}</p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={save.isPending}
          className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
