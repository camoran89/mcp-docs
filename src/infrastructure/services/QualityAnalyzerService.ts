import { Injectable, Inject } from '@nestjs/common';
import { IQualityAnalyzerService } from '../../application/ports/IQualityAnalyzerService.js';
import { QualityAttributeRatingDto } from '../../application/dtos/DocumentationDtos.js';
import { IFileService } from '../../application/ports/IFileService.js';
import * as path from 'path';

/**
 * Quality analyzer service implementation
 * Analyzes quality attributes based on component metadata
 */
@Injectable()
export class QualityAnalyzerService implements IQualityAnalyzerService {
  private readonly defaultAttributes = [
    'Experiencia de usuario',
    'Resiliencia',
    'Desempeño',
    'Consistencia',
    'Interoperabilidad',
    'Modificabilidad',
    'Seguridad',
    'Disponibilidad',
    'Escalabilidad',
    'Portabilidad',
  ];

  constructor(@Inject('IFileService') private readonly fileService: IFileService) {}

  /**
   * Analyze quality attributes for all components
   */
  async analyzeQualityAttributes(
    metadataFiles: string[],
    priorityFilePath?: string,
  ): Promise<QualityAttributeRatingDto[]> {
    // Load priority attributes if file exists
    const attributes = priorityFilePath
      ? await this.loadPriorityAttributes(priorityFilePath)
      : this.defaultAttributes;

    // Load all metadata files
    const metadataList = await Promise.all(
      metadataFiles.map((file) => this.fileService.readJson<any>(file)),
    );

    // Analyze each attribute
    const ratings: QualityAttributeRatingDto[] = [];

    for (const attribute of attributes) {
      const rating = await this.analyzeAttribute(attribute, metadataList);
      ratings.push(rating);
    }

    return ratings;
  }

  /**
   * Load priority attributes from file
   */
  private async loadPriorityAttributes(filePath: string): Promise<string[]> {
    try {
      const content = await this.fileService.readFile(filePath);
      const attributes: string[] = [];

      // Parse markdown file to extract attributes
      const lines = content.split('\n');
      for (const line of lines) {
        // Look for patterns like "1. **Attribute Name**" or "- **Attribute Name**"
        const match = line.match(/^[\d\-\*]+\.\s*\*\*([^*]+)\*\*/);
        if (match) {
          attributes.push(match[1].trim());
        }
      }

      return attributes.length > 0 ? attributes : this.defaultAttributes;
    } catch {
      return this.defaultAttributes;
    }
  }

  /**
   * Analyze a single quality attribute
   */
  private async analyzeAttribute(
    attribute: string,
    metadataList: any[],
  ): Promise<QualityAttributeRatingDto> {
    // This is a simplified analysis
    // In a real implementation, this would be much more sophisticated
    const componentNames = metadataList.map((m) => m.nombre_componente || m.name);
    
    let score = 3; // Default to acceptable
    const improvements: string[] = [];
    
    // Basic heuristics for scoring
    switch (attribute.toLowerCase()) {
      case 'desempeño':
      case 'performance':
        score = this.analyzePerformance(metadataList);
        if (score < 4) {
          improvements.push('Implementar estrategias de caché');
          improvements.push('Optimizar consultas a base de datos');
        }
        break;

      case 'seguridad':
      case 'security':
        score = this.analyzeSecurity(metadataList);
        if (score < 4) {
          improvements.push('Implementar autenticación y autorización robusta');
          improvements.push('Añadir validación de entrada');
        }
        break;

      case 'escalabilidad':
      case 'scalability':
        score = this.analyzeScalability(metadataList);
        if (score < 4) {
          improvements.push('Considerar arquitectura de microservicios');
          improvements.push('Implementar balanceo de carga');
        }
        break;

      default:
        score = 3;
        improvements.push(`Evaluar ${attribute} manualmente`);
    }

    return {
      attribute,
      score,
      justification: `Análisis basado en metadatos de ${metadataList.length} componentes`,
      improvements,
      evaluatedComponents: componentNames,
    };
  }

