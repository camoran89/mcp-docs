import { Injectable } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import * as queries from './sql-queries.js';
import { ensureSchema } from './ensure-schema.js';
import { isConnectionError } from './connection-error.js';

/**
 * PostgreSQL client for validation reports
 * Handles database connection, schema creation, and report persistence
 * Following patterns from mcp-create-projects for consistency
 */
@Injectable()
export class PostgresClient {
  private pool: Pool | null = null;
  private dsn: string | undefined;
  private enabled: boolean;

  constructor() {
    this.dsn = process.env.POSTGRES_DSN;
    this.enabled = Boolean(this.dsn);
    if (!this.enabled) {
      console.log('⚠️  PostgreSQL not configured (POSTGRES_DSN not set)');
    } else {
      console.log('✅ PostgreSQL habilitado — DSN configurado');
    }
  }

  async connect(): Promise<void> {
    if (!this.enabled || !this.dsn) return;
    if (this.pool) return;  // pool ya creado; pg maneja reconexiones internamente

    console.log('🔌 Conectando a PostgreSQL...');
    try {
      this.pool = new Pool({
        connectionString: this.dsn,
        min: 1,
        max: 5,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 60000,
        statement_timeout: 30000,
        query_timeout: 30000,
      });

      // Solo logear errores idle; el pool se reconecta automáticamente.
      this.pool.on('error', (err) => {
        console.error('⚠️  pg pool idle client error (non-fatal):', err.message);
      });

      // Verificar conectividad
      const client = await this.pool.connect();
      try {
        await client.query('SELECT 1');
        console.log('✅ PostgreSQL conectado y pool listo');
      } finally {
        client.release();
      }

      await ensureSchema(this.pool!);
    } catch (error) {
      console.error('❌ PostgreSQL connection failed:', error);
      if (this.pool) {
        await this.pool.end().catch(() => undefined);
        this.pool = null;
      }
      this.enabled = false;
    }
  }

