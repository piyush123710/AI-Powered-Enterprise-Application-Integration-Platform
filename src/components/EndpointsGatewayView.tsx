import { useState } from 'react';
import { Play, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ApiEndpointSpec, PipelineRuntime, RbacRole } from '../types/platform';

interface EndpointsGatewayViewProps {
  endpoints: ApiEndpointSpec[];
  token: string | null;
  activeRole: RbacRole;
  onAfterMutation?: () => void;
}

export function EndpointsGatewayView({
  endpoints,
  token,
  activeRole,
  onAfterMutation,
}: EndpointsGatewayViewProps) {
  const [runtimeFilter, setRuntimeFilter] = useState<'all' | PipelineRuntime>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(endpoints[0]?.id ?? 'ep-01');
  const [bodyDraft, setBodyDraft] = useState<string>(
    endpoints[0]?.sampleBody ? JSON.stringify(endpoints[0].sampleBody, null, 2) : '',
  );
  const [running, setRunning] = useState(false);
  const [responseState, setResponseState] = useState<{
    status: number;
    latencyMs: number;
    ok: boolean;
    body: unknown;
  } | null>(null);

  const filtered = endpoints.filter((ep) => {
    if (runtimeFilter !== 'all' && ep.runtime !== runtimeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selected = endpoints.find((e) => e.id === selectedId) ?? filtered[0] ?? endpoints[0];

  function handleSelectEndpoint(ep: ApiEndpointSpec) {
    setSelectedId(ep.id);
    setBodyDraft(ep.sampleBody ? JSON.stringify(ep.sampleBody, null, 2) : '');
    setResponseState(null);
  }

  async function handleExecute() {
    if (!selected) return;
    let parsedBody: unknown = undefined;
    if (selected.method !== 'GET' && bodyDraft.trim()) {
      try {
        parsedBody = JSON.parse(bodyDraft);
      } catch {
        setResponseState({
          status: 400,
          latencyMs: 0,
          ok: false,
          body: { error: 'ClientValidationError', message: 'Request body must be valid JSON.' },
        });
        return;
      }
    }

    setRunning(true);
    const res = await apiRequest<unknown>(selected.path, {
      method: selected.method,
      token,
      body: parsedBody,
    });
    setRunning(false);
    setResponseState({
      status: res.status,
      latencyMs: res.latencyMs,
      ok: res.ok,
      body: res.data ?? { error: res.error },
    });
    if (res.ok && selected.method !== 'GET' && onAfterMutation) {
      onAfterMutation();
    }
  }

  const nodeCount = endpoints.filter((e) => e.runtime === 'Node.js Express').length;
  const fastApiCount = endpoints.filter((e) => e.runtime === 'Python FastAPI').length;

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 28 endpoints..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setRuntimeFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtimeFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({endpoints.length})
            </button>
            <button
              type="button"
              onClick={() => setRuntimeFilter('Node.js Express')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtimeFilter === 'Node.js Express'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Node.js Express ({nodeCount})
            </button>
            <button
              type="button"
              onClick={() => setRuntimeFilter('Python FastAPI')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                runtimeFilter === 'Python FastAPI'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Python FastAPI ({fastApiCount})
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-500 font-mono">
          Active RBAC Role: <span className="font-semibold text-slate-900">{activeRole}</span>
        </p>
      </div>

      {/* Split Catalog & Runner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
          {filtered.map((ep) => {
            const isSelected = selected?.id === ep.id;
            const methodColor =
              ep.method === 'GET'
                ? 'text-emerald-700'
                : ep.method === 'POST'
                  ? 'text-blue-700'
                  : 'text-amber-700';
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => handleSelectEndpoint(ep)}
                className={`w-full text-left px-4 py-3 transition-colors ${
                  isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={`font-mono text-xs font-semibold w-12 shrink-0 ${methodColor}`}>
                      {ep.method}
                    </span>
                    <span className="font-mono text-xs text-slate-900 truncate">{ep.path}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {ep.runtime === 'Python FastAPI' ? 'FastAPI' : 'Node.js'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 pl-14 truncate">
                  {ep.summary} · min role: {ep.requiredRole}
                </p>
              </button>
            );
          })}
        </div>

        {/* Live HTTP Execution Console */}
        {selected && (
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {selected.runtime} · {selected.category}
                </span>
                <span className="text-xs font-mono text-slate-600">
                  Requires: {selected.requiredRole}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-blue-700">
                  {selected.method}
                </span>
                <h3 className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {selected.path}
                </h3>
              </div>
              <p className="text-xs text-slate-600 mt-1.5">{selected.summary}</p>
            </div>

            {selected.method !== 'GET' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Request JSON Body
                </label>
                <textarea
                  rows={5}
                  value={bodyDraft}
                  onChange={(e) => setBodyDraft(e.target.value)}
                  className="w-full p-3 font-mono text-xs bg-slate-900 text-slate-100 rounded-md border border-slate-800"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-slate-500">
                Header: Authorization: Bearer &lt;JWT&gt;
              </span>
              <button
                type="button"
                disabled={running}
                onClick={handleExecute}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                {running ? 'Executing...' : 'Send Request'}
              </button>
            </div>

            {responseState && (
              <div className="border-t border-slate-200 pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span
                    className={`font-semibold ${
                      responseState.ok ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    HTTP {responseState.status} {responseState.ok ? 'OK' : 'REJECTED'}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    {responseState.latencyMs} ms
                  </span>
                </div>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
                  {JSON.stringify(responseState.body, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
