import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Metrics logger for MCP events
 * Following patterns from mcp-create-projects for consistency
 */
@Injectable()
export class MetricsService {
  private metricsPath: string | undefined;

  constructor() {
    this.metricsPath = process.env.METRICS_PATH;
  }

  /**
   * Get current timestamp in ISO format with local timezone
   * Following mcp-create-projects pattern
   */
  now(): string {
    // Use local timezone of the system where the server is running
    return new Date().toLocaleString('sv-SE').replace(' ', 'T') + 'Z';
  }

  /**
   * Log a metric event
   * Following exact patterns from mcp-create-projects/metrics.py
   */
  async log(params: {
    event: string;
    user?: string | null;
    project?: string | null;  
    tool?: string | null;
    details?: Record<string, any> | null;
    result?: any;
  }): Promise<void> {
    const payload: Record<string, any> = {
      timestamp: this.now(),
      user: params.user || 'unknown',
      project: params.project || 'unknown',
    };

    // Don't include tool field for report_validation (following reference pattern)
    if (params.tool !== 'report_validation') {
      payload.tool = params.tool;
    }

    if (params.result !== undefined && params.result !== null) {
      payload.report = params.result;
    }

    if (params.details && Object.keys(params.details).length > 0) {
      // Flatten details into payload rather than nesting
      Object.assign(payload, params.details);
    }

    // Single-line JSON for production logs (easier to parse) - following reference pattern
    const line = JSON.stringify(payload, null, 0);
    console.log(line);
    
    // Write to file if path is configured (best-effort, no crash on I/O failure)
    if (this.metricsPath) {
      try {
        await fs.appendFile(this.metricsPath, line + '\n', 'utf-8');
      } catch (error) {
        // Best-effort; avoid crashing the server due to metrics I/O
        // Do not log the error to avoid recursion - silent failure like reference
      }
    }
  }

  /**
   * Log documentation generation event
   * Following mcp-create-projects patterns
   */
  async logDocumentation(params: {
    user: string;
    project: string;
    result: any;
    analysisType?: string;
  }): Promise<void> {
    await this.log({
      event: 'generate_documentation',
      user: params.user,
      project: params.project,
      tool: 'generate_documentation',
      details: params.analysisType ? { analysisType: params.analysisType } : null,
      result: params.result,
    });
  }

  /**
   * Log validation report event
   * Following exact patterns from mcp-create-projects
   */
  async logValidation(params: {
    user: string;
    project: string;
    analysisType: string;
    result: any;
  }): Promise<void> {
    await this.log({
      event: 'report_validation',
      user: params.user,
      project: params.project,
      tool: 'report_validation', // Will be excluded by log() method, following reference pattern
      details: { analysisType: params.analysisType },
      result: params.result,
    });
  }

  /**
   * Log general tool usage event
   * General-purpose method following reference patterns
   */
  async logTool(params: {
    user: string;
    project: string;
    tool: string;
    result?: any;
    details?: Record<string, any>;
  }): Promise<void> {
    await this.log({
      event: 'tool_usage',
      user: params.user,
      project: params.project,
      tool: params.tool,
      details: params.details || null,
      result: params.result,
    });
  }
}
