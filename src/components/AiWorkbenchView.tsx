import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Wand2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AiDiagnosticResult,
  AiSchemaMappingResult,
  DatabaseEngine,
  EnterpriseConnector,
  PostgresTransactionRow,
} from '../types/platform';

interface AiWorkbenchViewProps {
  token: string | null;
  connectors: EnterpriseConnector[];
  failedTransactions: PostgresTransactionRow[];
  initialTxId?: string | null;
  onReplayTx: (txId: string) => Promise<void>;
}

export function AiWorkbenchView({
  token,
  connectors,
  failedTransactions,
  initialTxId,
  onReplayTx,
}: AiWorkbenchViewProps) {
  const [mode, setMode] = useState<'mapper' | 'diagnostics'>(
    initialTxId ? 'diagnostics' : 'mapper',
  );

  // Schema Mapper state
  const [sourceId, setSourceId] = useState<string>(connectors[0]?.id ?? 'salesforce-crm');
  const [targetStore, setTargetStore] = useState<DatabaseEngine>('PostgreSQL');
  const [payloadText, setPayloadText] = useState<string>(
    JSON.stringify(connectors[0]?.samplePayload ?? {}, null, 2),
  );
  const [mappingLoading, setMappingLoading] = useState(false);
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [mappingResult, setMappingResult] = useState<AiSchemaMappingResult | null>(null);

  // Diagnostics state
  const [selectedTxId, setSelectedTxId] = useState<string>(
    initialTxId || failedTransactions[0]?.tx_id || '',
  );
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [diagResult, setDiagResult] = useState<AiDiagnosticResult | null>(null);
  const [replaying, setReplaying] = useState(false);

  useEffect(() => {
    if (initialTxId) {
      setMode('diagnostics');
      setSelectedTxId(initialTxId);
      setDiagResult(null);
    }
  }, [initialTxId]);

  function handleSelectConnector(id: string) {
    setSourceId(id);
    const found = connectors.find((c) => c.id === id);
    if (found) {
      setPayloadText(JSON.stringify(found.samplePayload, null, 2));
      setTargetStore(found.targetDatabase === 'MongoDB' ? 'MongoDB' : 'PostgreSQL');
    }
  }

  async function handleRunMapping() {
    setMappingError(null);
    let parsedPayload: Record<string, unknown>;
    try {
      parsedPayload = JSON.parse(payloadText) as Record<string, unknown>;
    } catch {
      setMappingError('Source payload must be valid JSON.');
      return;
    }

    const connector = connectors.find((c) => c.id === sourceId);
    setMappingLoading(true);
    const res = await apiRequest<AiSchemaMappingResult>('/api/ai/map-schema', {
      method: 'POST',
      token,
      body: {
        sourceApp: connector?.name ?? sourceId,
        targetStore,
        samplePayload: parsedPayload,
      },
    });
    setMappingLoading(false);

    if (!res.ok || !res.data) {
      setMappingError(res.error || 'AI schema mapping request failed.');
      return;
    }
    setMappingResult(res.data);
  }

  async function handleDiagnose(txIdToRun?: string) {
    const id = txIdToRun || selectedTxId;
    if (!id) return;
    setSelectedTxId(id);
    setDiagError(null);
    setDiagLoading(true);

    const res = await apiRequest<AiDiagnosticResult>('/api/ai/diagnose-transaction', {
      method: 'POST',
      token,
      body: { txId: id },
    });
    setDiagLoading(false);

    if (!res.ok || !res.data) {
      setDiagError(res.error || 'AI transaction diagnosis failed.');
      return;
    }
    setDiagResult(res.data);
  }

  async function handleReplay() {
    if (!selectedTxId) return;
    setReplaying(true);
    await onReplayTx(selectedTxId);
    setReplaying(false);
    setDiagResult(null);
  }

  return (
    <div className="space-y-5">
      {/* Segmented Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setMode('mapper')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'mapper'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Schema Mapper
          </button>
          <button
            type="button"
            onClick={() => setMode('diagnostics')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'diagnostics'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            AI Dead-Letter Diagnostics ({failedTransactions.length})
          </button>
        </div>

        <p className="text-xs text-slate-500">
          Server-side Gemini inference · Structured JSON schema output
        </p>
      </div>

      {mode === 'mapper' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Input Pane */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Source Payload & Target</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any connected app or customize the inbound JSON structure
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source Application
                </label>
                <select
                  value={sourceId}
                  onChange={(e) => handleSelectConnector(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                >
                  {connectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Store
                </label>
                <select
                  value={targetStore}
                  onChange={(e) => setTargetStore(e.target.value as DatabaseEngine)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-md bg-white"
                >
                  <option value="PostgreSQL">PostgreSQL (Relational)</option>
                  <option value="MongoDB">MongoDB (Document)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Inbound JSON Payload
              </label>
              <textarea
                rows={10}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                className="w-full p-3 font-mono text-xs bg-slate-900 text-slate-100 rounded-md border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {mappingError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {mappingError}
              </div>
            )}

            <button
              type="button"
              disabled={mappingLoading}
              onClick={handleRunMapping}
              className="w-full px-4 py-2.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {mappingLoading ? 'Generating Canonical Mapping...' : 'Generate AI Schema Mapping'}
            </button>
          </div>

          {/* Output Pane */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            {!mappingResult ? (
              <div className="py-16 text-center">
                <p className="text-sm font-medium text-slate-900">No mapping generated yet</p>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Click &ldquo;Generate AI Schema Mapping&rdquo; to inspect inferred SQL/BSON column
                  types, transformation functions, and validation rules.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {mappingResult.sourceApp} → {mappingResult.targetStore}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 font-mono mt-0.5">
                      {mappingResult.targetTableOrCollection}
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {mappingResult.mappings.length} fields mapped
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                        <th className="py-2 px-3">Source Field</th>
                        <th className="py-2 px-3">Target Field</th>
                        <th className="py-2 px-3">Type</th>
                        <th className="py-2 px-3">Transform</th>
                        <th className="py-2 px-3 text-right">Conf.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs font-mono">
                      {mappingResult.mappings.map((m) => (
                        <tr key={`${m.sourceField}-${m.targetField}`} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-700">{m.sourceField}</td>
                          <td className="py-2 px-3 text-blue-700">{m.targetField}</td>
                          <td className="py-2 px-3 text-slate-600">{m.targetType}</td>
                          <td className="py-2 px-3 text-slate-800">{m.transform}</td>
                          <td className="py-2 px-3 text-right tabular-nums text-emerald-700">
                            {Math.round((m.confidence ?? 0.95) * 100)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2">Validation Notes</h4>
                  <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                    {mappingResult.validationNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Failed Transactions Queue */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Failed & Retrying Queue
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select a dead-lettered transaction to diagnose with Gemini AI
              </p>
            </div>
            <div className="divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
              {failedTransactions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No failed transactions in the dead-letter queue.
                </div>
              ) : (
                failedTransactions.map((tx) => (
                  <button
                    key={tx.tx_id}
                    type="button"
                    onClick={() => handleDiagnose(tx.tx_id)}
                    className={`w-full text-left px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                      selectedTxId === tx.tx_id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-slate-900">{tx.tx_id}</p>
                      <p className="text-xs text-slate-600 truncate mt-0.5">{tx.source_app}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono text-red-700">{tx.error_code}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        HTTP {tx.http_status}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* AI Diagnosis Result */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6">
            {diagError && (
              <div className="mb-4 p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                {diagError}
              </div>
            )}

            {diagLoading ? (
              <div className="py-16 text-center space-y-2">
                <RefreshCw className="w-5 h-5 text-blue-600 animate-spin mx-auto" />
                <p className="text-xs text-slate-600">
                  Analyzing PostgreSQL ledger row and MongoDB dead-letter document for {selectedTxId}...
                </p>
              </div>
            ) : !diagResult ? (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm font-medium text-slate-900">
                  Select a transaction to inspect root cause
                </p>
                {selectedTxId && (
                  <button
                    type="button"
                    onClick={() => handleDiagnose(selectedTxId)}
                    className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Diagnose {selectedTxId}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <p className="text-xs text-slate-500 font-mono">{diagResult.txId}</p>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      AI Root-Cause Diagnosis
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${
                      diagResult.severity === 'high'
                        ? 'text-red-700'
                        : diagResult.severity === 'medium'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {diagResult.severity.toUpperCase()} SEVERITY
                  </span>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-1">Root Cause</h4>
                  <p className="text-sm text-slate-700 leading-relaxed">{diagResult.rootCause}</p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-1.5">
                    Recommended Remediation
                  </h4>
                  <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600">
                    {diagResult.recommendedSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-1.5">
                    Repaired Canonical Payload
                  </h4>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(diagResult.repairedPayload, null, 2)}
                  </pre>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={replaying}
                    onClick={handleReplay}
                    className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {replaying ? 'Replaying to Dual-DB...' : 'Replay Remediated Transaction'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
