import { Injectable } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import * as queries from './sql-queries.js';

/**
 * PostgreSQL client for validation reports
 * Handles database connection, schema creation, and report persistence
 */
@Injectable()
export class PostgresClient {
  private pool: Pool | null = null;
  private dsn: string | undefined;
  private enabled: boolean;

  constructor() {
    this.dsn = process.env.POSTGRES_DSN;
    this.enabled = Boolean(this.dsn);
  }

  /**
   * Initialize connection pool and ensure schema exists
   */
  async connect(): Promise<void> {
    if (!this.enabled || !this.dsn) {
      console.log('⚠️  PostgreSQL not configured (POSTGRES_DSN not set)');
      return;
    }

    try {
      this.pool = new Pool({
        connectionString: this.dsn,
        min: 1,
        max: 5,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
      });

      // Test connection
      const client = await this.pool.connect();
      client.release();

      await this.ensureSchema();
      console.log('✅ PostgreSQL connected and schema ready');
    } catch (error) {
      console.error('⚠️  PostgreSQL connection failed:', error);
      this.enabled = false;
      this.pool = null;
    }
  }

  /**
   * Close connection pool
   */
  async close(): Promise<void> {
    if (this.pool) {
      try {
        await this.pool.end();
        console.log('PostgreSQL connection closed');
      } catch (error) {
        console.error('Error closing PostgreSQL connection:', error);
      }
    }
  }

  /**
   * Ensure database schema exists (tables, indexes, extensions)
   */
  private async ensureSchema(): Promise<void> {
    if (!this.pool) {
      return;
    }

    let client: PoolClient | null = null;
    try {
      client = await this.pool.connect();

      // Execute schema setup statements individually for reliability
      await client.query(queries.CREATE_UUID_EXTENSION);
      await client.query(queries.CREATE_VALIDATION_REPORTS_TABLE);
      await client.query(queries.CREATE_INDEX_TIMESTAMP);
      await client.query(queries.CREATE_INDEX_USER);
      await client.query(queries.CREATE_INDEX_PROJECT);
      await client.query(queries.CREATE_INDEX_MCP_NAME);
      await client.query(queries.CREATE_INDEX_REPORT_STACK);

      console.log('✅ Database schema verified/created');
    } catch (error) {
      console.error('⚠️  PostgreSQL schema creation failed:', error);
      throw error;
    } finally {
      if (client) {
        client.release();
      }
    }
  }

  /**
   * Insert validation report into database
   * 
   * @returns UUID of inserted record if successful, null otherwise
   */
  async insertReport(params: {
    timestamp: string;
    user: string;
    project: string;
    mcpName: string;
    report: Record<string, any>;
  }): Promise<string | null> {
    if (!this.enabled || !this.pool) {
      return null;
    }

    let client: PoolClient | null = null;
    try {
      // Parse timestamp
      const ts = new Date(params.timestamp);

      // Convert report to JSON
      const reportJson = JSON.stringify(params.report);

      client = await this.pool.connect();
      const result = await client.query(
        queries.INSERT_REPORT,
        [ts, params.user, params.project, params.mcpName, reportJson],
      );

      if (result.rows.length > 0) {
        return result.rows[0].id as string;
      }

      return null;
    } catch (error) {
      console.error('⚠️  Failed to insert report:', error);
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
   * Get connection pool for custom queries (use with caution)
   */
  getPool(): Pool | null {
    return this.pool;
  }
}
