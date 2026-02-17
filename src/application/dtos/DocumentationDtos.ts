/**
 * DTO for documentation generation input
 */
export interface GenerateDocumentationInput {
  outputPath: string; // Where to create documentation (can be relative or absolute)
  projectName: string; // Required - for vars-azure-pipeline.yml
  siteName: string; // Required - for Knowledge Center URL
  workspacePath?: string; // Optional - defaults to current workspace
  componentPaths?: string[];
  generateQualityAnalysis?: boolean;
  skipComponentDocumentation?: boolean;
}

/**
 * DTO for a generated file (path + content)
 */
export interface GeneratedFileDto {
  relativePath: string; // Relative path within output folder (e.g., "docs/index.md")
  content: string; // File content
}

/**
 * DTO for documentation generation output
 */
export interface GenerateDocumentationOutput {
  success: boolean;
  message: string;
  documentationPath: string;
  componentsProcessed: number;
  errors: string[];
  warnings: string[];
  reportId?: string;
  generatedFiles?: GeneratedFileDto[]; // Files to create (for remote MCP mode)
}

/**
 * DTO for component metadata
 */
export interface ComponentMetadataDto {
  name: string;
  type: string;
  primaryResponsibility: string;
  architecturalPatterns: string[];
  keyTechnologies: string[];
  externalConfigurations: {
    databases?: string[];
    queues?: string[];
    consumedApis?: string[];
    exposedApis?: string[];
    [key: string]: string[] | undefined;
  };
  version?: string;
}

/**
 * DTO for quality attribute rating
 */
export interface QualityAttributeRatingDto {
  attribute: string;
  score: number;
  justification: string;
  improvements: string[];
  evaluatedComponents: string[];
}

/**
 * DTO for project configuration
 */
export interface ProjectConfigurationDto {
  projectName: string;
  siteName: string;
  storage: string;
  azureSubscription: string;
}
