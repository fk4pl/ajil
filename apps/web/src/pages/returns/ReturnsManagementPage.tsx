import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReturnTable } from './ReturnParts';
import { Return, ReturnStatus, returnsApi } from './returnsApi';

const FILTERS: { value: ReturnStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'APPROVED', label: 'Approved (waiting for parts)' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'REJECTED', label: 'Rejected' },
];

/**
 * Supplier screen: approve or reject return requests, and record when the
 * parts arrive. Receiving credits the workshop: its own invoice first, then
 * other open invoices; anything left is kept as credit for the next invoice.
 */
export function ReturnsManagementPage() {
  const [status, setStatus] = useState<ReturnStatus | ''>('REQUESTED');
  const returns = useQuery({
    queryKey: ['returns', 'all', status],
    queryFn: () => returnsApi.list(status || undefined),
  });

  return (
    <section className="max-w-6xl space-y-4">
      <h1 className="text-2xl font-semibold">Return management</h1>
      <div className="flex gap-2 text-sm">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatus(f.value)}
            className={`rounded px-3 py-1 ${
              status === f.value ? 'bg-slate-800 text-white' : 'bg-slate-200 hover:bg-slate-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {returns.isError && <p className="text-red-600">{returns.error.message}</p>}
      {returns.data?.length === 0 && <p className="text-slate-500">No returns.</p>}
      {returns.data && returns.data.length > 0 && (
        <ReturnTable
          returns={returns.data}
          showWorkshop
          actions={(ret) => <ReturnActions ret={ret} />}
        />
      )}
    </section>
  );
}

function ReturnActions({ ret }: { ret: Return }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const onSuccess = () => {
    queryClient.invalidateQueries({ queryKey: ['returns'] });
    queryClient.invalidateQueries({ queryKey: ['invoices'] });
  };
  const approve = useMutation({ mutationFn: () => returnsApi.approve(ret.id), onSuccess });
  const reject = useMutation({ mutationFn: () => returnsApi.reject(ret.id, reason), onSuccess });
  const receive = useMutation({ mutationFn: () => returnsApi.receive(ret.id), onSuccess });
  const error = approve.error ?? reject.error ?? receive.error;
  const busy = approve.isPending || reject.isPending || receive.isPending;

  return (
    <div className="flex flex-col gap-1 text-xs">
      {ret.status === 'REQUESTED' && !rejecting && (
        <div className="flex gap-1">
          <button
            disabled={busy}
            onClick={() => approve.mutate()}
            className="rounded bg-green-700 px-2 py-1 text-white hover:bg-green-600 disabled:opacity-50"
          >
            Approve
          </button>
          <button
            disabled={busy}
            onClick={() => setRejecting(true)}
            className="rounded bg-red-700 px-2 py-1 text-white hover:bg-red-600 disabled:opacity-50"
          >
            Reject
          </button>
        </div>
      )}
      {rejecting && (
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            reject.mutate();
          }}
        >
          <input
            value={reason}
            autoFocus
            maxLength={500}
            placeholder="Reason"
            onChange={(e) => setReason(e.target.value)}
            className="w-32 rounded border border-slate-300 px-1"
          />
          <button
            type="submit"
            disabled={busy || reason.trim().length < 3}
            className="rounded bg-red-700 px-2 py-1 text-white disabled:opacity-50"
          >
            Reject
          </button>
        </form>
      )}
      {ret.status === 'APPROVED' && (
        <button
          disabled={busy}
          onClick={() => receive.mutate()}
          className="rounded bg-blue-700 px-2 py-1 text-white hover:bg-blue-600 disabled:opacity-50"
        >
          Parts received
        </button>
      )}
      {error && <span className="text-red-600">{error.message}</span>}
    </div>
  );
}
