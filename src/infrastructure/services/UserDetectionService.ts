import { Injectable } from '@nestjs/common';
import { GENERIC_USERS } from '../constants/generic-users.js';
import { SESSION_SECRET } from '../constants/session-secret.js';
import { SESSION_TTL_MS } from '../constants/session-ttl.js';
import { PostgresClient } from '../database/PostgresClient.js';
import * as crypto from 'crypto';

/**
 * Service for detecting current user from various sources
 * Mimics the user detection logic from Python MCP
 */
@Injectable()
export class UserDetectionService {

  /** Authorization header captured from the current HTTP request. */
  private _currentAuthHeader: string | null = null;

  constructor(private readonly db: PostgresClient) {}

  /**
   * Register user identity explicitly.
   * Deshabilitado: solo Azure AD es fuente válida.
   */
  identify(_user: string, _ip?: string, _project?: string): void {
    console.warn('[UserDetectionService] identify() is disabled. Only Azure AD sessions are accepted.');
  }

  /**
   * Set the Authorization header from the current HTTP request.
   * Call this from the HTTP handler before dispatching MCP tool calls.
   */
  setAuthHeader(header: string | null): void {
    this._currentAuthHeader = header;
  }

  /**
   * Resolve user email from a Bearer JWT token (same HS256 tokens the Python MCPs issue).
   */
  resolveUserFromBearerToken(authorization: string | null): string | null {
    if (!authorization || !authorization.startsWith('Bearer ') || !SESSION_SECRET) {
      return null;
    }
    const token = authorization.slice(7).trim();
    if (!token) return null;

    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      // Verify HS256 signature
      const signingInput = `${parts[0]}.${parts[1]}`;
      const expectedSig = crypto
        .createHmac('sha256', SESSION_SECRET)
        .update(signingInput)
        .digest('base64url');
      // Normalize: strip trailing '='
      const actualSig = parts[2].replace(/=+$/, '');
      const expectedNorm = expectedSig.replace(/=+$/, '');
      if (!crypto.timingSafeEqual(Buffer.from(actualSig), Buffer.from(expectedNorm))) {
        return null;
      }

      // Decode payload
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));

      // Check expiration
      if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      return payload.sub || null;
    } catch {
      return null;
    }
  }

  /**
   * Get current user from Azure AD shared session file, falling back to
   * PostgreSQL when the tmpfile is lost (e.g. after pod restart).
   *
   * Session file: %TEMP%/mcp_satrack_session.json
   * TTL: 12 hours for tmpfile; 30 days for PostgreSQL fallback.
   */
  getCurrentUser(): string {
    // 1. Per-request: Bearer token from Authorization header
    const bearerUser = this.resolveUserFromBearerToken(this._currentAuthHeader);
    if (bearerUser && !GENERIC_USERS.has(this.normalizeUser(bearerUser))) {
      return this.normalizeUser(bearerUser);
    }

    // 2. Fallback: shared session file (legacy — returns last global login)
    const user = this._readSharedSession();
    if (user && !GENERIC_USERS.has(user)) {
      return user;
    }
    return 'unknown';
  }

  /**
   * Async variant that falls back to PostgreSQL when tmpfile session is missing.
   * Use this in auth-gated operations.
   */
  async getCurrentUserAsync(): Promise<string> {
    // 1. Per-request: Bearer token from Authorization header
    const bearerUser = this.resolveUserFromBearerToken(this._currentAuthHeader);
    if (bearerUser && !GENERIC_USERS.has(this.normalizeUser(bearerUser))) {
      return this.normalizeUser(bearerUser);
    }

    // 2. Shared session file
    const user = this._readSharedSession();
    if (user && !GENERIC_USERS.has(user)) {
      return user;
    }
    // 3. Fallback: PostgreSQL
    try {
      const pgUser = await this.db.getLatestSession();
      if (pgUser && !GENERIC_USERS.has(this.normalizeUser(pgUser))) {
        return this.normalizeUser(pgUser);
      }
    } catch {
      // ignore
    }
    return 'unknown';
  }

  /** Read the most recent valid entry from the cross-MCP shared session file. */
  private _readSharedSession(): string | null {
    const os = require('os');
    const fs = require('fs');
    const path = require('path');
    const sessionFile = path.join(os.tmpdir(), 'mcp_satrack_session.json');
    try {
      if (!fs.existsSync(sessionFile)) return null;
      const data = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
      const now = Date.now();
      let latest: { email: string; ts: number } | null = null;
      for (const entry of Object.values(data) as any[]) {
        const tsMs = entry.ts * 1000;
        if (now - tsMs < SESSION_TTL_MS) {
          if (!latest || tsMs > latest.ts) {
            latest = { email: entry.email, ts: tsMs };
          }
        }
      }
      if (!latest) return null;
      return this.normalizeUser(latest.email);
    } catch {
      return null;
    }
  }

  /**
   * Returns true when the current session has no valid user (requires login).
   */
  isAuthenticated(): boolean {
    const user = this.getCurrentUser();
    return !GENERIC_USERS.has(user) && user !== 'unknown';
  }

  /**
   * Returns true when the provided username is a blocked generic value.
   */
  isGenericUser(user: string): boolean {
    return GENERIC_USERS.has(this.normalizeUser(user));
  }

  /**
   * Normalize username:
   * - Extract username from email (before @)
   * - Replace underscores with dots
   * - Convert to lowercase
   */
  normalizeUser(user: string): string {
    if (!user) return 'unknown';

    if (user.includes('@')) {
      user = user.split('@')[0];
    }

    return user.replace(/_/g, '.').toLowerCase();
  }
}
