import { ComponentMetadataDto } from '../dtos/DocumentationDtos.js';

/**
 * Service interface for component analysis and detection
 * (Interface Segregation Principle - specific interface)
 */
export interface IComponentAnalyzerService {
  /**
   * Detect component type from its structure and dependencies
   */
  detectComponentType(componentPath: string): Promise<string>;

  /**
   * Extract metadata from component source code
   */
  extractMetadata(componentPath: string): Promise<ComponentMetadataDto>;

  /**
   * Generate component documentation
   */
  generateComponentDocumentation(
    componentPath: string,
    componentType: string,
    outputBasePath: string,
  ): Promise<void>;

  /**
   * Validate component structure
   */
  validateComponent(componentPath: string): Promise<{ valid: boolean; errors: string[] }>;
}
