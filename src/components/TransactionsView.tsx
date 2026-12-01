import { useEffect, useState } from 'react';
import { Database, Plus, RefreshCw, Search, Sparkles } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AiQueryResult,
  MongoDocumentRecord,
  PostgresTransactionRow,
  TransactionStatus,
} from '../types/platform';

interface TransactionsViewProps {
  token: string | null;
  totalCount: number;
  onSimulateBatch: (count: number) => Promise<void>;
  onDiagnoseTx: (txId: string) => void;
  onReplayTx: (txId: string) => Promise<void>;
}

export function TransactionsView({
  token,
  totalCount,
  onSimulateBatch,
  onDiagnoseTx,
  onReplayTx,
}: TransactionsViewProps) {
  const [engineTab, setEngineTab] = useState<'postgres' | 'mongodb'>('postgres');
  const [statusFilter, setStatusFilter] = useState<'all' | TransactionStatus>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [pgTotal, setPgTotal] = useState(0);
  const [pgRows, setPgRows] = useState<PostgresTransactionRow[]>([]);
  const [mongoTotal, setMongoTotal] = useState(0);
  const [mongoDocs, setMongoDocs] = useState<MongoDocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);

  // AI Natural-Language Query Copilot
  const [nlQuery, setNlQuery] = useState('');
  const [aiQueryLoading, setAiQueryLoading] = useState(false);
  const [aiQueryError, setAiQueryError] = useState<string | null>(null);
  const [aiQueryResult, setAiQueryResult] = useState<AiQueryResult | null>(null);

  async function fetchLedger() {
    if (!token) return;
    setLoading(true);
    if (engineTab === 'postgres') {
      const params = new URLSearchParams({ limit: '60' });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ total: number; rows: PostgresTransactionRow[] }>(
        `/api/v1/transactions/postgres?${params.toString()}`,
        { token },
      );
      if (res.ok && res.data) {
        setPgTotal(res.data.total);
        setPgRows(res.data.rows);
      }
    } else {
      const params = new URLSearchParams({ limit: '24' });
      if (collectionFilter !== 'all') params.set('collection', collectionFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiRequest<{ total: number; documents: MongoDocumentRecord[] }>(
        `/api/v1/transactions/mongodb?${params.toString()}`,
        { token },
      );
      if (res.ok && res.data) {
        setMongoTotal(res.data.total);
        setMongoDocs(res.data.documents);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    void fetchLedger();
  }, [token, engineTab, statusFilter, collectionFilter, totalCount]);

  async function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetchLedger();
  }

  async function handleSimulate() {
    setSimulating(true);
    await onSimulateBatch(25);
    setSimulating(false);
  }

  async function handleRunAiQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!nlQuery.trim() || !token) return;
    setAiQueryError(null);
    setAiQueryLoading(true);
    const res = await apiRequest<AiQueryResult>('/api/ai/query-copilot', {
      method: 'POST',
      token,
      body: { naturalQuery: nlQuery.trim() },
    });
    setAiQueryLoading(false);
    if (!res.ok || !res.data) {
      setAiQueryError(res.error || 'AI query translation failed.');
      return;
    }
    setAiQueryResult(res.data);
  }

  return (
    <div className="space-y-5">
      {/* AI Natural-Language Dual-DB Query Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              AI Dual-Database Query Copilot
            </h2>
            <p className="text-xs text-slate-500">
              Translate plain English into parameterized PostgreSQL SQL &amp; MongoDB find() filters
            </p>
          </div>
          {aiQueryResult && (
            <button
              type="button"
              onClick={() => setAiQueryResult(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Clear AI Filter
            </button>
          )}
        </div>

        <form onSubmit={handleRunAiQuery} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={nlQuery}
            onChange={(e) => setNlQuery(e.target.value)}
            placeholder="e.g. Show failed Stripe or NetSuite transactions above 5000 USD"
            className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
          <button
            type="submit"
            disabled={aiQueryLoading || !nlQuery.trim()}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {aiQueryLoading ? 'Translating...' : 'Run AI Query'}
          </button>
        </form>

        {aiQueryError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {aiQueryError}
          </p>
        )}

        {aiQueryResult && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
            <div>
              <p className="text-[11px] font-medium text-slate-500 mb-1">
                Generated PostgreSQL Query ({aiQueryResult.matchingCount} matches)
              </p>
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                {aiQueryResult.postgresSqlPreview}
              </pre>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 mb-1">
                Equivalent MongoDB Filter · {aiQueryResult.explanation}
              </p>
              <pre className="p-2.5 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                {JSON.stringify(aiQueryResult.mongoFilterPreview, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </section>

      {/* Engine Switcher & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setEngineTab('postgres')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                engineTab === 'postgres'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              PostgreSQL Ledger
            </button>
            <button
              type="button"
              onClick={() => setEngineTab('mongodb')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                engineTab === 'mongodb'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              MongoDB Documents
            </button>
          </div>

          {engineTab === 'postgres' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | TransactionStatus)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="committed">Committed</option>
              <option value="retrying">Retrying</option>
              <option value="failed">Failed</option>
            </select>
          ) : (
            <select
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="all">All Collections</option>
              <option value="webhook_payloads">webhook_payloads</option>
              <option value="transform_logs">transform_logs</option>
              <option value="dead_letter_queue">dead_letter_queue</option>
            </select>
          )}

          <form onSubmit={handleSearchSubmit} className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter Tx ID or app..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none"
            />
          </form>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-500">
            <Database className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
            {engineTab === 'postgres'
              ? `${(aiQueryResult ? aiQueryResult.matchingCount : pgTotal).toLocaleString()} PostgreSQL rows`
              : `${mongoTotal.toLocaleString()} MongoDB docs`}
          </span>

          <button
            type="button"
            disabled={simulating}
            onClick={handleSimulate}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {simulating ? 'Processing...' : 'Simulate +25 Txns'}
          </button>
        </div>
      </div>

      {/* Results View */}
      {engineTab === 'postgres' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Tx ID</th>
                  <th className="py-2.5 px-3">Source → Target</th>
                  <th className="py-2.5 px-3">Operation</th>
                  <th className="py-2.5 px-3">Runtime</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right">Latency</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {loading && pgRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      Loading PostgreSQL transaction ledger...
                    </td>
                  </tr>
                ) : (aiQueryResult ? aiQueryResult.rows : pgRows).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No transactions match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  (aiQueryResult ? aiQueryResult.rows : pgRows).map((row) => (
                    <tr key={row.tx_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">
                        {row.tx_id}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-medium text-slate-800">{row.source_app}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {row.entity_type} · {row.db_engine}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {row.operation}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {row.runtime}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        ${row.amount_usd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.latency_ms} ms
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {row.status === 'failed' ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-medium text-red-700">Failed</span>
                            <button
                              type="button"
                              onClick={() => onDiagnoseTx(row.tx_id)}
                              className="px-2 py-0.5 text-[11px] font-medium text-blue-700 border border-blue-200 rounded hover:bg-blue-50"
                            >
                              Diagnose
                            </button>
                            <button
                              type="button"
                              onClick={() => void onReplayTx(row.tx_id)}
                              className="px-2 py-0.5 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 inline-flex items-center gap-1"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Replay
                            </button>
                          </div>
                        ) : row.status === 'retrying' ? (
                          <span className="font-medium text-amber-700">Retrying</span>
                        ) : (
                          <span className="font-medium text-emerald-700">Committed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {mongoDocs.map((doc) => (
            <article
              key={doc._id}
              className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-slate-900">
                  {doc.collection} · {doc.tx_id}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  v{doc.schema_version}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-mono">
                _id: {doc._id} · corr: {doc.correlation_id}
              </p>
              {doc.error_detail && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                  {doc.error_detail}
                </p>
              )}
              <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto max-h-44">
                {JSON.stringify(
                  {
                    auth_context: doc.auth_context,
                    transform_diff: doc.transform_diff,
                    payload: doc.payload,
                  },
                  null,
                  2,
                )}
              </pre>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
