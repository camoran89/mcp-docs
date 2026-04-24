import * as crypto from 'crypto';
import * as fs from 'fs';
import { SESSION_TTL_MS } from '../constants/session-ttl.js';
import { SHARED_SESSION_FILE } from './SharedSessionFile.js';

/**
 * Reads the most recent valid entry from the cross-MCP shared session file.
 *
 * The file is written by the Python MCPs (auth.py) whenever a user authenticates
 * via Azure AD. It lives at %TEMP%/mcp_satrack_session.json and is readable by
 * all MCP server processes on the same machine.
 *
 * ⚠️  In a shared-server environment this returns whoever authenticated last
 *      globally — NOT necessarily the current request's caller.
 *      Use only for the auth gate (verifying that someone has logged in).
 *      For report attribution, require the caller to supply their own 'user'
 *      param or a per-request Bearer token.
 *
 * @param normalizeUser  Function that normalizes an email/username to a canonical form.
 * @returns              Normalized username of the most recently active session, or null.
 */
export function readSharedSession(
  normalizeUser: (user: string) => string
): string | null {
  try {
    if (!fs.existsSync(SHARED_SESSION_FILE)) return null;

    const data = JSON.parse(fs.readFileSync(SHARED_SESSION_FILE, 'utf-8'));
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
    return normalizeUser(latest.email);
  } catch {
    return null;
  }
}
