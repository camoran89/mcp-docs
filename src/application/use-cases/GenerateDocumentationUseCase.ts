import { Injectable, Inject } from '@nestjs/common';
import {
  GenerateDocumentationInput,
  GenerateDocumentationOutput,
  ProjectConfigurationDto,
} from '../dtos/DocumentationDtos.js';
import { IFileService } from '../ports/IFileService.js';
import { IComponentAnalyzerService } from '../ports/IComponentAnalyzerService.js';
import { IQualityAnalyzerService } from '../ports/IQualityAnalyzerService.js';
import { IMkDocsService } from '../ports/IMkDocsService.js';
import { IDiagramGeneratorService } from '../ports/IDiagramGeneratorService.js';
import { FilePath } from '../../domain/value-objects/FilePath.js';
import { Documentation } from '../../domain/entities/Documentation.js';
import {
  DocumentationGenerationException,
  InvalidConfigurationException,
} from '../../domain/exceptions/DomainExceptions.js';
import { MetricsService } from '../../infrastructure/services/MetricsService.js';
import { UserDetectionService } from '../../infrastructure/services/UserDetectionService.js';
import { PostgresClient } from '../../infrastructure/database/PostgresClient.js';

/**
 * Main use case for generating complete documentation
 * Orchestrates all the documentation generation process
 * Follows Single Responsibility Principle - only coordinates the process
 */
@Injectable()
export class GenerateDocumentationUseCase {
  constructor(
    @Inject('IFileService') private readonly fileService: IFileService,
    @Inject('IComponentAnalyzerService') private readonly componentAnalyzer: IComponentAnalyzerService,
    @Inject('IQualityAnalyzerService') private readonly qualityAnalyzer: IQualityAnalyzerService,
    @Inject('IMkDocsService') private readonly mkDocsService: IMkDocsService,
    @Inject('IDiagramGeneratorService') private readonly diagramGenerator: IDiagramGeneratorService,
    private readonly metricsService: MetricsService,
    private readonly userDetectionService: UserDetectionService,
    private readonly postgresClient: PostgresClient,
  ) {}

  /**
   * Execute the documentation generation process
   */
  async execute(input: GenerateDocumentationInput): Promise<GenerateDocumentationOutput> {
    const errors: string[] = [];
    const warnings: string[] = [];
    let componentsProcessed = 0;
    const startTime = Date.now();

    // Get current user for metrics and reporting
    const currentUser = this.userDetectionService.getCurrentUser();

    try {
      // Log documentation generation start
      this.metricsService.logDocumentation({
        user: currentUser,
        project: input.projectName || 'unknown',
        result: { event: 'start', projectPath: input.projectPath },
      });

      // Step 1: Validate project path
      const projectPath = FilePath.create(input.projectPath);
      const projectExists = await this.fileService.exists(projectPath.value);
      
      if (!projectExists) {
        throw new DocumentationGenerationException(
          `Project path does not exist: ${projectPath.value}`,
        );
      }

      // Step 2: Verify and load configuration
      const config = await this.verifyProjectConfiguration(projectPath, input);

      // Step 3: Create documentation entity
      const documentation = Documentation.create(
        `doc-${Date.now()}`,
        projectPath,
        config,
      );

      // Step 4: Ensure metadatos_repo folder exists
      const metadataFolder = projectPath.join('metadatos_repo');
      await this.fileService.ensureDirectory(metadataFolder.value);

      // Step 5: Verify metadata files exist
      const metadataFiles = await this.fileService.listFiles(
        metadataFolder.value,
        '*.json',
      );

      if (metadataFiles.length === 0) {
        warnings.push(
          'No metadata files found in metadatos_repo/. ' +
          'Please generate component documentation first or copy metadata files.',
        );
      }

      // Step 6: Generate component documentation (if needed)
      if (!input.skipComponentDocumentation && input.componentPaths) {
        for (const componentPath of input.componentPaths) {
          try {
            const componentType = await this.componentAnalyzer.detectComponentType(
              componentPath,
            );
            await this.componentAnalyzer.generateComponentDocumentation(
              componentPath,
              componentType,
            );
            componentsProcessed++;
            documentation.addComponent(componentPath);
          } catch (error) {
            errors.push(`Failed to process component ${componentPath}: ${error}`);
          }
        }
      }

      // Step 7: Ensure docs folder exists
      const docsFolder = projectPath.join('docs');
      await this.fileService.ensureDirectory(docsFolder.value);

      // Step 8: Generate architecture diagrams
      if (metadataFiles.length > 0) {
        try {
          await this.diagramGenerator.generateArchitectureDiagrams(
            metadataFiles,
            docsFolder.value,
          );
        } catch (error) {
          warnings.push(`Failed to generate diagrams: ${error}`);
        }
      }

      // Step 9: Generate quality analysis (if enabled)
      if (input.generateQualityAnalysis && metadataFiles.length > 0) {
        try {
          const priorityFile = projectPath.join('docs', 'quality-attributes-priority.md');
          const hasPriorityFile = await this.fileService.exists(priorityFile.value);
          
          const ratings = await this.qualityAnalyzer.analyzeQualityAttributes(
            metadataFiles,
            hasPriorityFile ? priorityFile.value : undefined,
          );

          ratings.forEach((rating) => documentation.addQualityRating(rating));

          await this.qualityAnalyzer.generateQualityReport(
            ratings,
            docsFolder.value,
          );
        } catch (error) {
          warnings.push(`Failed to generate quality analysis: ${error}`);
        }
      }

      // Step 10: Generate/update MkDocs configuration
      try {
        await this.mkDocsService.generateConfig(
          projectPath.value,
          config.projectName,
          config.siteName,
        );
      } catch (error) {
        errors.push(`Failed to generate MkDocs configuration: ${error}`);
      }

      // Step 11: Mark documentation as generated
      documentation.markAsGenerated();

      // Step 12: Build result
      const success = errors.length === 0;
      const message = success
        ? 'Documentation generated successfully'
        : 'Documentation generation completed with errors';

      const duration = Date.now() - startTime;

      // Log documentation generation completion
      this.metricsService.logDocumentation({
        user: currentUser,
        project: config.projectName,
        result: {
          event: 'complete',
          componentsProcessed,
          success,
          duration,
          errorCount: errors.length,
          warningCount: warnings.length,
        },
      });

      // Persist report to database if enabled
      let reportId: string | null = null;
      if (this.postgresClient.isEnabled()) {
        try {
          await this.postgresClient.connect();
          reportId = await this.postgresClient.insertReport({
            timestamp: this.metricsService.now(),
            user: currentUser,
            project: config.projectName,
            mcpName: 'docs-mcp',
            analysisType: 'documentation_generation',
            report: {
              analysis_type: 'documentation_generation',
              input: {
                projectPath: input.projectPath,
                projectName: input.projectName,
                siteName: input.siteName,
              },
              output: {
                success,
                message,
                documentationPath: docsFolder.value,
                componentsProcessed,
                duration,
              },
              errors,
              warnings,
              config,
            },
          });
        } catch (dbError) {
          warnings.push(`Failed to persist report to database: ${dbError}`);
        }
      }

      return {
        success,
        message,
        documentationPath: docsFolder.value,
        componentsProcessed,
        errors,
        warnings,
        reportId: reportId || undefined,
      };
    } catch (error) {
      // Log error
      this.metricsService.logDocumentation({
        user: currentUser,
        project: input.projectName || 'unknown',
        result: {
          event: 'error',
          error: String(error),
        },
      });

      if (error instanceof DocumentationGenerationException) {
        throw error;
      }
      throw new DocumentationGenerationException(`Unexpected error: ${error}`);
    }
  }

