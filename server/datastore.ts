import crypto from 'node:crypto';
import type {
  ConnectorCategory,
  ConnectorStatus,
  DatabaseEngine,
  EnterpriseConnector,
  MongoDocumentRecord,
  PipelineRuntime,
  PlatformOverview,
  PostgresTransactionRow,
  RbacRole,
  TransactionStatus,
} from '../src/types/platform.ts';
import { API_ENDPOINTS_CATALOG } from './endpoints.ts';

const INITIAL_CONNECTORS: EnterpriseConnector[] = [
  {
    id: 'salesforce-crm',
    name: 'Salesforce CRM',
    vendor: 'Salesforce Inc.',
    category: 'CRM',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['api', 'refresh_token', 'chatter_api'],
    tokenExpiresAt: '2026-12-01T17:45:00Z',
    syncFrequency: 'Every 5 min',
    lastSyncAt: '2026-12-01T11:34:00Z',
    avgLatencyMs: 118,
    recordsSynced24h: 18420,
    errorRatePct: 0.4,
    targetDatabase: 'PostgreSQL + MongoDB',
    endpointBase: 'https://meridian.my.salesforce.com/services/data/v61.0',
    samplePayload: {
      Id: '0018x00002K9mLp',
      AccountName: 'Northstar Logistics Group',
      Industry: 'Supply Chain',
      AnnualRevenue: 14200000,
      BillingCountry: 'US',
      OwnerEmail: 's.patel@northstar.io',
      UpdatedAt: '2026-12-01T11:32:10Z',
    },
    activeMappings: [
      { sourceField: 'Id', targetField: 'crm_account_id', targetType: 'VARCHAR(32)', transform: 'trim()' },
      { sourceField: 'AccountName', targetField: 'legal_name', targetType: 'TEXT', transform: 'normalizeWhitespace()' },
      { sourceField: 'AnnualRevenue', targetField: 'arr_usd', targetType: 'NUMERIC(14,2)', transform: 'toDecimal(2)' },
      { sourceField: 'BillingCountry', targetField: 'iso_country', targetType: 'CHAR(2)', transform: 'toUpperCase()' },
    ],
  },
  {
    id: 'netsuite-erp',
    name: 'NetSuite ERP',
    vendor: 'Oracle NetSuite',
    category: 'ERP',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['restlets', 'rest_webservices'],
    tokenExpiresAt: '2026-12-01T15:20:00Z',
    syncFrequency: 'Every 15 min',
    lastSyncAt: '2026-12-01T11:25:00Z',
    avgLatencyMs: 242,
    recordsSynced24h: 9310,
    errorRatePct: 1.2,
    targetDatabase: 'PostgreSQL',
    endpointBase: 'https://7421901.suitetalk.api.netsuite.com/services/rest/record/v1',
    samplePayload: {
      internalId: 'NS-88412',
      subsidiary: 'EMEA Holdings Ltd',
      journalAmount: 48750.0,
      currency: 'EUR',
      postingPeriod: 'FY2026-P12',
      approved: true,
    },
    activeMappings: [
      { sourceField: 'internalId', targetField: 'erp_journal_id', targetType: 'VARCHAR(32)', transform: 'direct()' },
      { sourceField: 'journalAmount', targetField: 'amount_usd', targetType: 'NUMERIC(12,2)', transform: 'fxConvert("EUR", "USD")' },
      { sourceField: 'postingPeriod', targetField: 'fiscal_period', targetType: 'VARCHAR(16)', transform: 'direct()' },
    ],
  },
  {
    id: 'stripe-billing',
    name: 'Stripe Billing',
    vendor: 'Stripe Inc.',
    category: 'Billing',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['read_write', 'invoices:read', 'webhooks:manage'],
    tokenExpiresAt: '2026-12-01T19:10:00Z',
    syncFrequency: 'Real-time Webhook',
    lastSyncAt: '2026-12-01T11:37:00Z',
    avgLatencyMs: 84,
    recordsSynced24h: 31290,
    errorRatePct: 0.2,
    targetDatabase: 'PostgreSQL + MongoDB',
    endpointBase: 'https://api.stripe.com/v1',
    samplePayload: {
      id: 'in_1Q9xK2LkdIwHu7ix',
      customer: 'cus_R92mLp88',
      amount_paid: 129000,
      currency: 'usd',
      subscription_tier: 'enterprise_annual',
      paid_at: 1796124800,
    },
    activeMappings: [
      { sourceField: 'id', targetField: 'external_invoice_id', targetType: 'VARCHAR(64)', transform: 'direct()' },
      { sourceField: 'amount_paid', targetField: 'amount_usd', targetType: 'NUMERIC(12,2)', transform: 'divideBy(100)' },
      { sourceField: 'currency', targetField: 'currency_code', targetType: 'CHAR(3)', transform: 'toUpperCase()' },
    ],
  },
  {
    id: 'snowflake-dw',
    name: 'Snowflake Data Cloud',
    vendor: 'Snowflake Inc.',
    category: 'Data Warehouse',
    status: 'connected',
    authProtocol: 'JWT Key-Pair',
    oauthScopes: ['ROLE:INTEGRATION_SVC', 'WAREHOUSE:COMPUTE_WH'],
    tokenExpiresAt: '2026-12-01T12:30:00Z',
    syncFrequency: 'Every 10 min',
    lastSyncAt: '2026-12-01T11:30:00Z',
    avgLatencyMs: 196,
    recordsSynced24h: 42800,
    errorRatePct: 0.3,
    targetDatabase: 'PostgreSQL',
    endpointBase: 'https://xy49102.us-east-1.snowflakecomputing.com/api/v2/statements',
    samplePayload: {
      batch_uuid: 'sf-b9921-44a',
      table: 'ANALYTICS.MART_REVENUE_DAILY',
      rows_loaded: 1420,
      warehouse: 'COMPUTE_WH',
      execution_ms: 189,
    },
    activeMappings: [
      { sourceField: 'batch_uuid', targetField: 'warehouse_batch_id', targetType: 'UUID', transform: 'toUuid()' },
      { sourceField: 'rows_loaded', targetField: 'record_count', targetType: 'INTEGER', transform: 'toInt()' },
    ],
  },
  {
    id: 'postgresql-core',
    name: 'PostgreSQL Core Ledger',
    vendor: 'AWS RDS Aurora',
    category: 'Database',
    status: 'connected',
    authProtocol: 'mTLS + SCRAM',
    oauthScopes: ['role:ledger_rw', 'schema:public'],
    tokenExpiresAt: '2026-12-15T00:00:00Z',
    syncFrequency: 'Continuous CDC',
    lastSyncAt: '2026-12-01T11:38:00Z',
    avgLatencyMs: 28,
    recordsSynced24h: 58900,
    errorRatePct: 0.1,
    targetDatabase: 'PostgreSQL',
    endpointBase: 'postgres://aurora-prod-01.us-east-1.rds.amazonaws.com:5432/meridian',
    samplePayload: {
      tx_id: 'TX-1540',
      ledger_account: 'AR-4010',
      debit_usd: 8450.0,
      reconciled: true,
    },
    activeMappings: [
      { sourceField: 'tx_id', targetField: 'tx_id', targetType: 'VARCHAR(24)', transform: 'direct()' },
      { sourceField: 'debit_usd', targetField: 'amount_usd', targetType: 'NUMERIC(12,2)', transform: 'direct()' },
    ],
  },
  {
    id: 'mongodb-atlas',
    name: 'MongoDB Atlas Cluster',
    vendor: 'MongoDB Inc.',
    category: 'Database',
    status: 'connected',
    authProtocol: 'mTLS + SCRAM',
    oauthScopes: ['readWrite@integration_events', 'changeStream:watch'],
    tokenExpiresAt: '2026-12-20T00:00:00Z',
    syncFrequency: 'Change Stream',
    lastSyncAt: '2026-12-01T11:38:00Z',
    avgLatencyMs: 34,
    recordsSynced24h: 64210,
    errorRatePct: 0.2,
    targetDatabase: 'MongoDB',
    endpointBase: 'mongodb+srv://cluster0.meridian.mongodb.net/integration_events',
    samplePayload: {
      _id: '674c5b10e9a1f20012ab8812',
      collection: 'webhook_payloads',
      schema_version: '2.4',
      correlation_id: 'corr_99184a',
    },
    activeMappings: [
      { sourceField: 'correlation_id', targetField: 'correlation_id', targetType: 'String', transform: 'direct()' },
      { sourceField: 'schema_version', targetField: 'schema_version', targetType: 'String', transform: 'semverNormalize()' },
    ],
  },
  {
    id: 'slack-enterprise',
    name: 'Slack Enterprise Grid',
    vendor: 'Slack Technologies',
    category: 'Messaging',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['chat:write', 'channels:read', 'auditlogs:read'],
    tokenExpiresAt: '2026-12-02T08:00:00Z',
    syncFrequency: 'Event-Driven',
    lastSyncAt: '2026-12-01T11:35:00Z',
    avgLatencyMs: 92,
    recordsSynced24h: 6420,
    errorRatePct: 0.1,
    targetDatabase: 'MongoDB',
    endpointBase: 'https://slack.com/api',
    samplePayload: {
      channel: 'C04INTEGRATIONS',
      alert_type: 'dlq_threshold_notice',
      severity: 'medium',
      ts: '1796124902.004100',
    },
    activeMappings: [
      { sourceField: 'channel', targetField: 'destination_channel', targetType: 'String', transform: 'direct()' },
      { sourceField: 'severity', targetField: 'alert_level', targetType: 'String', transform: 'toLowerCase()' },
    ],
  },
  {
    id: 'workday-hcm',
    name: 'Workday HCM',
    vendor: 'Workday Inc.',
    category: 'HRIS',
    status: 'degraded',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['staffing:read', 'worker_data:read'],
    tokenExpiresAt: '2026-12-01T12:15:00Z',
    syncFrequency: 'Hourly',
    lastSyncAt: '2026-12-01T10:58:00Z',
    avgLatencyMs: 412,
    recordsSynced24h: 2140,
    errorRatePct: 3.8,
    targetDatabase: 'PostgreSQL',
    endpointBase: 'https://wd2-impl-services1.workday.com/ccx/api/v1/meridian',
    samplePayload: {
      workerId: 'WD-20491',
      department: 'Platform Engineering',
      costCenter: 'CC-410',
      employmentStatus: 'Active',
      effectiveDate: '2026-12-01',
    },
    activeMappings: [
      { sourceField: 'workerId', targetField: 'employee_ext_id', targetType: 'VARCHAR(32)', transform: 'direct()' },
      { sourceField: 'costCenter', targetField: 'cost_center_code', targetType: 'VARCHAR(16)', transform: 'direct()' },
    ],
  },
  {
    id: 'jira-cloud',
    name: 'Jira Cloud',
    vendor: 'Atlassian',
    category: 'Support',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['read:jira-work', 'write:jira-work', 'manage:jira-webhook'],
    tokenExpiresAt: '2026-12-01T21:00:00Z',
    syncFrequency: 'Every 5 min',
    lastSyncAt: '2026-12-01T11:36:00Z',
    avgLatencyMs: 134,
    recordsSynced24h: 4870,
    errorRatePct: 0.5,
    targetDatabase: 'MongoDB',
    endpointBase: 'https://api.atlassian.com/ex/jira/98a12bc/rest/api/3',
    samplePayload: {
      issueKey: 'PLAT-4821',
      priority: 'High',
      status: 'In Progress',
      assigneeAccountId: '5b10ac8d82e05b22cc7d4ef5',
    },
    activeMappings: [
      { sourceField: 'issueKey', targetField: 'ticket_key', targetType: 'String', transform: 'direct()' },
      { sourceField: 'priority', targetField: 'priority_tier', targetType: 'String', transform: 'mapPriority()' },
    ],
  },
  {
    id: 'aws-eventbridge',
    name: 'AWS EventBridge & S3',
    vendor: 'Amazon Web Services',
    category: 'Cloud & Events',
    status: 'connected',
    authProtocol: 'AWS IAM SigV4',
    oauthScopes: ['events:PutEvents', 's3:PutObject', 'sqs:SendMessage'],
    tokenExpiresAt: '2026-12-01T16:40:00Z',
    syncFrequency: 'Real-time Stream',
    lastSyncAt: '2026-12-01T11:38:00Z',
    avgLatencyMs: 56,
    recordsSynced24h: 51900,
    errorRatePct: 0.2,
    targetDatabase: 'PostgreSQL + MongoDB',
    endpointBase: 'https://events.us-east-1.amazonaws.com',
    samplePayload: {
      'detail-type': 'OrderFulfilled',
      source: 'meridian.warehouse.us-east-1',
      detail: { orderId: 'ORD-77412', warehouseId: 'WH-IAD-02', valueUsd: 3920.5 },
    },
    activeMappings: [
      { sourceField: 'detail.orderId', targetField: 'external_order_id', targetType: 'VARCHAR(32)', transform: 'direct()' },
      { sourceField: 'detail.valueUsd', targetField: 'amount_usd', targetType: 'NUMERIC(12,2)', transform: 'toDecimal(2)' },
    ],
  },
  {
    id: 'okta-identity',
    name: 'Okta Identity Cloud',
    vendor: 'Okta Inc.',
    category: 'Identity',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['okta.users.read', 'okta.groups.manage', 'okta.logs.read'],
    tokenExpiresAt: '2026-12-01T18:00:00Z',
    syncFrequency: 'Every 10 min',
    lastSyncAt: '2026-12-01T11:31:00Z',
    avgLatencyMs: 109,
    recordsSynced24h: 3910,
    errorRatePct: 0.1,
    targetDatabase: 'PostgreSQL',
    endpointBase: 'https://meridian-corp.okta.com/api/v1',
    samplePayload: {
      id: '00u8a19kLmP',
      profile: { email: 'm.chen@meridian-enterprise.io', roleGroup: 'Integration-Engineers' },
      status: 'ACTIVE',
    },
    activeMappings: [
      { sourceField: 'id', targetField: 'idp_subject_id', targetType: 'VARCHAR(48)', transform: 'direct()' },
      { sourceField: 'profile.roleGroup', targetField: 'rbac_role', targetType: 'VARCHAR(32)', transform: 'mapOktaRole()' },
    ],
  },
  {
    id: 'shopify-plus',
    name: 'Shopify Plus',
    vendor: 'Shopify Inc.',
    category: 'Commerce',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['read_orders', 'read_customers', 'write_inventory'],
    tokenExpiresAt: '2026-12-03T00:00:00Z',
    syncFrequency: 'Real-time Webhook',
    lastSyncAt: '2026-12-01T11:37:00Z',
    avgLatencyMs: 147,
    recordsSynced24h: 15840,
    errorRatePct: 0.7,
    targetDatabase: 'PostgreSQL + MongoDB',
    endpointBase: 'https://meridian-global.myshopify.com/admin/api/2026-01/graphql.json',
    samplePayload: {
      order_number: 88214,
      total_price: '2480.00',
      currency: 'USD',
      financial_status: 'paid',
      fulfillment_status: 'fulfilled',
    },
    activeMappings: [
      { sourceField: 'order_number', targetField: 'commerce_order_no', targetType: 'INTEGER', transform: 'toInt()' },
      { sourceField: 'total_price', targetField: 'amount_usd', targetType: 'NUMERIC(12,2)', transform: 'parseFloat()' },
    ],
  },
  {
    id: 'hubspot-crm',
    name: 'HubSpot Marketing Hub',
    vendor: 'HubSpot Inc.',
    category: 'CRM',
    status: 'paused',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['crm.objects.contacts.read', 'crm.objects.deals.write'],
    tokenExpiresAt: '2026-12-01T14:00:00Z',
    syncFrequency: 'Every 30 min',
    lastSyncAt: '2026-12-01T09:15:00Z',
    avgLatencyMs: 165,
    recordsSynced24h: 1890,
    errorRatePct: 0.6,
    targetDatabase: 'MongoDB',
    endpointBase: 'https://api.hubapi.com/crm/v3/objects',
    samplePayload: {
      hs_object_id: '9012481',
      dealname: 'Q4 Enterprise Expansion',
      amount: '64000',
      dealstage: 'contractsent',
    },
    activeMappings: [
      { sourceField: 'hs_object_id', targetField: 'hubspot_deal_id', targetType: 'String', transform: 'direct()' },
      { sourceField: 'amount', targetField: 'pipeline_value_usd', targetType: 'Number', transform: 'parseFloat()' },
    ],
  },
  {
    id: 'zendesk-support',
    name: 'Zendesk Support',
    vendor: 'Zendesk Inc.',
    category: 'Support',
    status: 'connected',
    authProtocol: 'OAuth 2.0 + PKCE',
    oauthScopes: ['tickets:read', 'users:read'],
    tokenExpiresAt: '2026-12-02T11:00:00Z',
    syncFrequency: 'Every 15 min',
    lastSyncAt: '2026-12-01T11:30:00Z',
    avgLatencyMs: 129,
    recordsSynced24h: 5120,
    errorRatePct: 0.3,
    targetDatabase: 'MongoDB',
    endpointBase: 'https://meridian.zendesk.com/api/v2',
    samplePayload: {
      ticket_id: 41092,
      requester_email: 'ops@acme-corp.com',
      priority: 'urgent',
      sla_breach_risk: false,
    },
    activeMappings: [
      { sourceField: 'ticket_id', targetField: 'zendesk_ticket_id', targetType: 'Number', transform: 'toInt()' },
      { sourceField: 'priority', targetField: 'severity', targetType: 'String', transform: 'direct()' },
    ],
  },
];

