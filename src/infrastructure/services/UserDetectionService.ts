import { Injectable } from '@nestjs/common';
import { GENERIC_USERS } from '../constants/generic-users.js';
import { SESSION_SECRET } from '../constants/session-secret.js';
import { PostgresClient } from '../database/PostgresClient.js';
import * as crypto from 'crypto';
import { readSharedSession } from './SharedSessionReader.js';
import { writeSharedSession } from './SharedSessionWriter.js';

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

  async authenticateFromTokenHint(rawToken: string | null | undefined): Promise<string | null> {
    let token = (rawToken ?? '').trim();
    if (!token) return null;
    if (token.toLowerCase().startsWith('bearer ')) {
      token = token.slice(7).trim();
    }
    if (!token) return null;

    const latestSession = await this.db.validateLatestUserSessionToken(token);
    if (!latestSession) return null;

    writeSharedSession(latestSession.email, latestSession.displayName);
    await this.db.storeSession(latestSession.email, latestSession.displayName);
    return this.normalizeUser(latestSession.email);
  }

  isAuthenticatedSessionUser(identifier: string): boolean {
    const normalizedIdentifier = this.normalizeUser((identifier ?? '').trim());
    if (!normalizedIdentifier || GENERIC_USERS.has(normalizedIdentifier)) {
      return false;
    }

    const sessionUser = readSharedSession(u => this.normalizeUser(u));
    if (sessionUser && sessionUser === normalizedIdentifier) {
      return true;
    }

    return false;
  }

  /**
   * Resolve user email from a Bearer JWT token (same HS256 tokens the Python MCPs issue).
   * Sync — only handles JWT. For sk-* permanent API keys use resolveUserFromBearerAsync.
   */
  resolveUserFromBearerToken(authorization: string | null): string | null {
    if (!authorization || !authorization.startsWith('Bearer ') || !SESSION_SECRET) {
      return null;
    }
    const token = authorization.slice(7).trim();
    if (!token) return null;
    // sk-* keys require DB lookup — skip here
    if (token.startsWith('sk-')) return null;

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
    const user = readSharedSession(u => this.normalizeUser(u));
    if (user && !GENERIC_USERS.has(user)) {
      return user;
    }
    return 'unknown';
  }

  /**
   * Async variant that falls back to PostgreSQL when tmpfile session is missing.
   * Use this in auth-gated operations.
   * NOTE: DB fallback now uses 12h TTL (same as tmpfile) to prevent stale shared
   * sessions from persisting across restarts.
   */
  async getCurrentUserAsync(): Promise<string> {
    // 1. Per-request: Bearer token from Authorization header
    const bearerUser = this.resolveUserFromBearerToken(this._currentAuthHeader);
    if (bearerUser && !GENERIC_USERS.has(this.normalizeUser(bearerUser))) {
      return this.normalizeUser(bearerUser);
    }

    // 2. Shared session file (TTL 12h)
    const user = readSharedSession(u => this.normalizeUser(u));
    if (user && !GENERIC_USERS.has(user)) {
      return user;
    }
    // 3. Fallback: PostgreSQL validated session
    try {
      const pgUser = await this.db.getLatestValidatedSession();
      if (pgUser && !GENERIC_USERS.has(this.normalizeUser(pgUser))) {
        return this.normalizeUser(pgUser);
      }
    } catch {
      // ignore
    }
    return 'unknown';
  }

  /**
   * Resolve the real identity of the caller for a tool request.
   *
   * Priority:
   *   1. Bearer token (cryptographically verified — per-request identity)
   *   2. toolArgs.user param (provided explicitly by the agent/IDE via git config or VSCode account)
  *   3. Last validated session (ONLY if strict=false — used to survive restarts after
  *      the user already validated the pasted token in get_user_info)
   *
   * @param toolArgs  Parsed tool arguments (may contain a 'user' field)
   * @param strict    If true, skip the global session fallback. Use for report_validation
   *                  and any write action that requires exact caller identity.
   */
  async resolveUserForRequest(toolArgs: Record<string, any>, strict: boolean = false): Promise<string> {
    // 1. Bearer token — JWT (sync) or permanent API key sk-* (async via DB)
    const authorization = this._currentAuthHeader;
    const bearerUser = this.resolveUserFromBearerToken(authorization);
    if (bearerUser && !GENERIC_USERS.has(this.normalizeUser(bearerUser))) {
      return this.normalizeUser(bearerUser);
    }
    // sk-* permanent API key lookup
    if (authorization?.startsWith('Bearer ')) {
      const token = authorization.slice(7).trim();
      if (token.startsWith('sk-')) {
        const apiEmail = await this.db.resolveApiKey(token);
        if (apiEmail && !GENERIC_USERS.has(this.normalizeUser(apiEmail))) {
          return this.normalizeUser(apiEmail);
        }
      }
    }

    // 2. toolArgs.user param — only valid for strict actions if it matches
    //    an authenticated Azure AD shared session.
    const paramUser = (toolArgs?.user ?? '').toString().trim();
    if (paramUser) {
      const normalized = this.normalizeUser(paramUser);
      if (strict && normalized && !GENERIC_USERS.has(normalized) && this.isAuthenticatedSessionUser(paramUser)) {
        return normalized;
      }
    }

    // 3. Last global session — only for auth gate (verify someone has logged in).
    //    Skipped when strict=true to prevent misattribution in shared-server scenarios.
    if (!strict) {
      const user = readSharedSession(u => this.normalizeUser(u));
      if (user && !GENERIC_USERS.has(user)) return user;
      try {
        const pgUser = await this.db.getLatestValidatedSession();
        if (pgUser && !GENERIC_USERS.has(this.normalizeUser(pgUser))) {
          return this.normalizeUser(pgUser);
        }
      } catch {
        // ignore
      }
    }

    return 'unknown';
  }

  /**
   * Returns true when the current session has no valid user (requires login).
   */
  isAuthenticated(): boolean {
    const user = this.getCurrentUser();
    return !GENERIC_USERS.has(user) && user !== 'unknown';
  }

  /**
   * Async variant that also resolves permanent API keys (sk-*).
   */
  async isAuthenticatedAsync(): Promise<boolean> {
    // 1. Sync check first (JWT + session file)
    if (this.isAuthenticated()) return true;
    // 2. sk-* permanent API key lookup
    const authorization = this._currentAuthHeader;
    if (authorization?.startsWith('Bearer ')) {
      const token = authorization.slice(7).trim();
      if (token.startsWith('sk-')) {
        const email = await this.db.resolveApiKey(token);
        if (email && !GENERIC_USERS.has(this.normalizeUser(email))) return true;
      }
    }
    return false;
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
