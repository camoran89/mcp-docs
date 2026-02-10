/**
 * Service interface for diagram generation
 */
export interface IDiagramGeneratorService {
  /**
   * Generate architecture diagrams from metadata
   */
  generateArchitectureDiagrams(
    metadataFiles: string[],
    outputPath: string,
  ): Promise<void>;

  /**
   * Generate component-specific diagrams
   */
  generateComponentDiagram(
    metadataPath: string,
    outputPath: string,
  ): Promise<void>;

  /**
   * Generate context diagram for the solution
   */
  generateContextDiagram(
    metadataFiles: string[],
    outputPath: string,
  ): Promise<void>;
}