const connectors: EnterpriseConnector[] = INITIAL_CONNECTORS.map((c) => ({
  ...c,
  oauthScopes: [...c.oauthScopes],
  samplePayload: { ...c.samplePayload },
  activeMappings: c.activeMappings.map((m) => ({ ...m })),
}));

const ENTITY_BY_CATEGORY: Record<ConnectorCategory, string> = {
  CRM: 'AccountSync',
  ERP: 'LedgerJournal',
  Billing: 'InvoiceSettlement',
  'Data Warehouse': 'WarehouseBatch',
  Database: 'CdcReplication',
  Messaging: 'AuditAlert',
  HRIS: 'EmployeeLifecycle',
  'Cloud & Events': 'EventBusDispatch',
  Identity: 'ScimProvisioning',
  Commerce: 'OrderFulfillment',
  Support: 'IncidentEscalation',
};

const ERROR_CODES = [
  'ERR_422_SCHEMA_DRIFT',
  'ERR_401_OAUTH_EXPIRED',
  'ERR_409_PG_FK_CONFLICT',
  'ERR_429_UPSTREAM_RATE_LIMIT',
];

const ROLES_CYCLE: RbacRole[] = ['admin', 'integration_engineer', 'auditor'];

const postgresTransactions: PostgresTransactionRow[] = [];
const mongoDocuments: MongoDocumentRecord[] = [];

