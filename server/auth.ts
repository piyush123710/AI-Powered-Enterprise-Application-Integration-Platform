import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import type { RbacRole } from '../src/types/platform.ts';

const JWT_SIGNING_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const ROLE_SCOPES: Record<RbacRole, string[]> = {
  admin: [
    'connectors:read',
    'connectors:write',
    'sync:execute',
    'transactions:read',
    'transactions:replay',
    'security:admin',
    'ai:invoke',
  ],
  integration_engineer: [
    'connectors:read',
    'connectors:write',
    'sync:execute',
    'transactions:read',
    'transactions:replay',
    'ai:invoke',
  ],
  auditor: [
    'connectors:read',
    'transactions:read',
    'security:audit',
  ],
};

const ROLE_SUBJECTS: Record<RbacRole, { subject: string; email: string }> = {
  admin: { subject: 'usr_arch_01', email: 'elena.vance@meridian-enterprise.io' },
  integration_engineer: { subject: 'usr_eng_04', email: 'marcus.chen@meridian-enterprise.io' },
  auditor: { subject: 'usr_aud_09', email: 'compliance.audit@meridian-enterprise.io' },
};

export interface VerifiedJwtClaims {
  sub: string;
  email: string;
  role: RbacRole;
  scopes: string[];
  iss: string;
  aud: string;
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: VerifiedJwtClaims;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function isValidRole(value: unknown): value is RbacRole {
  return value === 'admin' || value === 'integration_engineer' || value === 'auditor';
}

export function mintJwtSession(role: RbacRole) {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + 3600;
  const identity = ROLE_SUBJECTS[role];
  const header = {
    alg: 'HS256',
    typ: 'JWT',
    kid: 'mb-gw-key-2026-01',
  };
  const claims: VerifiedJwtClaims = {
    sub: identity.subject,
    email: identity.email,
    role,
    scopes: ROLE_SCOPES[role],
    iss: 'https://auth.meridian-bridge.internal',
    aud: 'meridian-api-gateway',
    jti: `jti_${crypto.randomBytes(6).toString('hex')}`,
    iat: nowSec,
    exp: expSec,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SIGNING_SECRET).update(signingInput).digest(),
  );

  return {
    token: `${signingInput}.${signature}`,
    role,
    subject: identity.subject,
    email: identity.email,
    scopes: claims.scopes,
    issuedAt: new Date(nowSec * 1000).toISOString(),
    expiresAt: new Date(expSec * 1000).toISOString(),
    header,
    claims: claims as unknown as Record<string, unknown>,
  };
}

export function verifyJwtToken(token: string): VerifiedJwtClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [encodedHeader, encodedPayload, providedSig] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SIGNING_SECRET).update(signingInput).digest(),
  );

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as VerifiedJwtClaims;
    if (!parsed || !isValidRole(parsed.role) || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing or malformed Authorization: Bearer <JWT> header.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const claims = verifyJwtToken(token);
  if (!claims) {
    res.status(401).json({
      error: 'InvalidToken',
      message: 'JWT signature verification failed or token expired.',
    });
    return;
  }

  req.user = claims;
  next();
}

export function requireRole(allowedRoles: RbacRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required before role authorization.',
      });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Role "${req.user.role}" lacks required privilege (${allowedRoles.join(' | ')}).`,
        requiredRoles: allowedRoles,
        activeRole: req.user.role,
      });
      return;
    }
    next();
  };
}

export function getRbacMatrix() {
  return [
    {
      permission: 'Read Connectors, Endpoints & Ledger',
      admin: true,
      integration_engineer: true,
      auditor: true,
    },
    {
      permission: 'Run AI Schema Mapping & Query Copilot',
      admin: true,
      integration_engineer: true,
      auditor: false,
    },
    {
      permission: 'Trigger Live Sync & Batch Simulation',
      admin: true,
      integration_engineer: true,
      auditor: false,
    },
    {
      permission: 'Register / Pause / Modify Connectors',
      admin: true,
      integration_engineer: true,
      auditor: false,
    },
    {
      permission: 'Replay Dead-Letter Transactions',
      admin: true,
      integration_engineer: true,
      auditor: false,
    },
    {
      permission: 'Rotate OAuth 2.0 Credentials & Secrets',
      admin: true,
      integration_engineer: false,
      auditor: false,
    },
    {
      permission: 'Revoke OAuth Client Grants',
      admin: true,
      integration_engineer: false,
      auditor: false,
    },
  ];
}