  /**
   * Verify and load project configuration
   */
  private async verifyProjectConfiguration(
    projectPath: FilePath,
    input: GenerateDocumentationInput,
  ): Promise<ProjectConfigurationDto> {
    const configPath = projectPath.join('pipeline', 'vars-azure-pipeline.yml');
    const configExists = await this.fileService.exists(configPath.value);

    // Try to load existing configuration
    let config: Partial<ProjectConfigurationDto> = {};
    
    if (configExists) {
      try {
        const configContent = await this.fileService.readFile(configPath.value);
        config = this.parseYamlConfig(configContent);
      } catch (error) {
        throw new InvalidConfigurationException(
          `Failed to parse configuration file: ${error}`,
        );
      }
    }

    // Override with input values if provided
    const finalConfig: ProjectConfigurationDto = {
      projectName: input.projectName || config.projectName || '',
      siteName: input.siteName || config.siteName || '',
      storage: config.storage || 'knowledgecentersatrack',
      azureSubscription: config.azureSubscription || 'knowledge-center',
    };

    // Validate required fields
    if (!finalConfig.projectName) {
      throw new InvalidConfigurationException(
        'ProjectName is required. Please provide it in the input or configure vars-azure-pipeline.yml',
      );
    }

    if (!finalConfig.siteName) {
      throw new InvalidConfigurationException(
        'SiteName is required. Please provide it in the input or configure vars-azure-pipeline.yml',
      );
    }

    // Create config file if it doesn't exist
    if (!configExists) {
      await this.fileService.ensureDirectory(projectPath.join('pipeline').value);
      const configContent = this.generateYamlConfig(finalConfig);
      await this.fileService.writeFile(configPath.value, configContent);
    }

    return finalConfig;
  }

  /**
   * Parse YAML configuration (simple parser for vars-azure-pipeline.yml)
   */
  private parseYamlConfig(content: string): Partial<ProjectConfigurationDto> {
    const config: Partial<ProjectConfigurationDto> = {};
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('ProjectName:')) {
        config.projectName = trimmed.split(':')[1]?.trim().replace(/['"]/g, '');
      } else if (trimmed.startsWith('SiteName:')) {
        config.siteName = trimmed.split(':')[1]?.trim().replace(/['"]/g, '');
      } else if (trimmed.startsWith('Storage:')) {
        config.storage = trimmed.split(':')[1]?.trim().replace(/['"]/g, '');
      } else if (trimmed.startsWith('AzureSubscription:')) {
        config.azureSubscription = trimmed.split(':')[1]?.trim().replace(/['"]/g, '');
      }
    }

    return config;
  }

  /**
   * Generate YAML configuration content
   */
  private generateYamlConfig(config: ProjectConfigurationDto): string {
    return `# Azure Pipeline Variables
# Generated by MCP Documentation Generator

variables:
  ProjectName: '${config.projectName}'
  SiteName: '${config.siteName}'
  Storage: '${config.storage}'
  AzureSubscription: '${config.azureSubscription}'
`;
  }
}
