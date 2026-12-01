import { GoogleGenAI, Type } from '@google/genai';
import type {
  AiDiagnosticResult,
  AiQueryResult,
  AiSchemaMappingResult,
  DatabaseEngine,
  MongoDocumentRecord,
  PostgresTransactionRow,
} from '../src/types/platform.ts';
import { queryPostgresTransactions } from './datastore.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateSchemaMapping(params: {
  sourceApp: string;
  targetStore: DatabaseEngine;
  samplePayload: Record<string, unknown>;
}): Promise<AiSchemaMappingResult> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `You are an enterprise data integration architect.`,
      `Analyze the incoming JSON payload from "${params.sourceApp}" and generate canonical field mappings for target database engine "${params.targetStore}".`,
      `Payload:\n${JSON.stringify(params.samplePayload, null, 2)}`,
    ].join('\n\n'),
    config: {
      systemInstruction:
        'Return accurate, production-grade field mappings using snake_case target columns/fields, realistic SQL or MongoDB types, deterministic transformation functions, and concise validation notes.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          targetTableOrCollection: {
            type: Type.STRING,
            description: 'Target PostgreSQL table name or MongoDB collection name.',
          },
          mappings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sourceField: { type: Type.STRING },
                targetField: { type: Type.STRING },
                targetType: { type: Type.STRING },
                transform: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['sourceField', 'targetField', 'targetType', 'transform', 'confidence'],
            },
          },
          validationNotes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['targetTableOrCollection', 'mappings', 'validationNotes'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    targetTableOrCollection: string;
    mappings: AiSchemaMappingResult['mappings'];
    validationNotes: string[];
  };

  return {
    sourceApp: params.sourceApp,
    targetStore: params.targetStore,
    targetTableOrCollection: parsed.targetTableOrCollection,
    mappings: parsed.mappings ?? [],
    validationNotes: parsed.validationNotes ?? [],
  };
}

export async function diagnoseFailedTransaction(
  pg: PostgresTransactionRow,
  mongo?: MongoDocumentRecord,
): Promise<AiDiagnosticResult> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Diagnose this failed enterprise integration transaction and return a remediated JSON payload ready for replay.`,
      `PostgreSQL Row:\n${JSON.stringify(pg, null, 2)}`,
      `MongoDB Document:\n${JSON.stringify(mongo ?? {}, null, 2)}`,
    ].join('\n\n'),
    config: {
      systemInstruction:
        'Provide a concise root cause, severity (low, medium, or high), 2-4 concrete remediation steps, and a valid JSON string for repairedPayload.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          rootCause: { type: Type.STRING },
          severity: { type: Type.STRING },
          recommendedSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          repairedPayloadJson: {
            type: Type.STRING,
            description: 'A valid JSON string representing the corrected event payload.',
          },
        },
        required: ['rootCause', 'severity', 'recommendedSteps', 'repairedPayloadJson'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    rootCause: string;
    severity: string;
    recommendedSteps: string[];
    repairedPayloadJson: string;
  };

  let repairedPayload: Record<string, unknown> = mongo?.payload ?? {};
  try {
    const candidate = JSON.parse(parsed.repairedPayloadJson);
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      repairedPayload = candidate as Record<string, unknown>;
    }
  } catch {
    repairedPayload = { ...(mongo?.payload ?? {}), remediated: true };
  }

  const normalizedSeverity =
    parsed.severity === 'low' || parsed.severity === 'high' ? parsed.severity : 'medium';

  return {
    txId: pg.tx_id,
    rootCause: parsed.rootCause,
    severity: normalizedSeverity,
    recommendedSteps: parsed.recommendedSteps ?? [],
    repairedPayload,
  };
}

export async function translateAndRunNaturalQuery(naturalQuery: string): Promise<AiQueryResult> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Translate the following operator search query into structured filters for our enterprise integration ledger.`,
      `Available status values: committed, retrying, failed.`,
      `Available dbEngine values: PostgreSQL, MongoDB.`,
      `Available connectorId values: salesforce-crm, netsuite-erp, stripe-billing, snowflake-dw, postgresql-core, mongodb-atlas, slack-enterprise, workday-hcm, jira-cloud, aws-eventbridge, okta-identity, shopify-plus, hubspot-crm, zendesk-support.`,
      `Operator Query: "${naturalQuery}"`,
    ].join('\n'),
    config: {
      systemInstruction:
        'Convert the query into structured filter parameters, a readable parameterized PostgreSQL SELECT preview, and a JSON string representing the equivalent MongoDB find() filter.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          status: { type: Type.STRING, description: 'committed, retrying, failed, or empty string' },
          dbEngine: { type: Type.STRING, description: 'PostgreSQL, MongoDB, or empty string' },
          connectorId: { type: Type.STRING, description: 'Connector slug or empty string' },
          minAmount: { type: Type.NUMBER, description: 'Minimum USD amount or 0' },
          search: { type: Type.STRING, description: 'Keyword search term or empty string' },
          postgresSqlPreview: { type: Type.STRING },
          mongoFilterJson: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ['postgresSqlPreview', 'mongoFilterJson', 'explanation'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    status?: string;
    dbEngine?: string;
    connectorId?: string;
    minAmount?: number;
    search?: string;
    postgresSqlPreview: string;
    mongoFilterJson: string;
    explanation: string;
  };

  const appliedFilters: AiQueryResult['appliedFilters'] = {};
  if (parsed.status === 'committed' || parsed.status === 'retrying' || parsed.status === 'failed') {
    appliedFilters.status = parsed.status;
  }
  if (parsed.dbEngine === 'PostgreSQL' || parsed.dbEngine === 'MongoDB') {
    appliedFilters.dbEngine = parsed.dbEngine;
  }
  if (parsed.connectorId && parsed.connectorId.trim().length > 0) {
    appliedFilters.connectorId = parsed.connectorId.trim();
  }
  if (typeof parsed.minAmount === 'number' && parsed.minAmount > 0) {
    appliedFilters.minAmount = parsed.minAmount;
  }
  if (parsed.search && parsed.search.trim().length > 0) {
    appliedFilters.search = parsed.search.trim();
  }

  let mongoFilterPreview: Record<string, unknown> = {};
  try {
    mongoFilterPreview = JSON.parse(parsed.mongoFilterJson) as Record<string, unknown>;
  } catch {
    mongoFilterPreview = {};
  }

  const queryOutcome = queryPostgresTransactions({
    ...appliedFilters,
    limit: 50,
  });

  return {
    naturalQuery,
    postgresSqlPreview: parsed.postgresSqlPreview,
    mongoFilterPreview,
    appliedFilters,
    explanation: parsed.explanation,
    matchingCount: queryOutcome.total,
    rows: queryOutcome.rows,
  };
}