function createDeterministicHash(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
}

function buildTransactionPair(index: number, connector: EnterpriseConnector, forcedTimestamp?: string): {
  pg: PostgresTransactionRow;
  mongo: MongoDocumentRecord;
} {
  const txNumber = 1001 + index;
  const txId = `TX-${txNumber}`;
  const isFailureSeed = index % 37 === 6;
  const isRetrySeed = !isFailureSeed && index % 29 === 4;
  const status: TransactionStatus = isFailureSeed
    ? 'failed'
    : isRetrySeed
      ? 'retrying'
      : 'committed';

  const dbEngine: DatabaseEngine =
    connector.targetDatabase === 'MongoDB'
      ? 'MongoDB'
      : connector.targetDatabase === 'PostgreSQL'
        ? 'PostgreSQL'
        : index % 2 === 0
          ? 'PostgreSQL'
          : 'MongoDB';

  const runtime: PipelineRuntime = index % 5 < 3 ? 'Node.js Express' : 'Python FastAPI';
  const operations: PostgresTransactionRow['operation'][] = [
    'UPSERT',
    'INSERT',
    'SYNC_BATCH',
    'WEBHOOK_INGEST',
  ];
  const operation = operations[index % operations.length];
  const amountUsd = Number((((index * 173) % 18500) + 125.5).toFixed(2));
  const recordCount = ((index * 11) % 240) + 1;
  const latencyMs = Math.max(24, connector.avgLatencyMs + ((index * 19) % 85) - 25);
  const errorCode =
    status === 'failed'
      ? ERROR_CODES[index % ERROR_CODES.length]
      : status === 'retrying'
        ? 'WARN_503_BACKOFF_RETRY'
        : null;
  const httpStatus =
    status === 'committed'
      ? 200
      : status === 'retrying'
        ? 503
        : errorCode === 'ERR_401_OAUTH_EXPIRED'
          ? 401
          : errorCode === 'ERR_409_PG_FK_CONFLICT'
            ? 409
            : errorCode === 'ERR_429_UPSTREAM_RATE_LIMIT'
              ? 429
              : 422;

  const baseTime = new Date('2026-12-01T11:38:00Z').getTime();
  const createdAt = forcedTimestamp || new Date(baseTime - index * 95_000).toISOString();
  const targetSystem = dbEngine === 'PostgreSQL' ? 'AWS RDS PostgreSQL' : 'MongoDB Atlas';
  const role = ROLES_CYCLE[index % ROLES_CYCLE.length];

  const pg: PostgresTransactionRow = {
    tx_id: txId,
    idempotency_key: `idem_${createDeterministicHash(`${txId}-${connector.id}`)}`,
    connector_id: connector.id,
    source_app: connector.name,
    target_system: targetSystem,
    entity_type: ENTITY_BY_CATEGORY[connector.category],
    operation,
    status,
    http_status: httpStatus,
    amount_usd: amountUsd,
    record_count: recordCount,
    latency_ms: latencyMs,
    runtime,
    db_engine: dbEngine,
    created_at: createdAt,
    error_code: errorCode,
  };

  const collection: MongoDocumentRecord['collection'] =
    status === 'failed'
      ? 'dead_letter_queue'
      : operation === 'WEBHOOK_INGEST'
        ? 'webhook_payloads'
        : 'transform_logs';

  const mongo: MongoDocumentRecord = {
    _id: createDeterministicHash(`mongo-${txId}`).padEnd(24, 'a'),
    tx_id: txId,
    collection,
    connector_id: connector.id,
    correlation_id: `corr_${createDeterministicHash(`corr-${txId}`).slice(0, 10)}`,
    schema_version: '2.4.0',
    received_at: createdAt,
    auth_context: {
      grant_type: connector.authProtocol,
      rbac_role: role,
      token_jti: `jti_${createDeterministicHash(`jti-${index}`).slice(0, 8)}`,
    },
    payload: {
      ...connector.samplePayload,
      batch_tx_id: txId,
      value_usd: amountUsd,
      records_in_envelope: recordCount,
      ...(status === 'failed' && errorCode === 'ERR_422_SCHEMA_DRIFT'
        ? { unexpected_currency_type: null, legacy_region_code: 994 }
        : {}),
    },
    transform_diff: {
      mapped_fields: connector.activeMappings.length,
      dropped_fields: status === 'failed' ? 2 : 0,
      ai_assisted: index % 4 === 0,
    },
    error_detail:
      status === 'failed'
        ? `${errorCode}: Validation rejected envelope from ${connector.name} targeting ${targetSystem}.`
        : status === 'retrying'
          ? 'Exponential backoff scheduled in FastAPI worker queue (attempt 2/5).'
          : null,
  };

  return { pg, mongo };
}

