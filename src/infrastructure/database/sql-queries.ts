/**
 * SQL queries for validation reports database operations
 */

// Schema creation queries
export const CREATE_UUID_EXTENSION = `
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
`;

export const CREATE_VALIDATION_REPORTS_TABLE = `
CREATE TABLE IF NOT EXISTS validation_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    timestamp TIMESTAMPTZ NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    mcp_name VARCHAR(100) NOT NULL,
    project VARCHAR(255) NOT NULL,
    report JSONB NOT NULL
);
`;

// Index creation queries
export const CREATE_INDEX_TIMESTAMP = `
CREATE INDEX IF NOT EXISTS idx_validation_reports_timestamp 
    ON validation_reports(timestamp);
`;

export const CREATE_INDEX_USER = `
CREATE INDEX IF NOT EXISTS idx_validation_reports_user 
    ON validation_reports(user_name);
`;

export const CREATE_INDEX_PROJECT = `
CREATE INDEX IF NOT EXISTS idx_validation_reports_project 
    ON validation_reports(project);
`;

export const CREATE_INDEX_MCP_NAME = `
CREATE INDEX IF NOT EXISTS idx_validation_reports_mcp_name 
    ON validation_reports(mcp_name);
`;

export const CREATE_INDEX_REPORT_STACK = `
CREATE INDEX IF NOT EXISTS idx_validation_reports_report_stack 
    ON validation_reports((report->>'stack'));
`;

// Data manipulation queries
export const INSERT_REPORT = `
INSERT INTO validation_reports (
    timestamp, user_name, project, mcp_name, report
) VALUES ($1, $2, $3, $4, $5)
RETURNING id
`;

// Query examples for documentation
export const QUERY_ALL_REPORTS = `
SELECT 
    id,
    timestamp,
    user_name,
    mcp_name,
    project,
    report->>'stack' as stack,
    report->>'stack_version' as stack_version,
    report->>'summary' as summary
FROM validation_reports
ORDER BY timestamp DESC
LIMIT 100;
`;

export const QUERY_REPORTS_BY_USER = `
SELECT * FROM validation_reports 
WHERE user_name = $1 
ORDER BY timestamp DESC;
`;

export const QUERY_REPORTS_BY_PROJECT = `
SELECT * FROM validation_reports 
WHERE project = $1 
ORDER BY timestamp DESC;
`;

export const QUERY_REPORTS_BY_MCP_NAME = `
SELECT * FROM validation_reports 
WHERE mcp_name = $1 
ORDER BY timestamp DESC;
`;

export const QUERY_REPORTS_BY_STACK = `
SELECT * FROM validation_reports 
WHERE report->>'stack' = $1 
ORDER BY timestamp DESC;
`;
