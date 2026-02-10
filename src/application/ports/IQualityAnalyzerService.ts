import { QualityAttributeRatingDto } from '../dtos/DocumentationDtos.js';

/**
 * Service interface for quality attribute analysis
 */
export interface IQualityAnalyzerService {
  /**
   * Analyze quality attributes for all components
   */
  analyzeQualityAttributes(
    metadataFiles: string[],
    priorityFilePath?: string,
  ): Promise<QualityAttributeRatingDto[]>;

  /**
   * Generate quality analysis documentation
   */
  generateQualityReport(
    ratings: QualityAttributeRatingDto[],
    outputPath: string,
  ): Promise<void>;
}
