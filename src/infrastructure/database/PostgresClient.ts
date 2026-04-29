import { Injectable } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import * as queries from './sql-queries.js';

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
  private connected: boolean = false;
  private connectionAttempts: number = 0;
  private maxConnectionAttempts: number = 3;

  constructor() {
    this.dsn = process.env.POSTGRES_DSN;
    this.enabled = Boolean(this.dsn);
  }

  /**
   * Initialize connection pool and ensure schema exists
   * Following async patterns from mcp-create-projects reference
   */
  async connect(): Promise<void> {
    if (!this.enabled || !this.dsn) {
      console.log('⚠️  PostgreSQL not configured (POSTGRES_DSN not set)');
      return;
    }

    // If already connected, don't retry
    if (this.connected && this.pool) {
      return;
    }

    while (this.connectionAttempts < this.maxConnectionAttempts && !this.connected) {
      try {
        this.connectionAttempts++;
        console.log(`🔌 Attempting PostgreSQL connection (${this.connectionAttempts}/${this.maxConnectionAttempts})`);

        this.pool = new Pool({
          connectionString: this.dsn,
          min: 2,
          max: 10,
          connectionTimeoutMillis: 15000,
          idleTimeoutMillis: 60000,
          statement_timeout: 30000,
          query_timeout: 30000,
        });

        // Prevent unhandled 'error' events from crashing the process when
        // an idle client loses its connection (e.g. ECONNRESET / network blip).
        this.pool.on('error', (err) => {
          console.error('⚠️  pg pool idle client error (non-fatal):', err.message);
          this.connected = false;
        });

        // Test connection with timeout
        const client = await this.pool.connect();
        try {
          await client.query('SELECT 1');
          console.log('✅ PostgreSQL connection test successful');
          this.connected = true;
        } finally {
          client.release();
        }

        await this.ensureSchema();
        console.log(`✅ PostgreSQL connected and schema ready (pool: min=2, max=10)`);
        return;

      } catch (error) {
        console.error(`⚠️  PostgreSQL connection attempt ${this.connectionAttempts} failed:`, error);
        
        if (this.pool) {
          try {
            await this.pool.end();
          } catch (closeError) {
            console.error('Error closing failed pool:', closeError);
          }
          this.pool = null;
        }

        if (this.connectionAttempts >= this.maxConnectionAttempts) {
          console.error('⚠️  All PostgreSQL connection attempts failed. Database operations disabled.');
          this.enabled = false;
          this.connected = false;
          return;
        }

        // Wait before next attempt (exponential backoff)
        const waitTime = Math.min(1000 * Math.pow(2, this.connectionAttempts - 1), 10000);
        console.log(`⏳ Waiting ${waitTime}ms before next connection attempt...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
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
        this.connected = false;
        this.connectionAttempts = 0;
        console.log('PostgreSQL connection closed');
      } catch (error) {
        console.error('Error closing PostgreSQL connection:', error);
      }
    }
  }

  /**
   * Ensure database schema exists (tables, indexes, extensions)
   * Enhanced error handling and detailed logging
   */
  private async ensureSchema(): Promise<void> {
    if (!this.pool) {
      throw new Error('Pool not initialized');
    }

    let client: PoolClient | null = null;
    try {
      console.log('🏗️  Setting up database schema...');
      client = await this.pool.connect();

      // Execute schema setup statements with individual error handling
      const schemaSteps = [
        { name: 'UUID Extension', query: queries.CREATE_UUID_EXTENSION },
        { name: 'validation_reports table', query: queries.CREATE_VALIDATION_REPORTS_TABLE },
        { name: 'timestamp index', query: queries.CREATE_INDEX_TIMESTAMP },
        { name: 'user index', query: queries.CREATE_INDEX_USER },
        { name: 'project index', query: queries.CREATE_INDEX_PROJECT },
        { name: 'mcp_name index', query: queries.CREATE_INDEX_MCP_NAME },
        { name: 'report stack index', query: queries.CREATE_INDEX_REPORT_STACK },
        { name: 'analysis type index', query: queries.CREATE_INDEX_ANALYSIS_TYPE },
        { name: 'mcp_sessions table', query: queries.CREATE_SESSIONS_TABLE },
        { name: 'mcp_user_sessions table', query: queries.CREATE_USER_SESSIONS_TABLE },
        { name: 'user sessions validated column', query: queries.ALTER_USER_SESSIONS_ADD_VALIDATED },
        { name: 'user sessions email index', query: queries.CREATE_INDEX_USER_SESSIONS_EMAIL },
        { name: 'user sessions token index', query: queries.CREATE_INDEX_USER_SESSIONS_TOKEN },
        { name: 'mcp_api_keys table', query: queries.CREATE_API_KEYS_TABLE },
        { name: 'api keys email index', query: queries.CREATE_INDEX_API_KEYS_EMAIL },
        { name: 'api keys key index', query: queries.CREATE_INDEX_API_KEYS_KEY },
      ];

      for (const step of schemaSteps) {
        try {
          await client.query(step.query);
          console.log(`  ✅ ${step.name} ready`);
        } catch (error) {
          console.error(`  ⚠️  Failed to setup ${step.name}:`, error);
          // Continue with other steps even if one fails
        }
      }

      console.log('✅ Database schema setup completed');
    } catch (error) {
      console.error('⚠️  PostgreSQL schema setup failed:', error);
      throw error;
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  /**
   * Persist authenticated user session to PostgreSQL.
   * Called after a successful Azure AD login.
   */
  async storeSession(email: string, displayName: string): Promise<void> {
    if (!this.enabled || !this.pool || !this.connected) return;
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
    if (!this.enabled || !this.pool || !this.connected) return null;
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
    if (!this.enabled || !this.pool || !this.connected) return null;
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
    if (!this.enabled || !this.pool || !this.connected) return null;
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
    if (!this.enabled || !this.pool || !this.connected) return;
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
    if (!this.enabled || !this.pool || !this.connected || !token) return null;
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
    if (!this.enabled || !this.pool || !this.connected || !token) return null;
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
    if (!this.enabled || !this.pool || !this.connected) return null;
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
    if (!this.enabled || !this.pool || !this.connected) return null;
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
    if (!this.enabled || !this.pool || !this.connected) {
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
      
      // Try to reconnect if it's a connection error
      if (this.isConnectionError(error as Error)) {
        console.log('🔄 Connection error detected, marking for reconnection');
        this.connected = false;
      }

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
    return this.enabled && this.connected && this.pool !== null;
  }

  /**
   * Check if error is a connection-related error that requires reconnection
   */
  private isConnectionError(error: Error): boolean {
    const connectionErrorCodes = [
      'ECONNREFUSED',
      'ENOTFOUND', 
      'ECONNRESET',
      'ETIMEDOUT',
      'EHOSTUNREACH'
    ];

    return connectionErrorCodes.some(code => error.message.includes(code)) ||
           error.message.includes('Connection terminated') ||
           error.message.includes('server closed the connection');
  }

  /**
   * Get connection pool stats for monitoring
   */
  getPoolStats(): {
    totalConnections: number;
    idleConnections: number;
    waitingConnections: number;
    connected: boolean;
    enabled: boolean;
  } | null {
    if (!this.pool) {
      return null;
    }

    return {
      totalConnections: this.pool.totalCount,
      idleConnections: this.pool.idleCount,
      waitingConnections: this.pool.waitingCount,
      connected: this.connected,
      enabled: this.enabled,
    };
  }

  /**
   * Execute a health check query to verify connection
   */
  async healthCheck(): Promise<boolean> {
    if (!this.enabled || !this.pool || !this.connected) {
      return false;
    }

    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();
      await client.query('SELECT 1');
      return true;
    } catch (error) {
      console.error('Database health check failed:', error);
      if (this.isConnectionError(error as Error)) {
        this.connected = false;
      }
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
