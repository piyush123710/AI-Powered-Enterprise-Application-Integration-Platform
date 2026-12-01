export type RbacRole = 'admin' | 'integration_engineer' | 'auditor';

export type ConnectorCategory =
  | 'CRM'
  | 'ERP'
  | 'Billing'
  | 'Data Warehouse'
  | 'Database'
  | 'Messaging'
  | 'HRIS'
  | 'Cloud & Events'
  | 'Identity'
  | 'Commerce'
  | 'Support';

export type ConnectorStatus = 'connected' | 'degraded' | 'paused';

export type AuthProtocol = 'OAuth 2.0 + PKCE' | 'JWT Key-Pair' | 'AWS IAM SigV4' | 'mTLS + SCRAM';

export interface FieldMappingRule {
  sourceField: string;
  targetField: string;
  targetType: string;
  transform: string;
  confidence?: number;
}

export interface EnterpriseConnector {
  id: string;
  name: string;
  vendor: string;
  category: ConnectorCategory;
  status: ConnectorStatus;
  authProtocol: AuthProtocol;
  oauthScopes: string[];
  tokenExpiresAt: string;
  syncFrequency: string;
  lastSyncAt: string;
  avgLatencyMs: number;
  recordsSynced24h: number;
  errorRatePct: number;
  targetDatabase: 'PostgreSQL' | 'MongoDB' | 'PostgreSQL + MongoDB';
  endpointBase: string;
  samplePayload: Record<string, unknown>;
  activeMappings: FieldMappingRule[];
}

export type TransactionStatus = 'committed' | 'retrying' | 'failed';
export type DatabaseEngine = 'PostgreSQL' | 'MongoDB';
export type PipelineRuntime = 'Node.js Express' | 'Python FastAPI';

export interface PostgresTransactionRow {
  tx_id: string;
  idempotency_key: string;
  connector_id: string;
  source_app: string;
  target_system: string;
  entity_type: string;
  operation: 'UPSERT' | 'INSERT' | 'SYNC_BATCH' | 'WEBHOOK_INGEST';
  status: TransactionStatus;
  http_status: number;
  amount_usd: number;
  record_count: number;
  latency_ms: number;
  runtime: PipelineRuntime;
  db_engine: DatabaseEngine;
  created_at: string;
  error_code: string | null;
}

export interface MongoDocumentRecord {
  _id: string;
  tx_id: string;
  collection: 'webhook_payloads' | 'transform_logs' | 'dead_letter_queue';
  connector_id: string;
  correlation_id: string;
  schema_version: string;
  received_at: string;
  auth_context: {
    grant_type: string;
    rbac_role: RbacRole;
    token_jti: string;
  };
  payload: Record<string, unknown>;
  transform_diff: {
    mapped_fields: number;
    dropped_fields: number;
    ai_assisted: boolean;
  };
  error_detail: string | null;
}

export interface ApiEndpointSpec {
  id: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  runtime: PipelineRuntime;
  category: 'Connectors' | 'Sync Pipeline' | 'Transactions & DB' | 'Auth & RBAC' | 'AI Copilot';
  requiredRole: RbacRole;
  summary: string;
  sampleBody?: Record<string, unknown>;
}

export interface JwtSessionInfo {
  token: string;
  role: RbacRole;
  subject: string;
  email: string;
  scopes: string[];
  issuedAt: string;
  expiresAt: string;
  header: Record<string, unknown>;
  claims: Record<string, unknown>;
}

export interface PlatformOverview {
  totalConnectors: number;
  connectedCount: number;
  degradedCount: number;
  pausedCount: number;
  totalEndpoints: number;
  nodeEndpoints: number;
  fastApiEndpoints: number;
  totalTransactions: number;
  postgresTransactions: number;
  mongoDocuments: number;
  committedCount: number;
  retryingCount: number;
  failedCount: number;
  successRatePct: number;
  avgLatencyMs: number;
  totalVolumeUsd: number;
  throughputSeries: Array<{
    window: string;
    postgres: number;
    mongodb: number;
    failed: number;
  }>;
  infrastructure: {
    orchestration: string;
    containers: Array<{
      service: string;
      runtime: string;
      replicas: number;
      region: string;
    }>;
  };
}

export interface AiSchemaMappingResult {
  sourceApp: string;
  targetStore: DatabaseEngine;
  targetTableOrCollection: string;
  mappings: FieldMappingRule[];
  validationNotes: string[];
}

export interface AiDiagnosticResult {
  txId: string;
  rootCause: string;
  severity: 'low' | 'medium' | 'high';
  recommendedSteps: string[];
  repairedPayload: Record<string, unknown>;
}

export interface AiQueryResult {
  naturalQuery: string;
  postgresSqlPreview: string;
  mongoFilterPreview: Record<string, unknown>;
  appliedFilters: {
    status?: TransactionStatus;
    dbEngine?: DatabaseEngine;
    connectorId?: string;
    minAmount?: number;
    search?: string;
  };
  explanation: string;
  matchingCount: number;
  rows: PostgresTransactionRow[];
}
