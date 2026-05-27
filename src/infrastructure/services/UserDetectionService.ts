import { Injectable } from '@nestjs/common';
import { GENERIC_USERS } from '../constants/generic-users.js';
import { PostgresClient } from '../database/PostgresClient.js';
import { readSharedSession } from './SharedSessionReader.js';

/**
 * Service for detecting current user from various sources
 * Mimics the user detection logic from Python MCP
 */
@Injectable()
export class UserDetectionService {

  /** Authorization header captured from the current HTTP request. */
  private _currentAuthHeader: string | null = null;

  /** Per-process user set after explicit token authentication (get_user_info).
   * Used as fallback when no auth header is present in the request. */
  private _processUser: string | null = null;

  /** Raw token that validated _processUser. Re-checked against DB on every request to
   * detect logout or session deletion without requiring a new get_user_info call. */
  private _processToken: string | null = null;

  /** Full email address of the process-level authenticated user (set alongside _processUser). */
  private _processEmail: string | null = null;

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

    // Ensure the pool is alive. Safe no-op if already connected; recovers
    // from a cold start or a previously failed/closed connection.
    try {
      await this.db.connect();
    } catch {
      // connect() already logs internally; fall through and let the queries
      // return null so the caller surfaces requires_login.
    }

    const latestSession = await this.db.validateLatestUserSessionToken(token);
    if (latestSession) {
      await this.db.storeSession(latestSession.email, latestSession.displayName);
      this._processUser = this.normalizeUser(latestSession.email);
      this._processToken = token;
      this._processEmail = latestSession.email;
      return this.normalizeUser(latestSession.email);
    }

    // Fallback: permanent sk-* API keys are stored in mcp_api_keys, not mcp_user_sessions
    if (token.startsWith('sk-')) {
      const email = await this.db.resolveApiKey(token);
      if (email) {
        await this.db.storeSession(email, email);
        this._processUser = this.normalizeUser(email);
        this._processToken = token;
        this._processEmail = email;
        return this.normalizeUser(email);
      }
    }

    return null;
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
   * Request authentication must be resolved against PostgreSQL.
   * Local JWT/shared-session fallback is intentionally disabled.
   */
  resolveUserFromBearerToken(_authorization: string | null): string | null {
    return null;
  }

  /**
   * Synchronous lookup no longer trusts local JWT/shared-session state.
   * Request authentication must be resolved asynchronously against PostgreSQL.
   */
  getCurrentUser(): string {
    return 'unknown';
  }

  /**
   * Async lookup resolves only request credentials validated in PostgreSQL.
   */
  async getCurrentUserAsync(): Promise<string> {
    const user = await this.resolveUserForRequest({}, true);
    if (!GENERIC_USERS.has(user) && user !== 'unknown') {
      return user;
    }
    return 'unknown';
  }

  /**
   * Resolve the real identity of the caller for a tool request.
   *
   * Priority:
   *   1. Bearer token or cookie validated in PostgreSQL
   *   2. Permanent API key resolved in PostgreSQL
   *
   * @param toolArgs  Parsed tool arguments. Kept for compatibility with existing call sites.
   * @param strict    Kept for compatibility with existing call sites.
   */
  async resolveUserForRequest(toolArgs: Record<string, any>, strict: boolean = false): Promise<string> {
    void toolArgs;
    void strict;

    // Garantizar que el pool esté activo antes de hacer queries (igual a authenticateFromTokenHint).
    try {
      await this.db.connect();
    } catch {
      // no-op: si falla, las queries retornan null y se cae al fallback.
    }

    const authorization = this._currentAuthHeader;
    // Accept both "Bearer sk-..." and bare "sk-..." in Authorization header
    let rawToken = '';
    if (authorization?.startsWith('Bearer ')) {
      rawToken = authorization.slice(7).trim();
    } else if (authorization?.startsWith('sk-')) {
      rawToken = authorization.trim();
    }
    if (rawToken) {
      const token = rawToken;
      if (token.startsWith('sk-')) {
        const apiEmail = await this.db.resolveApiKey(token);
        if (apiEmail && !GENERIC_USERS.has(this.normalizeUser(apiEmail))) {
          return this.normalizeUser(apiEmail);
        }
      } else {
        const latestSession = await this.db.resolveLatestUserSessionToken(token);
        if (latestSession && !GENERIC_USERS.has(this.normalizeUser(latestSession.email))) {
          await this.db.storeSession(latestSession.email, latestSession.displayName);
          return this.normalizeUser(latestSession.email);
        }
      }
    }

    // Per-process fallback: set after explicit token authentication (get_user_info).
    // Re-validate the stored token against DB to detect logout / session deletion.
    if (this._processUser && this._processToken) {
      const token = this._processToken;
      try {
        let alive: string | null = null;
        if (token.startsWith('sk-')) {
          alive = await this.db.resolveApiKey(token);
        } else {
          const row = await this.db.resolveLatestUserSessionToken(token);
          alive = row?.email ?? null;
        }
        if (!alive) {
          this._processUser = null;
          this._processToken = null;
          this._processEmail = null;
          return 'unknown';
        }
      } catch {
        // DB unreachable: keep cached user to avoid spurious logouts
      }
      return this._processUser ?? 'unknown';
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
   * Async variant that resolves only DB-backed request credentials.
   */
  async isAuthenticatedAsync(): Promise<boolean> {
    const user = await this.resolveUserForRequest({}, true);
    return !GENERIC_USERS.has(user) && user !== 'unknown';
  }

  /**
   * Returns true when the provided username is a blocked generic value.
   */
  isGenericUser(user: string): boolean {
    return GENERIC_USERS.has(this.normalizeUser(user));
  }

  /** Returns the full email of the process-level authenticated user, or null. */
  getProcessEmail(): string | null {
    return this._processEmail;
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
