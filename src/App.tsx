import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Blocks,
  Database,
  Lock,
  Menu,
  RefreshCw,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest } from './lib/api';
import { OverviewView } from './components/OverviewView';
import { ConnectorsView } from './components/ConnectorsView';
import { AiWorkbenchView } from './components/AiWorkbenchView';
import { EndpointsGatewayView } from './components/EndpointsGatewayView';
import { TransactionsView } from './components/TransactionsView';
import { SecurityView } from './components/SecurityView';
import type {
  ApiEndpointSpec,
  AuthProtocol,
  ConnectorCategory,
  ConnectorStatus,
  EnterpriseConnector,
  JwtSessionInfo,
  PlatformOverview,
  PostgresTransactionRow,
  RbacRole,
} from './types/platform';

type WorkspaceTab =
  | 'overview'
  | 'connectors'
  | 'ai'
  | 'endpoints'
  | 'transactions'
  | 'security';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  breadcrumb: string;
  icon: typeof Activity;
}> = [
  { id: 'overview', label: 'Overview', breadcrumb: 'Platform Overview', icon: Activity },
  { id: 'connectors', label: 'Connectors', breadcrumb: 'Connected Applications', icon: Blocks },
  { id: 'ai', label: 'AI Workbench', breadcrumb: 'AI Schema & Diagnostics', icon: Sparkles },
  { id: 'endpoints', label: 'API Gateway', breadcrumb: 'Node.js & FastAPI Routes', icon: Server },
  { id: 'transactions', label: 'Dual-DB Ledger', breadcrumb: 'PostgreSQL & MongoDB', icon: Database },
  { id: 'security', label: 'Security & RBAC', breadcrumb: 'JWT, OAuth 2.0 & RBAC', icon: Lock },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const [session, setSession] = useState<JwtSessionInfo | null>(null);
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [connectors, setConnectors] = useState<EnterpriseConnector[]>([]);
  const [endpoints, setEndpoints] = useState<ApiEndpointSpec[]>([]);
  const [failedTransactions, setFailedTransactions] = useState<PostgresTransactionRow[]>([]);

  const [globalBanner, setGlobalBanner] = useState<{
    type: 'info' | 'error';
    text: string;
  } | null>(null);
  const [connectorMsg, setConnectorMsg] = useState<string | null>(null);
  const [busyGlobalSync, setBusyGlobalSync] = useState(false);
  const [busyTxId, setBusyTxId] = useState<string | null>(null);
  const [diagnoseTargetTxId, setDiagnoseTargetTxId] = useState<string | null>(null);

  const refreshAllData = useCallback(async (token: string) => {
    const [ovRes, connRes, epRes, failRes] = await Promise.all([
      apiRequest<PlatformOverview>('/api/v1/overview', { token }),
      apiRequest<{ connectors: EnterpriseConnector[] }>('/api/v1/connectors', { token }),
      apiRequest<{ endpoints: ApiEndpointSpec[] }>('/api/v1/endpoints', { token }),
      apiRequest<{ rows: PostgresTransactionRow[] }>(
        '/api/v1/transactions/postgres?status=failed&limit=25',
        { token },
      ),
    ]);

    if (ovRes.ok && ovRes.data) setOverview(ovRes.data);
    if (connRes.ok && connRes.data) setConnectors(connRes.data.connectors);
    if (epRes.ok && epRes.data) setEndpoints(epRes.data.endpoints);
    if (failRes.ok && failRes.data) setFailedTransactions(failRes.data.rows);
  }, []);

  const issueRoleSession = useCallback(
    async (role: RbacRole) => {
      const res = await apiRequest<JwtSessionInfo>('/api/auth/token', {
        method: 'POST',
        body: { role },
      });
      if (res.ok && res.data) {
        setSession(res.data);
        await refreshAllData(res.data.token);
      } else {
        setGlobalBanner({
          type: 'error',
          text: res.error || 'Failed to establish authenticated session.',
        });
      }
    },
    [refreshAllData],
  );

  useEffect(() => {
    void issueRoleSession('admin');
  }, [issueRoleSession]);

  async function handleRoleSwitch(role: RbacRole) {
    setGlobalBanner(null);
    await issueRoleSession(role);
    setGlobalBanner({
      type: 'info',
      text: `Signed new HS256 JWT in memory for role "${role}".`,
    });
  }

  async function handleSimulateBatch(count = 25) {
    if (!session?.token) return;
    setGlobalBanner(null);
    setBusyGlobalSync(true);
    const res = await apiRequest<{ createdCount: number }>('/api/v1/transactions/simulate', {
      method: 'POST',
      token: session.token,
      body: { count },
    });
    setBusyGlobalSync(false);

    if (!res.ok || !res.data) {
      setGlobalBanner({
        type: 'error',
        text: `HTTP ${res.status}: ${res.error || 'Simulation failed.'}`,
      });
      return;
    }

    await refreshAllData(session.token);
    setGlobalBanner({
      type: 'info',
      text: `Processed ${res.data.createdCount} simulated transactions into PostgreSQL and MongoDB.`,
    });
  }

  async function handleTriggerConnectorSync(connectorId: string) {
    if (!session?.token) return;
    setConnectorMsg(null);
    const res = await apiRequest<{
      connectorName: string;
      syncedRecords: number;
      transactionsCreated: number;
    }>(`/api/v1/connectors/${connectorId}/sync`, {
      method: 'POST',
      token: session.token,
    });
    if (!res.ok || !res.data) {
      setConnectorMsg(`HTTP ${res.status}: ${res.error}`);
      return;
    }
    await refreshAllData(session.token);
    setConnectorMsg(
      `Synced ${res.data.syncedRecords} records across ${res.data.transactionsCreated} dual-DB transactions for ${res.data.connectorName}.`,
    );
  }

  async function handleToggleConnectorStatus(connectorId: string, nextStatus: ConnectorStatus) {
    if (!session?.token) return;
    setConnectorMsg(null);
    const res = await apiRequest<{ connector: EnterpriseConnector }>(
      `/api/v1/connectors/${connectorId}`,
      {
        method: 'PATCH',
        token: session.token,
        body: { status: nextStatus },
      },
    );
    if (!res.ok || !res.data) {
      setConnectorMsg(`HTTP ${res.status}: ${res.error}`);
      return;
    }
    await refreshAllData(session.token);
    setConnectorMsg(
      `Updated ${res.data.connector.name} status to "${res.data.connector.status}".`,
    );
  }

  async function handleRotateConnectorOAuth(connectorId: string) {
    if (!session?.token) return;
    setConnectorMsg(null);
    const res = await apiRequest<{ connector: EnterpriseConnector; newTokenExpiresAt: string }>(
      `/api/v1/connectors/${connectorId}/oauth-rotate`,
      {
        method: 'POST',
        token: session.token,
      },
    );
    if (!res.ok || !res.data) {
      setConnectorMsg(`HTTP ${res.status}: ${res.error}`);
      return;
    }
    await refreshAllData(session.token);
    setConnectorMsg(
      `Rotated OAuth 2.0 credentials for ${res.data.connector.name}. Next expiry: ${new Date(res.data.newTokenExpiresAt).toLocaleString()}.`,
    );
  }

  async function handleAddConnector(payload: {
    name: string;
    vendor: string;
    category: ConnectorCategory;
    authProtocol: AuthProtocol;
    targetDatabase: EnterpriseConnector['targetDatabase'];
  }): Promise<boolean> {
    if (!session?.token) return false;
    setConnectorMsg(null);
    const res = await apiRequest<{ connector: EnterpriseConnector }>('/api/v1/connectors', {
      method: 'POST',
      token: session.token,
      body: payload,
    });
    if (!res.ok || !res.data) {
      setConnectorMsg(`HTTP ${res.status}: ${res.error}`);
      return false;
    }
    await refreshAllData(session.token);
    setConnectorMsg(`Registered new connector "${res.data.connector.name}".`);
    return true;
  }

  async function handleReplayTx(txId: string) {
    if (!session?.token) return;
    setBusyTxId(txId);
    setGlobalBanner(null);
    const res = await apiRequest(`/api/v1/transactions/${txId}/replay`, {
      method: 'POST',
      token: session.token,
    });
    setBusyTxId(null);

    if (!res.ok) {
      setGlobalBanner({
        type: 'error',
        text: `HTTP ${res.status}: ${res.error || 'Transaction replay failed.'}`,
      });
      return;
    }

    await refreshAllData(session.token);
    setGlobalBanner({
      type: 'info',
      text: `Replayed ${txId} cleanly into PostgreSQL ledger and MongoDB transform_logs.`,
    });
  }

  function handleJumpToDiagnose(txId: string) {
    setDiagnoseTargetTxId(txId);
    setActiveTab('ai');
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const SidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div>
        <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Meridian Bridge
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const countBadge =
              item.id === 'connectors'
                ? connectors.length
                : item.id === 'endpoints'
                  ? endpoints.length
                  : item.id === 'transactions'
                    ? overview?.totalTransactions
                    : undefined;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-md text-sm font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {countBadge !== undefined && (
                  <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {countBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Operator Profile & Live RBAC Selector */}
      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="flex items-center gap-3">
          {!avatarError ? (
            <img
              src="/src/assets/images/avatar_platform_architect_1796125151646.jpg"
              alt="Platform architect profile"
              referrerPolicy="no-referrer"
              onError={() => setAvatarError(true)}
              className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-md bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              EV
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {session?.email ?? 'Authenticating...'}
            </p>
            <p className="text-[11px] font-mono text-slate-500 truncate">
              Role: {session?.role ?? 'loading'}
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="sidebar-role-select" className="block text-[11px] text-slate-500 mb-1">
            Switch RBAC Session
          </label>
          <select
            id="sidebar-role-select"
            value={session?.role ?? 'admin'}
            onChange={(e) => void handleRoleSwitch(e.target.value as RbacRole)}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800"
          >
            <option value="admin">Admin (Full Access)</option>
            <option value="integration_engineer">Integration Engineer</option>
            <option value="auditor">Auditor (Read-Only)</option>
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb trail left, 1-2 primary actions right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md border border-slate-200"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="text-sm truncate">
              <span className="text-slate-500">Meridian Bridge</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-semibold text-slate-900">{currentNav.breadcrumb}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              AI Schema Mapper
            </button>
            <button
              type="button"
              disabled={busyGlobalSync || !session}
              onClick={() => void handleSimulateBatch(25)}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyGlobalSync ? 'animate-spin' : ''}`} />
              {busyGlobalSync ? 'Syncing...' : 'Simulate +25 Txns'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto space-y-5">
          {globalBanner && (
            <div
              className={`px-4 py-2.5 rounded-md border text-xs font-medium flex items-center justify-between gap-3 ${
                globalBanner.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-blue-50 border-blue-200 text-slate-800'
              }`}
            >
              <span>{globalBanner.text}</span>
              <button
                type="button"
                onClick={() => setGlobalBanner(null)}
                className="text-slate-500 hover:text-slate-800"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewView
              overview={overview}
              connectors={connectors}
              recentFailed={failedTransactions}
              onNavigate={(tab) => setActiveTab(tab)}
              onDiagnoseTx={handleJumpToDiagnose}
              onReplayTx={(txId) => void handleReplayTx(txId)}
              busyTxId={busyTxId}
            />
          )}

          {activeTab === 'connectors' && (
            <ConnectorsView
              connectors={connectors}
              onTriggerSync={handleTriggerConnectorSync}
              onToggleStatus={handleToggleConnectorStatus}
              onRotateOAuth={handleRotateConnectorOAuth}
              onAddConnector={handleAddConnector}
              actionMessage={connectorMsg}
            />
          )}

          {activeTab === 'ai' && (
            <AiWorkbenchView
              token={session?.token ?? null}
              connectors={connectors}
              failedTransactions={failedTransactions}
              initialTxId={diagnoseTargetTxId}
              onReplayTx={handleReplayTx}
            />
          )}

          {activeTab === 'endpoints' && (
            <EndpointsGatewayView
              endpoints={endpoints}
              token={session?.token ?? null}
              activeRole={session?.role ?? 'admin'}
              onAfterMutation={() => {
                if (session?.token) void refreshAllData(session.token);
              }}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              token={session?.token ?? null}
              totalCount={overview?.totalTransactions ?? 0}
              onSimulateBatch={handleSimulateBatch}
              onDiagnoseTx={handleJumpToDiagnose}
              onReplayTx={handleReplayTx}
            />
          )}

          {activeTab === 'security' && (
            <SecurityView session={session} onSwitchRole={handleRoleSwitch} />
          )}
        </main>
      </div>
    </div>
  );
}
