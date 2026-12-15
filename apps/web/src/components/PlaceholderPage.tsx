import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

interface Props {
  title: string;
  /** Backend module that serves this screen, e.g. "orders". */
  module: string;
  phase: string;
  description: string;
}

/**
 * Temporary page created in Phase 0. It shows which phase builds the screen
 * and checks that the backend module answers. Module owners replace it.
 */
export function PlaceholderPage({ title, module, phase, description }: Props) {
  const status = useQuery({
    queryKey: ['module-status', module],
    queryFn: () => api.get<{ module: string; implemented: boolean }>(`/${module}/status`),
  });

  return (
    <section className="max-w-3xl">
      <h1 className="mb-2 text-2xl font-semibold">{title}</h1>
      <p className="mb-4 text-slate-600">{description}</p>
      <div className="rounded border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
        <p>
          This screen will be built in <strong>{phase}</strong>.
        </p>
        <p className="mt-1">
          Backend module <code>{module}</code>:{' '}
          {status.isLoading ? 'checking…' : status.isError ? 'not reachable' : 'connected'}
        </p>
      </div>
    </section>
  );
}