  /**
   * Analyze performance based on metadata
   */
  private analyzePerformance(metadataList: any[]): number {
    let score = 3;

    for (const metadata of metadataList) {
      const technologies = metadata.tecnologias_clave || metadata.keyTechnologies || [];
      const patterns = metadata.patrones_arquitectonicos_usados || metadata.architecturalPatterns || [];

      // Check for performance-related technologies
      if (technologies.some((t: string) => t.toLowerCase().includes('redis'))) {
        score = Math.min(5, score + 1);
      }
      if (patterns.some((p: string) => p.toLowerCase().includes('cqrs'))) {
        score = Math.min(5, score + 1);
      }
    }

    return score;
  }

  /**
   * Analyze security based on metadata
   */
  private analyzeSecurity(metadataList: any[]): number {
    let score = 3;

    for (const metadata of metadataList) {
      const technologies = metadata.tecnologias_clave || metadata.keyTechnologies || [];
      
      // Check for security-related technologies
      if (technologies.some((t: string) => 
        t.toLowerCase().includes('passport') || 
        t.toLowerCase().includes('jwt') ||
        t.toLowerCase().includes('auth')
      )) {
        score = Math.min(5, score + 1);
      }
    }

    return score;
  }

  /**
   * Analyze scalability based on metadata
   */
  private analyzeScalability(metadataList: any[]): number {
    let score = 3;

    for (const metadata of metadataList) {
      const patterns = metadata.patrones_arquitectonicos_usados || metadata.architecturalPatterns || [];
      
      // Check for scalability patterns
      if (patterns.some((p: string) => 
        p.toLowerCase().includes('microservice') || 
        p.toLowerCase().includes('queue') ||
        p.toLowerCase().includes('event')
      )) {
        score = Math.min(5, score + 1);
      }
    }

    return score;
  }

  /**
   * Generate quality report
   */
  async generateQualityReport(
    ratings: QualityAttributeRatingDto[],
    outputPath: string,
  ): Promise<void> {
    // Generate summary for index.md
    const summaryContent = this.generateSummaryTable(ratings);
    const indexPath = path.join(outputPath, 'index.md');
    
    // Append to index.md if exists, create if not
    const indexExists = await this.fileService.exists(indexPath);
    if (indexExists) {
      const existing = await this.fileService.readFile(indexPath);
      await this.fileService.writeFile(
        indexPath,
        existing + '\n\n' + summaryContent,
      );
    } else {
      await this.fileService.writeFile(indexPath, summaryContent);
    }

    // Generate detailed analysis
    const detailedContent = this.generateDetailedAnalysis(ratings);
    const analysisPath = path.join(outputPath, 'quality-attributes-analysis.md');
    await this.fileService.writeFile(analysisPath, detailedContent);
  }

  /**
   * Generate summary table for index.md
   */
  private generateSummaryTable(ratings: QualityAttributeRatingDto[]): string {
    let content = '## Estado de Salud de los Atributos de Calidad\n\n';
    content += '| Atributo de Calidad | Calificación | Estado |\n';
    content += '|---------------------|--------------|--------|\n';

    for (const rating of ratings) {
      const status = this.getStatusEmoji(rating.score);
      content += `| ${rating.attribute} | ${rating.score}/5 | ${status} |\n`;
    }

    content += '\n[Ver análisis detallado →](./quality-attributes-analysis.md)\n';

    return content;
  }

  /**
   * Generate detailed analysis
   */
  private generateDetailedAnalysis(ratings: QualityAttributeRatingDto[]): string {
    let content = '# Análisis Detallado de Atributos de Calidad\n\n';
    content += '> ⚠️ **Nota**: Este análisis es generado automáticamente basado en metadata de componentes.\n';
    content += '> Debe ser revisado y validado por el equipo técnico.\n\n';

    for (const rating of ratings) {
      content += `## ${rating.attribute}\n\n`;
      content += `**Calificación**: ${rating.score}/5\n\n`;
      content += `**Justificación**: ${rating.justification}\n\n`;
      
      if (rating.improvements.length > 0) {
        content += '**Áreas de Mejora**:\n\n';
        for (const improvement of rating.improvements) {
          content += `- ${improvement}\n`;
        }
        content += '\n';
      }

      content += `**Componentes Evaluados**: ${rating.evaluatedComponents.join(', ')}\n\n`;
      content += '---\n\n';
    }

    return content;
  }

  /**
   * Get status emoji based on score
   */
  private getStatusEmoji(score: number): string {
    if (score >= 4) return '✅ Bueno';
    if (score >= 3) return '⚠️ Aceptable';
    return '❌ Necesita Mejora';
  }
}
