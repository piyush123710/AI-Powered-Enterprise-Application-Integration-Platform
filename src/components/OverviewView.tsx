import { ArrowUpRight, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { EnterpriseConnector, PlatformOverview, PostgresTransactionRow } from '../types/platform';

interface OverviewViewProps {
  overview: PlatformOverview | null;
  connectors: EnterpriseConnector[];
  recentFailed: PostgresTransactionRow[];
  onNavigate: (tab: 'connectors' | 'ai' | 'endpoints' | 'transactions' | 'security') => void;
  onDiagnoseTx: (txId: string) => void;
  onReplayTx: (txId: string) => void;
  busyTxId: string | null;
}

export function OverviewView({
  overview,
  connectors,
  recentFailed,
  onNavigate,
  onDiagnoseTx,
  onReplayTx,
  busyTxId,
}: OverviewViewProps) {
  if (!overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-lg border border-slate-200 bg-white animate-pulse p-5" />
          ))}
        </div>
        <div className="h-72 rounded-lg border border-slate-200 bg-white animate-pulse" />
      </div>
    );
  }

  const maxThroughput = Math.max(
    1,
    ...overview.throughputSeries.map((s) => s.postgres + s.mongodb + s.failed),
  );

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Summary Strip */}
      <section aria-label="Platform key metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Connected Applications</span>
            <button
              type="button"
              onClick={() => onNavigate('connectors')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Inspect <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overview.totalConnectors}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {overview.connectedCount} healthy · {overview.degradedCount} degraded · {overview.pausedCount} paused
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Synchronized API Routes</span>
            <button
              type="button"
              onClick={() => onNavigate('endpoints')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Test routes <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overview.totalEndpoints}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {overview.nodeEndpoints} Node.js Express · {overview.fastApiEndpoints} Python FastAPI
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Dual-DB Transactions</span>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              Open ledger <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overview.totalTransactions.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {overview.postgresTransactions} PostgreSQL · {overview.mongoDocuments} MongoDB docs
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Commit Reliability</span>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              RBAC & JWT <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overview.successRatePct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Avg {overview.avgLatencyMs} ms latency · ${(overview.totalVolumeUsd / 1_000_000).toFixed(2)}M routed
          </p>
        </div>
      </section>

      {/* Main Split: Throughput Chart + AWS/Docker Runtime Topology */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Cross-Platform Transaction Throughput
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Synchronized batch commits across PostgreSQL relational ledger and MongoDB event store
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
                  PostgreSQL
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  MongoDB
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                  Failed
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-6 gap-4 items-end h-52 pt-4 border-b border-slate-200">
              {overview.throughputSeries.map((bucket) => {
                const total = bucket.postgres + bucket.mongodb + bucket.failed;
                const pgPct = Math.round((bucket.postgres / maxThroughput) * 100);
                const mongoPct = Math.round((bucket.mongodb / maxThroughput) * 100);
                const failPct = Math.max(bucket.failed > 0 ? 4 : 0, Math.round((bucket.failed / maxThroughput) * 100));
                return (
                  <div key={bucket.window} className="flex flex-col items-center h-full justify-end gap-2">
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">{total}</span>
                    <div className="w-full max-w-12 flex flex-col-reverse gap-0.5 h-36 justify-start">
                      <div
                        style={{ height: `${pgPct}%` }}
                        className="w-full bg-blue-600 rounded-b-xs transition-all"
                        title={`PostgreSQL: ${bucket.postgres}`}
                      />
                      <div
                        style={{ height: `${mongoPct}%` }}
                        className="w-full bg-emerald-600 transition-all"
                        title={`MongoDB: ${bucket.mongodb}`}
                      />
                      {bucket.failed > 0 && (
                        <div
                          style={{ height: `${failPct}%` }}
                          className="w-full bg-red-600 rounded-t-xs transition-all"
                          title={`Failed: ${bucket.failed}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-6 gap-4 mt-2">
              {overview.throughputSeries.map((bucket) => (
                <div key={bucket.window} className="text-center text-xs font-mono tabular-nums text-slate-500">
                  {bucket.window}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Containerized Runtime Mesh
              </h2>
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {overview.infrastructure.orchestration}
            </p>

            <div className="mt-5 divide-y divide-slate-200 border-t border-b border-slate-200">
              {overview.infrastructure.containers.map((container) => (
                <div key={container.service} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 font-mono truncate">
                      {container.service}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{container.runtime}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums text-slate-800">
                      {container.replicas} replicas
                    </p>
                    <p className="text-xs font-mono text-slate-500">{container.region}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Auth enforced: JWT HS256 + OAuth 2.0 PKCE</span>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Inspect claims
            </button>
          </div>
        </section>
      </div>

      {/* Connector Health Strip & Dead-Letter Remediation Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Application Directory</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {connectors.length} active enterprise integrations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('connectors')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Manage all
            </button>
          </div>
          <div className="divide-y divide-slate-200 border-t border-slate-200 max-h-72 overflow-y-auto">
            {connectors.slice(0, 7).map((conn) => (
              <div key={conn.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{conn.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {conn.category} · {conn.authProtocol}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-xs font-medium ${
                      conn.status === 'connected'
                        ? 'text-emerald-700'
                        : conn.status === 'degraded'
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {conn.status === 'connected'
                      ? 'Connected'
                      : conn.status === 'degraded'
                        ? 'Degraded'
                        : 'Paused'}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-500">
                    {conn.avgLatencyMs} ms
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Dead-Letter & Retry Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect schema drift or expired OAuth events with Gemini AI and replay to ledger
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
            >
              Open AI Workbench
            </button>
          </div>

          {recentFailed.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-200 rounded-md">
              <p className="text-sm font-medium text-slate-800">All transactions committed</p>
              <p className="text-xs text-slate-500 mt-1">
                No dead-lettered transactions currently require remediation.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3">Tx ID</th>
                    <th className="py-2.5 pr-3">Connector</th>
                    <th className="py-2.5 pr-3">Error Code</th>
                    <th className="py-2.5 pr-3 text-right">Amount</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {recentFailed.slice(0, 5).map((row) => (
                    <tr key={row.tx_id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-xs text-slate-900 whitespace-nowrap">
                        {row.tx_id}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 truncate max-w-40">
                        {row.source_app}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-red-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {row.error_code}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        ${row.amount_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDiagnoseTx(row.tx_id)}
                            className="px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded border border-blue-200 transition-colors"
                          >
                            AI Diagnose
                          </button>
                          <button
                            type="button"
                            disabled={busyTxId === row.tx_id}
                            onClick={() => onReplayTx(row.tx_id)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded border border-slate-200 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${busyTxId === row.tx_id ? 'animate-spin' : ''}`} />
                            Replay
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