// Seed 540 transactions on boot (> 500 required)
(function seedInitialTransactions() {
  for (let i = 0; i < 540; i++) {
    const connector = connectors[i % connectors.length];
    const { pg, mongo } = buildTransactionPair(i, connector);
    postgresTransactions.push(pg);
    mongoDocuments.push(mongo);
  }
})();

export function listConnectors(): EnterpriseConnector[] {
  return connectors;
}

export function getConnectorById(id: string): EnterpriseConnector | undefined {
  return connectors.find((c) => c.id === id);
}

export function addConnector(input: {
  name: string;
  vendor: string;
  category: ConnectorCategory;
  authProtocol: EnterpriseConnector['authProtocol'];
  targetDatabase: EnterpriseConnector['targetDatabase'];
}): EnterpriseConnector {
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = connectors.some((c) => c.id === slug) ? `${slug}-${Date.now().toString().slice(-4)}` : slug;
  const created: EnterpriseConnector = {
    id,
    name: input.name.trim(),
    vendor: input.vendor.trim(),
    category: input.category,
    status: 'connected',
    authProtocol: input.authProtocol,
    oauthScopes: ['read:records', 'write:webhooks'],
    tokenExpiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
    syncFrequency: 'Every 15 min',
    lastSyncAt: new Date().toISOString(),
    avgLatencyMs: 112,
    recordsSynced24h: 0,
    errorRatePct: 0,
    targetDatabase: input.targetDatabase,
    endpointBase: `https://api.${slug}.enterprise.io/v1`,
    samplePayload: {
      external_id: `${slug.toUpperCase()}-1001`,
      event: 'record.created',
      timestamp: new Date().toISOString(),
    },
    activeMappings: [
      { sourceField: 'external_id', targetField: 'source_record_id', targetType: 'VARCHAR(64)', transform: 'direct()' },
    ],
  };
  connectors.unshift(created);
  return created;
}

