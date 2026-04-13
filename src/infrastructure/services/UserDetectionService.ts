import { Injectable } from '@nestjs/common';
import { GENERIC_USERS } from '../constants/generic-users.js';
import { PostgresClient } from '../database/PostgresClient.js';

/**
 * Service for detecting current user from various sources
 * Mimics the user detection logic from Python MCP
 */
@Injectable()
export class UserDetectionService {

  constructor(private readonly db: PostgresClient) {}

  /**
   * Register user identity explicitly.
   * Deshabilitado: solo Azure AD es fuente válida.
   */
  identify(_user: string, _ip?: string, _project?: string): void {
    console.warn('[UserDetectionService] identify() is disabled. Only Azure AD sessions are accepted.');
  }

  /**
   * Get current user from Azure AD shared session file, falling back to
   * PostgreSQL when the tmpfile is lost (e.g. after pod restart).
   *
   * Session file: %TEMP%/mcp_satrack_session.json
   * TTL: 12 hours for tmpfile; 30 days for PostgreSQL fallback.
   */
  getCurrentUser(): string {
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
    const user = this._readSharedSession();
    if (user && !GENERIC_USERS.has(user)) {
      return user;
    }
    // Fallback: PostgreSQL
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
    const TTL_MS = 12 * 60 * 60 * 1000;
    try {
      if (!fs.existsSync(sessionFile)) return null;
      const data = JSON.parse(fs.readFileSync(sessionFile, 'utf-8'));
      const now = Date.now();
      let latest: { email: string; ts: number } | null = null;
      for (const entry of Object.values(data) as any[]) {
        const tsMs = entry.ts * 1000;
        if (now - tsMs < TTL_MS) {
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
