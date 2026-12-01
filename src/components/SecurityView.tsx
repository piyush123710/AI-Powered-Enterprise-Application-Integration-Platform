import { useEffect, useState } from 'react';
import { Check, KeyRound, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { JwtSessionInfo, RbacRole } from '../types/platform';

interface OAuthGrantRecord {
  grantId: string;
  connectorId: string;
  connectorName: string;
  clientId: string;
  pkceChallengeMethod: 'S256';
  scopes: string[];
  status: 'active' | 'revoked';
  issuedAt: string;
  expiresAt: string;
}

interface RbacMatrixRow {
  permission: string;
  admin: boolean;
  integration_engineer: boolean;
  auditor: boolean;
}

interface SecurityViewProps {
  session: JwtSessionInfo | null;
  onSwitchRole: (role: RbacRole) => Promise<void>;
}

export function SecurityView({ session, onSwitchRole }: SecurityViewProps) {
  const [grants, setGrants] = useState<OAuthGrantRecord[]>([]);
  const [matrix, setMatrix] = useState<RbacMatrixRow[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadSecurityState() {
    if (!session?.token) return;
    const [grantsRes, matrixRes] = await Promise.all([
      apiRequest<{ grants: OAuthGrantRecord[] }>('/api/auth/oauth/grants', {
        token: session.token,
      }),
      apiRequest<{ matrix: RbacMatrixRow[] }>('/api/auth/rbac-matrix', {
        token: session.token,
      }),
    ]);

    if (grantsRes.ok && grantsRes.data) {
      setGrants(grantsRes.data.grants);
    }
    if (matrixRes.ok && matrixRes.data) {
      setMatrix(matrixRes.data.matrix);
    }
  }

  useEffect(() => {
    void loadSecurityState();
  }, [session?.token]);

  async function handleExchange(connectorId: string) {
    if (!session?.token) return;
    setBusyId(connectorId);
    setStatusMessage(null);
    const res = await apiRequest<{
      codeChallengePreview: string;
      connectorId: string;
      expiresAt: string;
    }>('/api/auth/oauth/exchange', {
      method: 'POST',
      token: session.token,
      body: { connectorId, codeChallengeMethod: 'S256' },
    });
    setBusyId(null);

    if (!res.ok || !res.data) {
      setStatusMessage(`HTTP ${res.status}: ${res.error}`);
      return;
    }
    setStatusMessage(
      `OAuth 2.0 PKCE code exchanged for ${res.data.connectorId} (S256 challenge ${res.data.codeChallengePreview}).`,
    );
    await loadSecurityState();
  }

  async function handleToggleRevoke(grantId: string) {
    if (!session?.token) return;
    setBusyId(grantId);
    setStatusMessage(null);
    const res = await apiRequest<{ grant: OAuthGrantRecord }>('/api/auth/oauth/revoke', {
      method: 'POST',
      token: session.token,
      body: { grantId },
    });
    setBusyId(null);

    if (!res.ok || !res.data) {
      setStatusMessage(`HTTP ${res.status}: ${res.error}`);
      return;
    }
    setStatusMessage(
      `Grant ${res.data.grant.grantId} updated to status "${res.data.grant.status}".`,
    );
    await loadSecurityState();
  }

  const roles: Array<{ id: RbacRole; label: string; desc: string }> = [
    {
      id: 'admin',
      label: 'Platform Admin',
      desc: 'Full access: OAuth key rotation, grant revocation, schema & sync mutations.',
    },
    {
      id: 'integration_engineer',
      label: 'Integration Engineer',
      desc: 'Build connectors, run AI mapping/replay, trigger syncs. Blocked from secret rotation.',
    },
    {
      id: 'auditor',
      label: 'Compliance Auditor',
      desc: 'Read-only access to connectors, ledger, and RBAC audit trails. Blocked from mutations.',
    },
  ];

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          className={`px-4 py-2.5 text-xs font-medium rounded-md border ${
            statusMessage.startsWith('HTTP 403')
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-blue-50 border-blue-200 text-slate-800'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {/* Role Switcher + JWT Token Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Active RBAC Role &amp; JWT</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mint a live HMAC-SHA256 signed JWT in memory to verify server-side authorization
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          </div>

          <div className="space-y-2.5">
            {roles.map((r) => {
              const active = session?.role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void onSwitchRole(r.id)}
                  className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">{r.label}</span>
                    <span className="text-xs font-mono text-blue-700">
                      {active ? 'Active Session' : 'Switch Role'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{r.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Signed JWT Claims Inspector
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Held strictly in React memory · Verified on every Express &amp; FastAPI route
              </p>
            </div>
            <span className="text-xs font-mono text-emerald-700">HS256 Verified</span>
          </div>

          {session && (
            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500 mb-1">
                  Bearer Token (Compact JWS)
                </p>
                <div className="p-2.5 bg-slate-100 border border-slate-200 rounded font-mono text-[11px] text-slate-700 break-all">
                  {session.token}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 mb-1">Header</p>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(session.header, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500 mb-1">Verified Claims</p>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded text-[11px] font-mono overflow-x-auto max-h-56">
                    {JSON.stringify(session.claims, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* RBAC Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Role-Based Access Control (RBAC) Policy Matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforced server-side via Express RBAC middleware across all 28 endpoints
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Capability / Route Scope</th>
                <th className="py-2.5 px-4 text-center">Admin</th>
                <th className="py-2.5 px-4 text-center">Integration Engineer</th>
                <th className="py-2.5 px-4 text-center">Auditor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {matrix.map((row) => (
                <tr key={row.permission} className="hover:bg-slate-50">
                  <td className="py-2.5 px-6 font-medium text-slate-800">{row.permission}</td>
                  <td className="py-2.5 px-4 text-center">
                    {row.admin ? (
                      <Check className="w-4 h-4 text-emerald-600 inline" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 inline" />
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    {row.integration_engineer ? (
                      <Check className="w-4 h-4 text-emerald-600 inline" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 inline" />
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    {row.auditor ? (
                      <Check className="w-4 h-4 text-emerald-600 inline" />
                    ) : (
                      <X className="w-4 h-4 text-slate-300 inline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* OAuth 2.0 PKCE Grants */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              OAuth 2.0 + PKCE Client Grants
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Admin-only PKCE token rotation and grant revocation controls
            </p>
          </div>
          {session?.role !== 'admin' && (
            <span className="inline-flex items-center gap-1.5 text-xs text-amber-700 font-medium">
              <ShieldAlert className="w-3.5 h-3.5" />
              Switch to Admin to rotate or revoke grants
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Application</th>
                <th className="py-2.5 px-3">Client ID</th>
                <th className="py-2.5 px-3">Scopes</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {grants.map((grant) => (
                <tr key={grant.grantId} className="hover:bg-slate-50">
                  <td className="py-3 px-6 font-medium text-slate-900">
                    {grant.connectorName}
                    <span className="block text-[11px] font-mono text-slate-500">
                      PKCE {grant.pkceChallengeMethod}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-600 whitespace-nowrap">
                    {grant.clientId}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-600 max-w-xs truncate">
                    {grant.scopes.join(', ')}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        grant.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {grant.status === 'active' ? 'Active' : 'Revoked'}
                    </span>
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === grant.connectorId}
                        onClick={() => void handleExchange(grant.connectorId)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <KeyRound className="w-3 h-3" />
                        Exchange PKCE
                      </button>
                      <button
                        type="button"
                        disabled={busyId === grant.grantId}
                        onClick={() => void handleToggleRevoke(grant.grantId)}
                        className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                      >
                        {grant.status === 'active' ? 'Revoke' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