  /**
   * Close connection pool
   */
  async close(): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.end();
        this.pool = null;
        console.log('PostgreSQL connection closed');
      } catch (error) {
        console.error('Error closing PostgreSQL connection:', error);
      }
    }
  }

  /**
   * Persist authenticated user session to PostgreSQL.
   * Called after a successful Azure AD login.
   */
  async storeSession(email: string, displayName: string): Promise<void> {
    if (!this.enabled || !this.pool) return;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query(queries.UPSERT_SESSION, [email, displayName]);
    } catch (error) {
      console.warn('⚠️  PostgreSQL storeSession failed:', error);
    } finally {
      if (client) client.release();
    }
  }

  /**
   * Return email of most recently authenticated user (within 30 days).
   * Used as fallback when in-memory / tmpfile session is lost after pod restart.
   */
  async getLatestValidatedSession(): Promise<string | null> {
    if (!this.enabled || !this.pool) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query<{ email: string }>(queries.GET_LATEST_VALIDATED_USER_SESSION);
      return result.rows.length > 0 ? (result.rows[0].email as string) : null;
    } catch (error) {
      console.warn('⚠️  PostgreSQL getLatestValidatedSession failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }
  /**
   * Return email of most recently authenticated user from mcp_sessions (within 12 hours).
   * Used as auth-gate fallback when no Bearer token is present in request headers.
   */
  async getLatestSession(): Promise<string | null> {
    if (!this.enabled || !this.pool) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query<{ email: string }>(queries.GET_LATEST_SESSION);
      return result.rows.length > 0 ? (result.rows[0].email as string) : null;
    } catch (error) {
      console.warn('\u26a0\ufe0f  PostgreSQL getLatestSession failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }
  async createUserSession(email: string, displayName: string, token: string): Promise<string | null> {
    if (!this.enabled || !this.pool) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query(queries.EXPIRE_OLD_USER_SESSIONS);
      const result = await client.query<{ id: string }>(queries.INSERT_USER_SESSION, [email.toLowerCase(), displayName, token]);
      return result.rows[0]?.id ?? null;
    } catch (error) {
      console.warn('⚠️  PostgreSQL createUserSession failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }

  async logoutUserSession(token: string): Promise<void> {
    if (!this.enabled || !this.pool) return;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query(queries.LOGOUT_USER_SESSION_BY_TOKEN, [token]);
    } catch (error) {
      console.warn('⚠️  PostgreSQL logoutUserSession failed:', error);
    } finally {
      if (client) client.release();
    }
  }

  async resolveLatestUserSessionToken(token: string): Promise<{ email: string; displayName: string } | null> {
    if (!this.enabled || !this.pool || !token) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query<{ email: string; display_name: string }>(queries.RESOLVE_LATEST_USER_SESSION_TOKEN, [token]);
      const row = result.rows[0];
      if (!row) return null;
      return { email: row.email, displayName: row.display_name || row.email };
    } catch (error) {
      console.warn('⚠️  PostgreSQL resolveLatestUserSessionToken failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }

  async validateLatestUserSessionToken(token: string): Promise<{ email: string; displayName: string } | null> {
    if (!this.enabled || !this.pool || !token) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query<{ email: string; display_name: string }>(queries.VALIDATE_LATEST_USER_SESSION_TOKEN, [token]);
      const row = result.rows[0];
      if (!row) return null;
      return { email: row.email, displayName: row.display_name || row.email };
    } catch (error) {
      console.warn('⚠️  PostgreSQL validateLatestUserSessionToken failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }
  async createOrGetApiKey(email: string, displayName: string): Promise<string | null> {
    if (!this.enabled || !this.pool) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      // Return existing key if present
      const existing = await client.query<{ api_key: string }>(queries.GET_API_KEY_BY_EMAIL, [email.toLowerCase()]);
      if (existing.rows[0]) return existing.rows[0].api_key;
      // Generate new permanent API key: sk-<64 hex chars>
      const { randomBytes } = await import('crypto');
      const apiKey = 'sk-' + randomBytes(32).toString('hex');
      const result = await client.query<{ api_key: string }>(queries.UPSERT_API_KEY, [email.toLowerCase(), displayName, apiKey]);
      return result.rows[0]?.api_key ?? apiKey;
    } catch (error) {
      console.warn('\u26a0\ufe0f  PostgreSQL createOrGetApiKey failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }

  async resolveApiKey(token: string): Promise<string | null> {
    if (!this.enabled || !this.pool) return null;
    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query<{ email: string }>(queries.RESOLVE_API_KEY, [token]);
      return result.rows[0]?.email ?? null;
    } catch (error) {
      console.warn('\u26a0\ufe0f  PostgreSQL resolveApiKey failed:', error);
      return null;
    } finally {
      if (client) client.release();
    }
  }
  /**
   * Insert validation report into database
   * Enhanced error handling and metrics following mcp-create-projects patterns
   * 
   * @returns UUID of inserted record if successful, null otherwise
   */
  async insertReport(params: {
    timestamp: string;
    user: string;
    project: string;
    mcpName: string;
    analysisType?: string;
    report: Record<string, any>;
  }): Promise<string | null> {
    if (!this.enabled || !this.pool) {
      console.log('⚠️  Database not available for report insertion');
      return null;
    }

    let client: PoolClient | null = null;
    const startTime = Date.now();

    try {
      // Validate timestamp format
      const ts = new Date(params.timestamp);
      if (isNaN(ts.getTime())) {
        throw new Error(`Invalid timestamp format: ${params.timestamp}`);
      }

      // Prepare report with metadata (following reference patterns)
      const reportWithMeta = {
        ...params.report,
        analysis_type: params.analysisType || 'unknown', // Store analysis_type inside report JSON
        _metadata: {
          inserted_at: new Date().toISOString(),
          mcp_name: params.mcpName,
          user: params.user,
          project: params.project,
        }
      };

      client = await this.pool.connect();
      const result = await client.query(
        queries.INSERT_REPORT,
        [ts, params.user, params.project, params.mcpName, JSON.stringify(reportWithMeta)],
      );

      const duration = Date.now() - startTime;
      const recordId = result.rows.length > 0 ? result.rows[0].id : null;

      if (recordId) {
        console.log(`✅ Report inserted successfully (${duration}ms, ID: ${recordId.toString().substring(0, 8)}...)`);
        return recordId as string;
      } else {
        console.error('⚠️  Insert query succeeded but no ID returned');
        return null;
      }

    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`⚠️  Failed to insert report (${duration}ms):`, error);
      return null;
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  /**
   * Check if PostgreSQL is enabled and connected
   */
  isEnabled(): boolean {
    return this.enabled && this.pool !== null;
  }

  /**
   * Get connection pool stats for monitoring
   */
  getPoolStats(): {
    totalConnections: number;
    idleConnections: number;
    waitingConnections: number;
    enabled: boolean;
  } | null {
    if (!this.pool) return null;
    return {
      totalConnections: this.pool.totalCount,
      idleConnections: this.pool.idleCount,
      waitingConnections: this.pool.waitingCount,
      enabled: this.enabled,
    };
  }

  /**
   * Execute a health check query to verify connection
   */
  async healthCheck(): Promise<boolean> {
    if (!this.enabled || !this.pool) {
      return false;
    }

    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query('SELECT 1');
      return true;
    } catch (error) {
      console.error('Database health check failed:', error);
      return false;
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  /**
   * Get connection pool for custom queries (use with caution)
   */
  getPool(): Pool | null {
    return this.pool;
  }
}
