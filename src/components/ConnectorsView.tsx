import { useState } from 'react';
import { KeyRound, Pause, Play, Plus, RefreshCw, Search, X } from 'lucide-react';
import type {
  AuthProtocol,
  ConnectorCategory,
  ConnectorStatus,
  EnterpriseConnector,
} from '../types/platform';

interface ConnectorsViewProps {
  connectors: EnterpriseConnector[];
  onTriggerSync: (connectorId: string) => Promise<void>;
  onToggleStatus: (connectorId: string, nextStatus: ConnectorStatus) => Promise<void>;
  onRotateOAuth: (connectorId: string) => Promise<void>;
  onAddConnector: (payload: {
    name: string;
    vendor: string;
    category: ConnectorCategory;
    authProtocol: AuthProtocol;
    targetDatabase: EnterpriseConnector['targetDatabase'];
  }) => Promise<boolean>;
  actionMessage: string | null;
}

export function ConnectorsView({
  connectors,
  onTriggerSync,
  onToggleStatus,
  onRotateOAuth,
  onAddConnector,
  actionMessage,
}: ConnectorsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ConnectorStatus>('all');
  const [selectedId, setSelectedId] = useState<string>(connectors[0]?.id ?? '');
  const [showAddModal, setShowAddModal] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newVendor, setNewVendor] = useState('');
  const [newCategory, setNewCategory] = useState<ConnectorCategory>('Cloud & Events');
  const [newAuth, setNewAuth] = useState<AuthProtocol>('OAuth 2.0 + PKCE');
  const [newTargetDb, setNewTargetDb] =
    useState<EnterpriseConnector['targetDatabase']>('PostgreSQL + MongoDB');

  const filtered = connectors.filter((c) => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.vendor.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selected =
    connectors.find((c) => c.id === selectedId) ?? filtered[0] ?? connectors[0] ?? null;

  async function handleAction(key: string, fn: () => Promise<void>) {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newVendor.trim()) return;
    setBusyAction('create');
    const created = await onAddConnector({
      name: newName.trim(),
      vendor: newVendor.trim(),
      category: newCategory,
      authProtocol: newAuth,
      targetDatabase: newTargetDb,
    });
    setBusyAction(null);
    if (created) {
      setNewName('');
      setNewVendor('');
      setShowAddModal(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter 14+ connected apps..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-md bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['all', 'connected', 'degraded', 'paused'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'all'
                  ? `All (${connectors.length})`
                  : status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Connect Application
        </button>
      </div>

      {actionMessage && (
        <div className="px-4 py-2.5 text-xs font-medium text-slate-800 bg-blue-50 border border-blue-200 rounded-md">
          {actionMessage}
        </div>
      )}

      {/* Split Directory & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">Application</th>
                  <th className="py-2.5 px-3">Auth Protocol</th>
                  <th className="py-2.5 px-3">Target DB</th>
                  <th className="py-2.5 px-3 text-right">24h Records</th>
                  <th className="py-2.5 px-4 text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                      No enterprise connectors match the current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((conn) => {
                    const isSelected = selected?.id === conn.id;
                    return (
                      <tr
                        key={conn.id}
                        onClick={() => setSelectedId(conn.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{conn.name}</p>
                          <p className="text-xs text-slate-500">
                            {conn.vendor} · {conn.category}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {conn.authProtocol}
                        </td>
                        <td className="py-3 px-3 text-xs font-mono text-slate-600 whitespace-nowrap">
                          {conn.targetDatabase}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                          {conn.recordsSynced24h.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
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
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Detail Panel */}
        {selected && (
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  {selected.vendor} · {selected.category}
                </p>
                <h2 className="text-lg font-semibold text-slate-900 mt-0.5">{selected.name}</h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  selected.status === 'connected'
                    ? 'text-emerald-700'
                    : selected.status === 'degraded'
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                {selected.status.toUpperCase()}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleAction('sync', () => onTriggerSync(selected.id))}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`} />
                Trigger Sync
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  handleAction('toggle', () =>
                    onToggleStatus(
                      selected.id,
                      selected.status === 'paused' ? 'connected' : 'paused',
                    ),
                  )
                }
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {selected.status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleAction('rotate', () => onRotateOAuth(selected.id))}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Rotate OAuth
              </button>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Sync Cadence</span>
                <span className="font-medium text-slate-800">{selected.syncFrequency}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Avg Latency / Error Rate</span>
                <span className="font-mono tabular-nums text-slate-800">
                  {selected.avgLatencyMs} ms · {selected.errorRatePct}%
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">OAuth Scopes</span>
                <span className="font-mono text-slate-700 text-right">
                  {selected.oauthScopes.join(', ')}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Token Expires</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {new Date(selected.tokenExpiresAt).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Active Schema Mappings */}
            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-xs font-semibold text-slate-900 mb-2">
                Active Schema Mappings ({selected.targetDatabase})
              </h3>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {selected.activeMappings.map((m) => (
                  <div key={m.sourceField} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-700 truncate">{m.sourceField}</span>
                    <span className="font-mono text-slate-500 shrink-0">→</span>
                    <span className="font-mono text-blue-700 truncate">
                      {m.targetField} ({m.targetType})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Sample Payload */}
            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-xs font-semibold text-slate-900 mb-2">Inbound Payload Preview</h3>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto leading-relaxed">
                {JSON.stringify(selected.samplePayload, null, 2)}
              </pre>
            </div>
          </aside>
        )}
      </div>

      {/* Add Connector Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">Connect External Application</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Application Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. ServiceNow ITSM"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendor</label>
                <input
                  type="text"
                  required
                  value={newVendor}
                  onChange={(e) => setNewVendor(e.target.value)}
                  placeholder="e.g. ServiceNow Inc."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as ConnectorCategory)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="CRM">CRM</option>
                    <option value="ERP">ERP</option>
                    <option value="Billing">Billing</option>
                    <option value="Data Warehouse">Data Warehouse</option>
                    <option value="Database">Database</option>
                    <option value="Cloud & Events">Cloud & Events</option>
                    <option value="Identity">Identity</option>
                    <option value="Support">Support</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Auth Protocol
                  </label>
                  <select
                    value={newAuth}
                    onChange={(e) => setNewAuth(e.target.value as AuthProtocol)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="OAuth 2.0 + PKCE">OAuth 2.0 + PKCE</option>
                    <option value="JWT Key-Pair">JWT Key-Pair</option>
                    <option value="AWS IAM SigV4">AWS IAM SigV4</option>
                    <option value="mTLS + SCRAM">mTLS + SCRAM</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Target Persistence Store
                </label>
                <select
                  value={newTargetDb}
                  onChange={(e) =>
                    setNewTargetDb(e.target.value as EnterpriseConnector['targetDatabase'])
                  }
                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="PostgreSQL + MongoDB">PostgreSQL + MongoDB</option>
                  <option value="PostgreSQL">PostgreSQL</option>
                  <option value="MongoDB">MongoDB</option>
                </select>
              </div>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'create'}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-50"
                >
                  {busyAction === 'create' ? 'Connecting...' : 'Register Connector'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
