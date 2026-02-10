import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Metrics logger for MCP events
 * Logs metrics to console and optionally to file
 */
@Injectable()
export class MetricsService {
  private metricsPath: string | undefined;

  constructor() {
    this.metricsPath = process.env.METRICS_PATH;
  }

  /**
   * Get current timestamp in ISO format with timezone
   */
  now(): string {
    return new Date().toISOString();
  }

  /**
   * Log a metric event
   */
  async log(params: {
    event: string;
    user?: string;
    project?: string;
    tool?: string;
    details?: Record<string, any>;
    result?: any;
  }): Promise<void> {
    const payload: Record<string, any> = {
      timestamp: this.now(),
      user: params.user || 'unknown',
      project: params.project || 'unknown',
    };

    // Don't include tool field for report_validation
    if (params.tool !== 'report_validation') {
      payload.tool = params.tool;
    }

    if (params.result !== undefined) {
      payload.report = params.result;
    }

    if (params.details) {
      payload.details = params.details;
    }

    // Single-line JSON for production logs (easier to parse)
    const line = JSON.stringify(payload, null, 0);
    console.log(line);

    // Write to file if path is configured (best-effort)
    if (this.metricsPath) {
      try {
        await fs.appendFile(this.metricsPath, line + '\n', 'utf-8');
      } catch (error) {
        // Best-effort; avoid crashing the server due to metrics I/O
        console.error('⚠️  Failed to write metrics to file:', error);
      }
    }
  }

  /**
   * Log documentation generation event
   */
  async logDocumentation(params: {
    user: string;
    project: string;
    result: any;
  }): Promise<void> {
    await this.log({
      event: 'generate_documentation',
      user: params.user,
      project: params.project,
      tool: 'generate_documentation',
      result: params.result,
    });
  }

  /**
   * Log validation report event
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
      tool: 'report_validation',
      details: { analysisType: params.analysisType },
      result: params.result,
    });
  }
}