export function updateConnector(
  id: string,
  patch: { status?: ConnectorStatus; syncFrequency?: string },
): EnterpriseConnector | null {
  const target = getConnectorById(id);
  if (!target) return null;
  if (patch.status) {
    target.status = patch.status;
  }
  if (patch.syncFrequency) {
    target.syncFrequency = patch.syncFrequency.trim();
  }
  return target;
}

export function rotateConnectorOAuth(id: string): EnterpriseConnector | null {
  const target = getConnectorById(id);
  if (!target) return null;
  target.tokenExpiresAt = new Date(Date.now() + 12 * 3600_000).toISOString();
  if (target.status === 'degraded') {
    target.status = 'connected';
    target.errorRatePct = 0.3;
  }
  return target;
}

export function simulateTransactions(count: number, connectorId?: string): {
  createdCount: number;
  transactions: PostgresTransactionRow[];
} {
  const safeCount = Math.min(Math.max(1, Math.floor(count)), 100);
  const createdRows: PostgresTransactionRow[] = [];
  const startIdx = postgresTransactions.length;

  for (let i = 0; i < safeCount; i++) {
    const connector = connectorId
      ? getConnectorById(connectorId) ?? connectors[i % connectors.length]
      : connectors[(startIdx + i) % connectors.length];

    const { pg, mongo } = buildTransactionPair(
      startIdx + i,
      connector,
      new Date(Date.now() - i * 400).toISOString(),
    );
    // Keep newly simulated syncs mostly committed unless index hits natural failure ratio
    postgresTransactions.unshift(pg);
    mongoDocuments.unshift(mongo);
    connector.recordsSynced24h += pg.record_count;
    connector.lastSyncAt = pg.created_at;
    createdRows.push(pg);
  }

  return {
    createdCount: createdRows.length,
    transactions: createdRows,
  };
}

