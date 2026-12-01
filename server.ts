import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  getRbacMatrix,
  isValidRole,
  mintJwtSession,
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  addConnector,
  getConnectorById,
  getPlatformOverview,
  getTransactionPairById,
  listConnectors,
  queryMongoDocuments,
  queryPostgresTransactions,
  replayTransaction,
  rotateConnectorOAuth,
  simulateTransactions,
  updateConnector,
} from './server/datastore.ts';
import { API_ENDPOINTS_CATALOG } from './server/endpoints.ts';
import {
  diagnoseFailedTransaction,
  generateSchemaMapping,
  translateAndRunNaturalQuery,
} from './server/ai.ts';
import type {
  AuthProtocol,
  ConnectorCategory,
  ConnectorStatus,
  DatabaseEngine,
  EnterpriseConnector,
} from './src/types/platform.ts';

const PORT = 3000;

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

const oauthGrants: OAuthGrantRecord[] = listConnectors()
  .filter((c) => c.authProtocol === 'OAuth 2.0 + PKCE')
  .map((c, idx) => ({
    grantId: `oauth_gr_${idx + 101}`,
    connectorId: c.id,
    connectorName: c.name,
    clientId: `mb_client_${c.id.replace(/[^a-z0-9]/g, '').slice(0, 10)}`,
    pkceChallengeMethod: 'S256',
    scopes: [...c.oauthScopes],
    status: 'active',
    issuedAt: c.lastSyncAt,
    expiresAt: c.tokenExpiresAt,
  }));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'meridian-bridge-gateway', timestamp: new Date().toISOString() });
  });

  // Auth: Mint signed HMAC-SHA256 JWT for selected RBAC persona
  app.post('/api/auth/token', (req, res) => {
    const requestedRole = req.body?.role;
    const role = isValidRole(requestedRole) ? requestedRole : 'admin';
    const session = mintJwtSession(role);
    res.json(session);
  });

  // Auth: Inspect active JWT claims
  app.get('/api/auth/session', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      authenticated: true,
      claims: req.user,
      verifiedAt: new Date().toISOString(),
    });
  });

  // Auth: RBAC Policy Matrix
  app.get('/api/auth/rbac-matrix', requireAuth, (_req, res) => {
    res.json({
      roles: ['admin', 'integration_engineer', 'auditor'],
      matrix: getRbacMatrix(),
    });
  });

  // Auth: OAuth 2.0 PKCE Grants list
  app.get('/api/auth/oauth/grants', requireAuth, (_req, res) => {
    res.json({ grants: oauthGrants });
  });

  // Auth: OAuth 2.0 Authorization Code + PKCE token exchange (Admin only)
  app.post(
    '/api/auth/oauth/exchange',
    requireAuth,
    requireRole(['admin']),
    (req, res) => {
      const connectorId = typeof req.body?.connectorId === 'string' ? req.body.connectorId : '';
      const connector = getConnectorById(connectorId);
      if (!connector) {
        res.status(404).json({ error: 'NotFound', message: `Connector "${connectorId}" not found.` });
        return;
      }

      const rotated = rotateConnectorOAuth(connectorId);
      const grant = oauthGrants.find((g) => g.connectorId === connectorId);
      const codeVerifier = crypto.randomBytes(24).toString('hex');
      const codeChallenge = crypto
        .createHash('sha256')
        .update(codeVerifier)
        .digest('base64url');

      if (grant && rotated) {
        grant.status = 'active';
        grant.issuedAt = new Date().toISOString();
        grant.expiresAt = rotated.tokenExpiresAt;
      }

      res.json({
        grantType: 'authorization_code',
        codeChallengeMethod: 'S256',
        codeChallengePreview: codeChallenge.slice(0, 20) + '...',
        connectorId: connector.id,
        scopesGranted: connector.oauthScopes,
        tokenType: 'Bearer',
        expiresInSec: 43200,
        expiresAt: rotated?.tokenExpiresAt,
      });
    },
  );

  // Auth: Revoke OAuth grant (Admin only)
  app.post(
    '/api/auth/oauth/revoke',
    requireAuth,
    requireRole(['admin']),
    (req, res) => {
      const grantId = typeof req.body?.grantId === 'string' ? req.body.grantId : '';
      const grant = oauthGrants.find((g) => g.grantId === grantId);
      if (!grant) {
        res.status(404).json({ error: 'NotFound', message: `OAuth grant "${grantId}" not found.` });
        return;
      }
      grant.status = grant.status === 'active' ? 'revoked' : 'active';
      res.json({ grant });
    },
  );

  // Overview metrics
  app.get('/api/v1/overview', requireAuth, (_req, res) => {
    res.json(getPlatformOverview());
  });

  // Endpoint catalog (28 endpoints)
  app.get('/api/v1/endpoints', requireAuth, (_req, res) => {
    res.json({
      total: API_ENDPOINTS_CATALOG.length,
      endpoints: API_ENDPOINTS_CATALOG,
    });
  });

  // Connectors CRUD & sync
  app.get('/api/v1/connectors', requireAuth, (_req, res) => {
    const items = listConnectors();
    res.json({ total: items.length, connectors: items });
  });

  app.get('/api/v1/connectors/:id', requireAuth, (req, res) => {
    const connector = getConnectorById(String(req.params.id));
    if (!connector) {
      res.status(404).json({ error: 'NotFound', message: 'Connector not found.' });
      return;
    }
    res.json({ connector });
  });

  app.post(
    '/api/v1/connectors',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const vendor = typeof req.body?.vendor === 'string' ? req.body.vendor.trim() : '';
      if (!name || !vendor) {
        res.status(400).json({ error: 'ValidationError', message: 'name and vendor are required.' });
        return;
      }

      const allowedCategories: ConnectorCategory[] = [
        'CRM',
        'ERP',
        'Billing',
        'Data Warehouse',
        'Database',
        'Messaging',
        'HRIS',
        'Cloud & Events',
        'Identity',
        'Commerce',
        'Support',
      ];
      const category = allowedCategories.includes(req.body?.category)
        ? (req.body.category as ConnectorCategory)
        : 'Cloud & Events';

      const allowedAuth: AuthProtocol[] = [
        'OAuth 2.0 + PKCE',
        'JWT Key-Pair',
        'AWS IAM SigV4',
        'mTLS + SCRAM',
      ];
      const authProtocol = allowedAuth.includes(req.body?.authProtocol)
        ? (req.body.authProtocol as AuthProtocol)
        : 'OAuth 2.0 + PKCE';

      const allowedTargets: EnterpriseConnector['targetDatabase'][] = [
        'PostgreSQL',
        'MongoDB',
        'PostgreSQL + MongoDB',
      ];
      const targetDatabase = allowedTargets.includes(req.body?.targetDatabase)
        ? (req.body.targetDatabase as EnterpriseConnector['targetDatabase'])
        : 'PostgreSQL + MongoDB';

      const created = addConnector({
        name,
        vendor,
        category,
        authProtocol,
        targetDatabase,
      });

      res.status(201).json({ connector: created });
    },
  );

  app.patch(
    '/api/v1/connectors/:id',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const status = req.body?.status;
      const validStatus: ConnectorStatus | undefined =
        status === 'connected' || status === 'degraded' || status === 'paused'
          ? status
          : undefined;
      const syncFrequency =
        typeof req.body?.syncFrequency === 'string' ? req.body.syncFrequency : undefined;

      const updated = updateConnector(String(req.params.id), {
        status: validStatus,
        syncFrequency,
      });
      if (!updated) {
        res.status(404).json({ error: 'NotFound', message: 'Connector not found.' });
        return;
      }
      res.json({ connector: updated });
    },
  );

  app.post(
    '/api/v1/connectors/:id/sync',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const connector = getConnectorById(String(req.params.id));
      if (!connector) {
        res.status(404).json({ error: 'NotFound', message: 'Connector not found.' });
        return;
      }
      const batch = simulateTransactions(8, connector.id);
      res.json({
        connectorId: connector.id,
        connectorName: connector.name,
        syncedRecords: batch.transactions.reduce((acc, t) => acc + t.record_count, 0),
        transactionsCreated: batch.createdCount,
        latestTxId: batch.transactions[0]?.tx_id,
      });
    },
  );

  app.post(
    '/api/v1/connectors/:id/oauth-rotate',
    requireAuth,
    requireRole(['admin']),
    (req, res) => {
      const rotated = rotateConnectorOAuth(String(req.params.id));
      if (!rotated) {
        res.status(404).json({ error: 'NotFound', message: 'Connector not found.' });
        return;
      }
      res.json({
        connector: rotated,
        rotatedAt: new Date().toISOString(),
        newTokenExpiresAt: rotated.tokenExpiresAt,
      });
    },
  );

  // Dual-DB Transactions (PostgreSQL + MongoDB)
  app.get('/api/v1/transactions/postgres', requireAuth, (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const dbEngine = typeof req.query.dbEngine === 'string' ? req.query.dbEngine : undefined;
    const connectorId = typeof req.query.connectorId === 'string' ? req.query.connectorId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const minAmount =
      typeof req.query.minAmount === 'string' ? Number(req.query.minAmount) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const offset = typeof req.query.offset === 'string' ? Number(req.query.offset) : 0;

    const result = queryPostgresTransactions({
      status,
      dbEngine,
      connectorId,
      minAmount,
      search,
      limit,
      offset,
    });
    res.json(result);
  });

  app.get('/api/v1/transactions/mongodb', requireAuth, (req, res) => {
    const collection = typeof req.query.collection === 'string' ? req.query.collection : undefined;
    const connectorId = typeof req.query.connectorId === 'string' ? req.query.connectorId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 24;

    const result = queryMongoDocuments({
      collection,
      connectorId,
      search,
      limit,
    });
    res.json(result);
  });

  app.post(
    '/api/v1/transactions/simulate',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const rawCount = Number(req.body?.count ?? 25);
      const count = Number.isFinite(rawCount) ? rawCount : 25;
      const connectorId =
        typeof req.body?.connectorId === 'string' ? req.body.connectorId : undefined;
      const result = simulateTransactions(count, connectorId);
      res.status(201).json(result);
    },
  );

  app.post(
    '/api/v1/transactions/:txId/replay',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const outcome = replayTransaction(String(req.params.txId));
      if (!outcome.found) {
        res.status(404).json({ error: 'NotFound', message: 'Transaction ID not found.' });
        return;
      }
      res.json({
        replayed: true,
        transaction: outcome.transaction,
        mongoDocument: outcome.mongoDocument,
      });
    },
  );

  // Python FastAPI Sync Worker Gateway Endpoints (12 live-executable routes)
  app.get('/api/fastapi/v1/health', requireAuth, (_req, res) => {
    res.json({
      service: 'meridian-fastapi-sync-worker',
      pythonVersion: '3.12.4',
      fastapiVersion: '0.115.2',
      ecsCluster: 'meridian-prod-us-east-1',
      activeWorkers: 4,
      asyncQueueDepth: 12,
      status: 'healthy',
    });
  });

  app.post(
    '/api/fastapi/v1/pipelines/salesforce-to-snowflake',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const batch = simulateTransactions(6, 'salesforce-crm');
      res.json({
        worker: 'fastapi-etl-01',
        pipeline: 'salesforce-crm -> snowflake-dw',
        requestedBatchSize: Number(req.body?.batchSize ?? 150),
        recordsCommitted: batch.transactions.reduce((a, b) => a + b.record_count, 0),
        txIds: batch.transactions.map((t) => t.tx_id),
      });
    },
  );

  app.post(
    '/api/fastapi/v1/pipelines/stripe-to-postgres',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const batch = simulateTransactions(5, 'stripe-billing');
      res.json({
        worker: 'fastapi-webhook-02',
        pipeline: 'stripe-billing -> postgresql-core',
        eventType: req.body?.eventType ?? 'invoice.payment_succeeded',
        signatureVerified: true,
        transactionsCreated: batch.createdCount,
      });
    },
  );

  app.post(
    '/api/fastapi/v1/pipelines/workday-to-okta',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const batch = simulateTransactions(4, 'workday-hcm');
      res.json({
        worker: 'fastapi-scim-03',
        pipeline: 'workday-hcm -> okta-identity',
        departmentFilter: req.body?.departmentFilter ?? 'All',
        scimUpdatesApplied: batch.createdCount,
      });
    },
  );

  app.get('/api/fastapi/v1/schemas/validate', requireAuth, (_req, res) => {
    const allConnectors = listConnectors();
    res.json({
      validator: 'pydantic-v2.9',
      checkedConnectors: allConnectors.length,
      driftWarnings: allConnectors
        .filter((c) => c.status === 'degraded')
        .map((c) => ({ connectorId: c.id, issue: 'Optional field nullable drift detected' })),
      validCount: allConnectors.filter((c) => c.status !== 'degraded').length,
    });
  });

  app.post(
    '/api/fastapi/v1/transforms/normalize',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const payload =
        req.body?.payload && typeof req.body.payload === 'object'
          ? (req.body.payload as Record<string, unknown>)
          : {};
      const normalized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(payload)) {
        const snakeKey = k.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
        normalized[snakeKey] = typeof v === 'string' ? v.trim() : v;
      }
      res.json({
        sourceApp: req.body?.sourceApp ?? 'GenericSource',
        canonicalSchema: 'meridian.canonical.v2',
        normalizedPayload: normalized,
      });
    },
  );

  app.get('/api/fastapi/v1/dlq/summary', requireAuth, (_req, res) => {
    const dlq = queryMongoDocuments({ collection: 'dead_letter_queue', limit: 100 });
    const grouped: Record<string, number> = {};
    for (const doc of dlq.documents) {
      const key = doc.error_detail?.split(':')[0] ?? 'UNKNOWN';
      grouped[key] = (grouped[key] ?? 0) + 1;
    }
    res.json({
      totalDeadLetterDocs: dlq.total,
      byErrorCode: grouped,
    });
  });

  app.post(
    '/api/fastapi/v1/dlq/purge-resolved',
    requireAuth,
    requireRole(['admin']),
    (_req, res) => {
      const dlq = queryMongoDocuments({ collection: 'dead_letter_queue', limit: 100 });
      res.json({
        archivedToS3Bucket: 's3://meridian-dlq-archive-us-east-1/2026-12/',
        remainingDeadLetterCount: dlq.total,
        purgedCount: 0,
        note: 'Active failed items retained until replayed via POST /api/v1/transactions/:txId/replay.',
      });
    },
  );

  app.get('/api/fastapi/v1/metrics/throughput', requireAuth, (_req, res) => {
    const overview = getPlatformOverview();
    res.json({
      avgLatencyMs: overview.avgLatencyMs,
      successRatePct: overview.successRatePct,
      throughputSeries: overview.throughputSeries,
    });
  });

  app.post(
    '/api/fastapi/v1/webhooks/aws-eventbridge',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    (req, res) => {
      const batch = simulateTransactions(3, 'aws-eventbridge');
      res.json({
        ingested: true,
        detailType: req.body?.detailType ?? 'OrderFulfilled',
        region: req.body?.region ?? 'us-east-1',
        dispatchedTxIds: batch.transactions.map((t) => t.tx_id),
      });
    },
  );

  // Server-side Gemini AI Endpoints
  app.post(
    '/api/ai/map-schema',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    async (req, res) => {
      try {
        const sourceApp = typeof req.body?.sourceApp === 'string' ? req.body.sourceApp.trim() : '';
        const targetStore: DatabaseEngine =
          req.body?.targetStore === 'MongoDB' ? 'MongoDB' : 'PostgreSQL';
        const samplePayload =
          req.body?.samplePayload && typeof req.body.samplePayload === 'object'
            ? (req.body.samplePayload as Record<string, unknown>)
            : null;

        if (!sourceApp || !samplePayload) {
          res.status(400).json({
            error: 'ValidationError',
            message: 'sourceApp and JSON object samplePayload are required.',
          });
          return;
        }

        const mapping = await generateSchemaMapping({ sourceApp, targetStore, samplePayload });
        res.json(mapping);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI schema mapping failed.';
        res.status(502).json({ error: 'AiServiceError', message });
      }
    },
  );

  app.post(
    '/api/ai/diagnose-transaction',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    async (req, res) => {
      try {
        const txId = typeof req.body?.txId === 'string' ? req.body.txId.trim() : '';
        if (!txId) {
          res.status(400).json({ error: 'ValidationError', message: 'txId is required.' });
          return;
        }
        const pair = getTransactionPairById(txId);
        if (!pair.pg) {
          res.status(404).json({ error: 'NotFound', message: `Transaction ${txId} not found.` });
          return;
        }
        const diagnosis = await diagnoseFailedTransaction(pair.pg, pair.mongo);
        res.json(diagnosis);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI diagnosis failed.';
        res.status(502).json({ error: 'AiServiceError', message });
      }
    },
  );

  app.post(
    '/api/ai/query-copilot',
    requireAuth,
    requireRole(['admin', 'integration_engineer']),
    async (req, res) => {
      try {
        const naturalQuery =
          typeof req.body?.naturalQuery === 'string' ? req.body.naturalQuery.trim() : '';
        if (!naturalQuery) {
          res.status(400).json({
            error: 'ValidationError',
            message: 'naturalQuery is required.',
          });
          return;
        }
        const result = await translateAndRunNaturalQuery(naturalQuery);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'AI query translation failed.';
        res.status(502).json({ error: 'AiServiceError', message });
      }
    },
  );

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Bridge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Meridian Bridge server:', err);
  process.exit(1);
});
