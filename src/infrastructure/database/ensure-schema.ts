import { Pool, PoolClient } from 'pg';
import * as queries from './sql-queries.js';

/**
 * Ensure database schema exists (tables, indexes, extensions).
 * Runs each DDL step individually so a single failure doesn't abort the rest.
 */
export async function ensureSchema(pool: Pool): Promise<void> {
  let client: PoolClient | null = null;
  try {
    console.log('🏗️  Setting up database schema...');
    client = await pool.connect();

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