export function replayTransaction(txId: string): {
  found: boolean;
  transaction?: PostgresTransactionRow;
  mongoDocument?: MongoDocumentRecord;
} {
  const pg = postgresTransactions.find((row) => row.tx_id === txId);
  if (!pg) return { found: false };
  pg.status = 'committed';
  pg.http_status = 200;
  pg.error_code = null;
  pg.created_at = new Date().toISOString();

  const mongo = mongoDocuments.find((doc) => doc.tx_id === txId);
  if (mongo) {
    mongo.collection = 'transform_logs';
    mongo.error_detail = null;
    mongo.transform_diff.ai_assisted = true;
    mongo.transform_diff.dropped_fields = 0;
  }

  return { found: true, transaction: pg, mongoDocument: mongo };
}

export function queryPostgresTransactions(params: {
  status?: string;
  dbEngine?: string;
  connectorId?: string;
  minAmount?: number;
  search?: string;
  limit?: number;
  offset?: number;
}): {
  total: number;
  rows: PostgresTransactionRow[];
} {
  const searchLower = params.search ? params.search.trim().toLowerCase() : '';
  const filtered = postgresTransactions.filter((row) => {
    if (params.status && params.status !== 'all' && row.status !== params.status) return false;
    if (params.dbEngine && params.dbEngine !== 'all' && row.db_engine !== params.dbEngine) return false;
    if (params.connectorId && params.connectorId !== 'all' && row.connector_id !== params.connectorId) return false;
    if (typeof params.minAmount === 'number' && !Number.isNaN(params.minAmount) && row.amount_usd < params.minAmount) {
      return false;
    }
    if (searchLower) {
      const haystack = `${row.tx_id} ${row.source_app} ${row.target_system} ${row.entity_type} ${row.idempotency_key} ${row.error_code ?? ''}`.toLowerCase();
      if (!haystack.includes(searchLower)) return false;
    }
    return true;
  });

  const limit = Math.min(Math.max(1, params.limit ?? 50), 200);
  const offset = Math.max(0, params.offset ?? 0);
  return {
    total: filtered.length,
    rows: filtered.slice(offset, offset + limit),
  };
}

