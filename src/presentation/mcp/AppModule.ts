import { Module } from '@nestjs/common';
import { GenerateDocumentationUseCase } from '../../application/use-cases/GenerateDocumentationUseCase.js';
import { FileService } from '../../infrastructure/services/FileService.js';
import { ComponentAnalyzerService } from '../../infrastructure/services/ComponentAnalyzerService.js';
import { QualityAnalyzerService } from '../../infrastructure/services/QualityAnalyzerService.js';
import { MkDocsService } from '../../infrastructure/services/MkDocsService.js';
import { DiagramGeneratorService } from '../../infrastructure/services/DiagramGeneratorService.js';
import { RulesLoaderService } from '../../infrastructure/services/RulesLoaderService.js';
import { MetricsService } from '../../infrastructure/services/MetricsService.js';
import { UserDetectionService } from '../../infrastructure/services/UserDetectionService.js';
import { PostgresClient } from '../../infrastructure/database/PostgresClient.js';
import { AppConfigurationService } from '../../infrastructure/services/AppConfigurationService.js';
import { AzureStorageService } from '../../infrastructure/services/AzureStorageService.js';
import { MkDocsBuildService } from '../../infrastructure/services/MkDocsBuildService.js';

/**
 * NestJS module for dependency injection
 * Wires up all dependencies following Dependency Inversion Principle
 */
@Module({
  providers: [
    // Use cases
    GenerateDocumentationUseCase,

    // Services (infrastructure implementations)
    {
      provide: 'IFileService',
      useClass: FileService,
    },
    {
      provide: 'IComponentAnalyzerService',
      useClass: ComponentAnalyzerService,
    },
    {
      provide: 'IQualityAnalyzerService',
      useClass: QualityAnalyzerService,
    },
    {
      provide: 'IMkDocsService',
      useClass: MkDocsService,
    },
    {
      provide: 'IDiagramGeneratorService',
      useClass: DiagramGeneratorService,
    },

    // Additional services
    FileService,
    RulesLoaderService,
    ComponentAnalyzerService,
    QualityAnalyzerService,
    MkDocsService,
    DiagramGeneratorService,
    MetricsService,
    UserDetectionService,
    PostgresClient,
    AppConfigurationService,
    AzureStorageService,
    MkDocsBuildService,
  ],
  exports: [
    GenerateDocumentationUseCase,
    FileService,
    RulesLoaderService,
    MetricsService,
    UserDetectionService,
    PostgresClient,
    AppConfigurationService,
    AzureStorageService,
    MkDocsBuildService,
  ],
})
export class AppModule {}
