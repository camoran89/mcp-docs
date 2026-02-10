/**
 * DTO for documentation generation input
 */
export interface GenerateDocumentationInput {
  projectPath: string;
  componentPaths?: string[];
  projectName?: string;
  siteName?: string;
  generateQualityAnalysis?: boolean;
  skipComponentDocumentation?: boolean;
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