export function queryMongoDocuments(params: {
  collection?: string;
  connectorId?: string;
  search?: string;
  limit?: number;
}): {
  total: number;
  documents: MongoDocumentRecord[];
} {
  const searchLower = params.search ? params.search.trim().toLowerCase() : '';
  const filtered = mongoDocuments.filter((doc) => {
    if (params.collection && params.collection !== 'all' && doc.collection !== params.collection) return false;
    if (params.connectorId && params.connectorId !== 'all' && doc.connector_id !== params.connectorId) return false;
    if (searchLower) {
      const haystack = `${doc.tx_id} ${doc._id} ${doc.correlation_id} ${doc.collection} ${JSON.stringify(doc.payload)}`.toLowerCase();
      if (!haystack.includes(searchLower)) return false;
    }
    return true;
  });

  const limit = Math.min(Math.max(1, params.limit ?? 24), 100);
  return {
    total: filtered.length,
    documents: filtered.slice(0, limit),
  };
}

export function getTransactionPairById(txId: string): {
  pg?: PostgresTransactionRow;
  mongo?: MongoDocumentRecord;
} {
  return {
    pg: postgresTransactions.find((r) => r.tx_id === txId),
    mongo: mongoDocuments.find((d) => d.tx_id === txId),
  };
}

export function getPlatformOverview(): PlatformOverview {
  const connectedCount = connectors.filter((c) => c.status === 'connected').length;
  const degradedCount = connectors.filter((c) => c.status === 'degraded').length;
  const pausedCount = connectors.filter((c) => c.status === 'paused').length;

  const committedCount = postgresTransactions.filter((t) => t.status === 'committed').length;
  const retryingCount = postgresTransactions.filter((t) => t.status === 'retrying').length;
  const failedCount = postgresTransactions.filter((t) => t.status === 'failed').length;
  const pgCount = postgresTransactions.filter((t) => t.db_engine === 'PostgreSQL').length;
  const mongoCount = postgresTransactions.filter((t) => t.db_engine === 'MongoDB').length;

  const avgLatencyMs = Math.round(
    postgresTransactions.reduce((acc, row) => acc + row.latency_ms, 0) /
      Math.max(1, postgresTransactions.length),
  );
  const totalVolumeUsd = Number(
    postgresTransactions.reduce((acc, row) => acc + row.amount_usd, 0).toFixed(2),
  );

  // Group into 6 chronological windows for the throughput chart
  const windowLabels = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00'];
  const chunkSize = Math.ceil(postgresTransactions.length / windowLabels.length);
  const throughputSeries = windowLabels.map((label, idx) => {
    const slice = postgresTransactions.slice(idx * chunkSize, (idx + 1) * chunkSize);
    return {
      window: label,
      postgres: slice.filter((r) => r.db_engine === 'PostgreSQL' && r.status !== 'failed').length,
      mongodb: slice.filter((r) => r.db_engine === 'MongoDB' && r.status !== 'failed').length,
      failed: slice.filter((r) => r.status === 'failed').length,
    };
  });

  return {
    totalConnectors: connectors.length,
    connectedCount,
    degradedCount,
    pausedCount,
    totalEndpoints: API_ENDPOINTS_CATALOG.length,
    nodeEndpoints: API_ENDPOINTS_CATALOG.filter((e) => e.runtime === 'Node.js Express').length,
    fastApiEndpoints: API_ENDPOINTS_CATALOG.filter((e) => e.runtime === 'Python FastAPI').length,
    totalTransactions: postgresTransactions.length,
    postgresTransactions: pgCount,
    mongoDocuments: mongoCount,
    committedCount,
    retryingCount,
    failedCount,
    successRatePct: Number(((committedCount / Math.max(1, postgresTransactions.length)) * 100).toFixed(1)),
    avgLatencyMs,
    totalVolumeUsd,
    throughputSeries,
    infrastructure: {
      orchestration: 'AWS ECS Fargate · Docker Multi-Container Mesh',
      containers: [
        { service: 'api-gateway-node', runtime: 'Node.js 22 / Express', replicas: 3, region: 'us-east-1' },
        { service: 'sync-worker-fastapi', runtime: 'Python 3.12 / FastAPI', replicas: 4, region: 'us-east-1' },
        { service: 'postgres-ledger-rds', runtime: 'PostgreSQL 16 (RDS)', replicas: 2, region: 'us-east-1' },
        { service: 'mongo-events-atlas', runtime: 'MongoDB 7.0 Cluster', replicas: 3, region: 'us-east-1' },
      ],
    },
  };
}
