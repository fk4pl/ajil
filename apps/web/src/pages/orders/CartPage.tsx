import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { formatMoney } from '../../api/money';
import { cart, cartTotal, useCart } from './cart';
import { ordersApi } from './ordersApi';

/** Workshop screen: review the cart and place the order, with an available-credit preview. */
export function CartPage() {
  const items = useCart();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const preview = useQuery({ queryKey: ['credit-preview'], queryFn: ordersApi.creditPreview });

  const placeOrder = useMutation({
    mutationFn: () =>
      ordersApi.place(items.map((i) => ({ productId: i.productId, quantity: i.quantity }))),
    onSuccess: () => {
      cart.clear();
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['credit-preview'] });
      navigate('/orders');
    },
  });

  const total = cartTotal(items);
  const available = preview.data?.available;
  const overLimit = available !== undefined && total > available;

  if (items.length === 0) {
    return (
      <section>
        <h1 className="mb-4 text-2xl font-semibold">Cart</h1>
        <p className="text-slate-500">
          Your cart is empty.{' '}
          <Link to="/catalog" className="underline">
            Browse the catalogue
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section className="max-w-4xl">
      <h1 className="mb-4 text-2xl font-semibold">Cart</h1>

      <table className="mb-4 w-full rounded border border-slate-200 bg-white text-sm">
        <thead className="bg-slate-50 text-left text-slate-600">
          <tr>
            <th className="px-3 py-2">Product</th>
            <th className="text-right">Unit price</th>
            <th className="text-right">Quantity</th>
            <th className="text-right">Total</th>
            <th className="px-3" />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.productId} className="border-t border-slate-100">
              <td className="px-3 py-2">
                {item.name} <span className="font-mono text-xs text-slate-500">{item.sku}</span>
              </td>
              <td className="text-right">{formatMoney(item.unitPrice)}</td>
              <td className="text-right">
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={item.quantity}
                  onChange={(e) =>
                    cart.setQuantity(
                      item.productId,
                      Math.max(1, Math.floor(Number(e.target.value) || 1)),
                    )
                  }
                  className="w-20 rounded border border-slate-300 px-2 py-1 text-right"
                  aria-label={`Quantity of ${item.name}`}
                />
              </td>
              <td className="text-right">{formatMoney(item.unitPrice * item.quantity)}</td>
              <td className="px-3 text-right">
                <button
                  onClick={() => cart.remove(item.productId)}
                  className="text-red-600 hover:underline"
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-slate-300 font-semibold">
            <td className="px-3 py-2" colSpan={3}>
              Order total
            </td>
            <td className="text-right">{formatMoney(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>

      <div className="mb-4 rounded border border-slate-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-medium">Credit preview</h2>
        {preview.isLoading && <p className="text-slate-500">Loading…</p>}
        {preview.isError && <p className="text-red-600">{preview.error.message}</p>}
        {preview.data && (
          <>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Figure label="Credit limit" value={preview.data.limit} />
              <Figure label="Current balance" value={preview.data.ledgerBalance} />
              <Figure label="Approved, not delivered" value={preview.data.approvedNotDelivered} />
              <Figure label="Available credit" value={preview.data.available} />
            </dl>
            <p className={`mt-3 ${overLimit ? 'text-red-700' : 'text-green-700'}`}>
              {overLimit
                ? `This order is ${formatMoney(total - preview.data.available)} over your available credit and will probably be rejected.`
                : 'This order fits into your available credit.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              This is a preview. The supplier runs the real credit check when approving the order.
            </p>
          </>
        )}
      </div>

      {placeOrder.isError && <p className="mb-2 text-red-600">{placeOrder.error.message}</p>}
      <button
        onClick={() => placeOrder.mutate()}
        disabled={placeOrder.isPending}
        className="rounded bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-700 disabled:opacity-50"
      >
        {placeOrder.isPending ? 'Placing order…' : 'Place order on credit'}
      </button>
    </section>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium">{formatMoney(value)}</dd>
    </div>
  );
}
