/**
 * Service interface for MkDocs operations
 */
export interface IMkDocsService {
  /**
   * Generate MkDocs configuration file
   */
  generateConfig(
    projectPath: string,
    projectName: string,
    siteName: string,
  ): Promise<void>;

  /**
   * Build MkDocs site
   */
  build(projectPath: string): Promise<void>;

  /**
   * Serve MkDocs site locally
   */
  serve(projectPath: string, port?: number): Promise<void>;

  /**
   * Validate MkDocs configuration
   */
  validateConfig(projectPath: string): Promise<{ valid: boolean; errors: string[] }>;
}
