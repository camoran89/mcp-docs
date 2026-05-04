import { Injectable, Inject } from '@nestjs/common';
import * as path from 'path';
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
    const currentUser = await this.userDetectionService.getCurrentUserAsync();

    try {
      // Log documentation generation start
      this.metricsService.logDocumentation({
        user: currentUser,
        project: input.projectName,
        result: { event: 'start', workspacePath: input.workspacePath || process.cwd(), outputPath: input.outputPath },
      });

      // Step 1: Detect workspace path (source code to analyze)
      const workspacePath = FilePath.create(input.workspacePath || process.cwd());
      const workspaceExists = await this.fileService.exists(workspacePath.value);
      
      if (!workspaceExists) {
        throw new DocumentationGenerationException(
          `Workspace path does not exist: ${workspacePath.value}`,
        );
      }

      // Step 2: Resolve output path (where documentation will be created)
      let resolvedOutputPath = input.outputPath;
      if (!path.isAbsolute(resolvedOutputPath)) {
        // If relative, resolve from workspace
        resolvedOutputPath = path.resolve(workspacePath.value, resolvedOutputPath);
      }
      
      // Create subfolder with projectName
      resolvedOutputPath = path.join(resolvedOutputPath, input.projectName);
      
      // Debug logging
      console.error(`[DEBUG] Path resolution:`);
      console.error(`  input.outputPath: ${input.outputPath}`);
      console.error(`  input.projectName: ${input.projectName}`);
      console.error(`  workspacePath.value: ${workspacePath.value}`);
      console.error(`  FINAL resolvedOutputPath: ${resolvedOutputPath}`);
      
      const outputPath = FilePath.create(resolvedOutputPath);
      
      // Create output directory if it doesn't exist
      await this.fileService.ensureDirectory(outputPath.value);

      // Step 3: Create configuration DTO
      const config: ProjectConfigurationDto = {
        projectName: input.projectName,
        siteName: input.siteName,
        storage: 'knowledgecentersatrack',
        azureSubscription: 'knowledge-center',
      };

      // Step 4: Create documentation entity
      const documentation = Documentation.create(
        `doc-${Date.now()}`,
        outputPath, // Documentation lives in output path
        config,
      );

      // Step 5: Copy pipeline folder from template to output path
      await this.copyPipelineTemplate(outputPath, config);

      // Step 6: Create metadatos_repo folder in output path
      const metadataFolder = outputPath.join('metadatos_repo');
      await this.fileService.ensureDirectory(metadataFolder.value);

      // Step 7: Generate base documentation files (always) in output path
      await this.generateBaseDocumentation(outputPath, config);

      // Step 8: Analyze workspace for components (if provided)
      if (!input.skipComponentDocumentation && input.componentPaths) {
        for (const componentPath of input.componentPaths) {
          try {
            // Component paths are relative to workspace
            const fullComponentPath = path.resolve(workspacePath.value, componentPath);
            
            const componentType = await this.componentAnalyzer.detectComponentType(
              fullComponentPath,
            );
            
            // Generate documentation in output path
            await this.componentAnalyzer.generateComponentDocumentation(
              fullComponentPath,
              componentType,
              outputPath.value, // Pass output path for documentation
            );
            componentsProcessed++;
            documentation.addComponent(componentPath);
          } catch (error) {
            errors.push(`Failed to process component ${componentPath}: ${error}`);
          }
        }
      }

      // Step 9: Verify metadata files exist
      const metadataFiles = await this.fileService.listFiles(
        metadataFolder.value,
        '*.json',
      );

      if (metadataFiles.length === 0) {
        warnings.push(
          'No metadata files found in metadatos_repo/. ' +
          'Generating basic documentation structure without component analysis.',
        );
      }

      // Step 10: Ensure docs folder exists in output path
      const docsFolder = outputPath.join('docs');
      await this.fileService.ensureDirectory(docsFolder.value);

      // Step 11: Generate architecture diagrams (always, with or without metadata)
      try {
        if (metadataFiles.length > 0) {
          await this.diagramGenerator.generateArchitectureDiagrams(
            metadataFiles,
            docsFolder.value,
          );
        } else {
          // Generate basic diagram structure
          await this.generateBasicDiagrams(docsFolder, config);
        }
      } catch (error) {
        warnings.push(`Failed to generate diagrams: ${error}`);
      }

      // Step 12: Generate quality analysis (always if enabled)
      if (input.generateQualityAnalysis) {
        try {
          const priorityFile = outputPath.join('docs', 'quality-attributes-priority.md');
          const hasPriorityFile = await this.fileService.exists(priorityFile.value);
          
          if (metadataFiles.length > 0) {
            const ratings = await this.qualityAnalyzer.analyzeQualityAttributes(
              metadataFiles,
              hasPriorityFile ? priorityFile.value : undefined,
            );

            ratings.forEach((rating) => documentation.addQualityRating(rating));

            await this.qualityAnalyzer.generateQualityReport(
              ratings,
              docsFolder.value,
            );
          } else {
            // Generate basic quality template
            await this.generateBasicQualityTemplate(docsFolder, config);
          }
        } catch (error) {
          warnings.push(`Failed to generate quality analysis: ${error}`);
        }
      }

      // Step 13: Generate/update MkDocs configuration in output path
      try {
        await this.mkDocsService.generateConfig(
          outputPath.value,
          config.projectName,
          config.siteName,
        );
      } catch (error) {
        errors.push(`Failed to generate MkDocs configuration: ${error}`);
      }

      // Step 14: Mark documentation as generated
      documentation.markAsGenerated();

      // Step 15: Build result
      const success = errors.length === 0;
      const message = success
        ? `Documentation generated successfully in: ${outputPath.value}`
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
      if (process.env.POSTGRES_DSN) {
        try {
          await this.postgresClient.connect();
          
          if (this.postgresClient.isEnabled()) {
            reportId = await this.postgresClient.insertReport({
              timestamp: this.metricsService.now(),
              user: currentUser,
              project: config.projectName,
              mcpName: 'docs-mcp',
              analysisType: 'documentation_generation',
              report: {
                analysis_type: 'documentation_generation',
                input: {
                  workspacePath: workspacePath.value,
                  outputPath: outputPath.value,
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
          }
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

  /**
   * Generate base documentation files (always created)
   */
  private async generateBaseDocumentation(
    projectPath: FilePath,
    config: ProjectConfigurationDto,
  ): Promise<void> {
    const docsFolder = projectPath.join('docs');
    await this.fileService.ensureDirectory(docsFolder.value);

    // Generate index.md
    const indexContent = `# ${config.projectName}

## Descripción General

Documentación técnica generada automáticamente para el proyecto **${config.projectName}**.

Esta documentación incluye:

- **Arquitectura**: Descripción de la arquitectura del sistema y decisiones arquitectónicas
- **Calidad**: Análisis de atributos de calidad y sus prioridades
- **Componentes**: Documentación detallada de cada componente del sistema
- **Diagramas**: Representaciones visuales de la arquitectura (contexto, contenedores, componentes)

## Navegación

Usa el menú lateral para explorar las diferentes secciones de la documentación.

## Generada con

Esta documentación fue generada automáticamente usando el **MCP Documentation Generator** de Satrack.

**Fecha de generación**: ${new Date().toISOString().split('T')[0]}
`;

    await this.fileService.writeFile(
      projectPath.join('docs', 'index.md').value,
      indexContent,
    );

    // Generate business-capability-architecture.md
    const archContent = `# Arquitectura de Capacidades de Negocio

## Descripción

Este documento describe la arquitectura del sistema **${config.projectName}** desde la perspectiva de las capacidades de negocio.

## Capacidades Principales

> **Nota**: Esta sección debe ser completada con las capacidades específicas del proyecto.

### Capacidad 1

Descripción de la primera capacidad de negocio.

### Capacidad 2

Descripción de la segunda capacidad de negocio.

## Componentes y Servicios

Los componentes del sistema se organizan para soportar las capacidades de negocio mencionadas.

Ver la sección de **Componentes** para más detalles.
`;

    await this.fileService.writeFile(
      projectPath.join('docs', 'business-capability-architecture.md').value,
      archContent,
    );

    // Generate README.md in components folder
    const componentsFolder = projectPath.join('docs', 'components');
    await this.fileService.ensureDirectory(componentsFolder.value);

    const componentsReadme = `# Componentes del Sistema

## Descripción

Esta sección contiene la documentación detallada de todos los componentes que conforman el sistema **${config.projectName}**.

## Lista de Componentes

> Los componentes se documentarán automáticamente a medida que se analice el código fuente.

Para cada componente se genera:

- **Descripción técnica**: Propósito y responsabilidades
- **Dependencias**: Otros componentes o servicios con los que interactúa
- **Tecnologías**: Stack tecnológico utilizado
- **APIs**: Endpoints y contratos (si aplica)
- **Diagramas**: Representación visual del componente
`;

    await this.fileService.writeFile(
      projectPath.join('docs', 'components', 'README.md').value,
      componentsReadme,
    );
  }

  /**
   * Generate basic diagrams when no metadata is available
   */
  private async generateBasicDiagrams(
    docsFolder: FilePath,
    config: ProjectConfigurationDto,
  ): Promise<void> {
    const diagramsFolder = docsFolder.join('diagrams');
    await this.fileService.ensureDirectory(diagramsFolder.value);

    // Generate basic context diagram
    const contextDiagram = `# Diagrama de Contexto

\`\`\`mermaid
graph TB
    System["${config.projectName}"]
    User[Usuario]
    ExternalSystem[Sistema Externo]
    
    User -->|Interactúa| System
    System -->|Consume| ExternalSystem
    
    style System fill:#2196F3,stroke:#1976D2,color:#fff
    style User fill:#4CAF50,stroke:#388E3C,color:#fff
    style ExternalSystem fill:#FF9800,stroke:#F57C00,color:#fff
\`\`\`

> **Nota**: Este diagrama es una plantilla básica. Debe ser actualizado con los actores y sistemas reales del proyecto.
`;

    await this.fileService.writeFile(
      diagramsFolder.join('context-diagram.md').value,
      contextDiagram,
    );

    // Generate basic container diagram
    const containerDiagram = `# Diagrama de Contenedores

\`\`\`mermaid
graph TB
    subgraph "${config.projectName}"
        API[API/Backend]
        DB[(Base de Datos)]
        Frontend[Frontend/UI]
    end
    
    User[Usuario]
    
    User -->|HTTPS| Frontend
    Frontend -->|API REST| API
    API -->|Query/Command| DB
    
    style API fill:#2196F3,stroke:#1976D2,color:#fff
    style DB fill:#4CAF50,stroke:#388E3C,color:#fff
    style Frontend fill:#9C27B0,stroke:#7B1FA2,color:#fff
    style User fill:#FF9800,stroke:#F57C00,color:#fff
\`\`\`

> **Nota**: Este diagrama es una plantilla básica. Debe ser actualizado con los contenedores reales del sistema.
`;

    await this.fileService.writeFile(
      diagramsFolder.join('container-diagram.md').value,
      containerDiagram,
    );
  }

  /**
   * Generate basic quality attributes template
   */
  private async generateBasicQualityTemplate(
    docsFolder: FilePath,
    config: ProjectConfigurationDto,
  ): Promise<void> {
    const priorityContent = `# Priorización de Atributos de Calidad

## Proyecto: ${config.projectName}

Este documento define la prioridad de los atributos de calidad para el sistema.

## Atributos de Calidad (Ordenados por Prioridad)

### 1. Rendimiento (Performance)
- **Importancia**: Alta
- **Justificación**: El sistema debe responder rápidamente a las solicitudes de los usuarios

### 2. Seguridad (Security)
- **Importancia**: Alta
- **Justificación**: Protección de datos sensibles y cumplimiento normativo

### 3. Disponibilidad (Availability)
- **Importancia**: Media-Alta
- **Justificación**: El sistema debe estar disponible durante el horario laboral

### 4. Mantenibilidad (Maintainability)
- **Importancia**: Media
- **Justificación**: Facilitar la evolución y corrección del sistema

### 5. Escalabilidad (Scalability)
- **Importancia**: Media
- **Justificación**: Soportar crecimiento futuro de usuarios y datos

### 6. Usabilidad (Usability)
- **Importancia**: Media
- **Justificación**: Experiencia de usuario satisfactoria

## Notas

> Este documento debe ser revisado y ajustado según las necesidades específicas del proyecto.
`;

    await this.fileService.writeFile(
      docsFolder.join('quality-attributes-priority.md').value,
      priorityContent,
    );

    const analysisContent = `# Análisis de Atributos de Calidad

## Proyecto: ${config.projectName}

## Resumen Ejecutivo

Este documento presenta el análisis de los atributos de calidad del sistema basado en las prioridades definidas.

## Análisis por Atributo

### Rendimiento (Performance)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Implementar métricas de rendimiento
- Establecer SLOs (Service Level Objectives)
- Realizar pruebas de carga

### Seguridad (Security)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Implementar autenticación y autorización robusta
- Realizar auditorías de seguridad
- Cifrado de datos en tránsito y reposo

### Disponibilidad (Availability)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Implementar monitoreo y alertas
- Definir planes de recuperación ante desastres
- Configurar alta disponibilidad

### Mantenibilidad (Maintainability)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Seguir principios SOLID
- Mantener cobertura de pruebas alta
- Documentación actualizada

### Escalabilidad (Scalability)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Diseño de arquitectura escalable
- Uso de auto-scaling cuando sea apropiado
- Optimización de recursos

### Usabilidad (Usability)

**Estado Actual**: Pendiente de evaluación

**Recomendaciones**:
- Realizar pruebas de usabilidad
- Seguir guías de diseño consistentes
- Recopilar feedback de usuarios

## Próximos Pasos

1. Completar evaluación detallada de cada atributo
2. Implementar métricas y monitoreo
3. Ejecutar plan de mejora continua
`;

    await this.fileService.writeFile(
      docsFolder.join('quality-attributes-analysis.md').value,
      analysisContent,
    );
  }

  /**
   * Copy pipeline folder template to output path
   */
  private async copyPipelineTemplate(
    outputPath: FilePath,
    config: ProjectConfigurationDto,
  ): Promise<void> {
    const pipelineOutputPath = outputPath.join('pipeline');
    await this.fileService.ensureDirectory(pipelineOutputPath.value);

    // Create deployment.yml
    const deploymentContent = `# Deployment configuration for Knowledge Center
# This file defines how the documentation is published to Azure Storage

trigger:
  branches:
    include:
      - main
      - master

pool:
  vmImage: 'ubuntu-latest'

variables:
  - template: vars-azure-pipeline.yml

stages:
  - stage: Build
    displayName: 'Build MkDocs Site'
    jobs:
      - job: BuildJob
        displayName: 'Build Documentation'
        steps:
          - task: UsePythonVersion@0
            inputs:
              versionSpec: '3.x'
              addToPath: true
            displayName: 'Use Python 3.x'

          - script: |
              pip install mkdocs mkdocs-material
            displayName: 'Install MkDocs'

          - script: |
              mkdocs build
            displayName: 'Build MkDocs site'

          - task: PublishPipelineArtifact@1
            inputs:
              targetPath: '$(System.DefaultWorkingDirectory)/site'
              artifact: 'documentation'
              publishLocation: 'pipeline'
            displayName: 'Publish documentation artifact'

  - stage: Deploy
    displayName: 'Deploy to Knowledge Center'
    dependsOn: Build
    condition: succeeded()
    jobs:
      - deployment: DeployJob
        displayName: 'Deploy to Azure Storage'
        environment: 'knowledge-center'
        strategy:
          runOnce:
            deploy:
              steps:
                - task: DownloadPipelineArtifact@2
                  inputs:
                    artifactName: 'documentation'
                    path: '$(Pipeline.Workspace)/site'
                  displayName: 'Download documentation artifact'

                - task: AzureCLI@2
                  inputs:
                    azureSubscription: '$(AzureSubscription)'
                    scriptType: 'bash'
                    scriptLocation: 'inlineScript'
                    inlineScript: |
                      az storage blob upload-batch \\
                        --account-name $(Storage) \\
                        --destination '\\$web/$(SiteName)' \\
                        --source '$(Pipeline.Workspace)/site' \\
                        --overwrite true
                  displayName: 'Upload to Azure Storage'
`;

    await this.fileService.writeFile(
      pipelineOutputPath.join('deployment.yml').value,
      deploymentContent,
    );

    // Create vars-azure-pipeline.yml with user-provided values
    const varsContent = `# Azure Pipeline Variables
# Configuration for Knowledge Center deployment

variables:
  ProjectName: '${config.projectName}'
  SiteName: '${config.siteName}'
  Storage: '${config.storage}'
  AzureSubscription: '${config.azureSubscription}'
`;

    await this.fileService.writeFile(
      pipelineOutputPath.join('vars-azure-pipeline.yml').value,
      varsContent,
    );

    // Create pipeline.yml (main entry point)
    const pipelineContent = `# Main pipeline configuration
# Entry point for Azure DevOps Pipeline

name: $(Date:yyyyMMdd)$(Rev:.r)

trigger:
  branches:
    include:
      - main
      - master

resources:
  - repo: self

extends:
  template: deployment.yml
`;

    await this.fileService.writeFile(
      pipelineOutputPath.join('pipeline.yml').value,
      pipelineContent,
    );

    const rootPipelineContent = `# Main pipeline configuration
# Entry point for Azure DevOps Pipeline

name: $(Date:yyyyMMdd)$(Rev:.r)

trigger:
  branches:
    include:
      - main
      - master

resources:
  - repo: self

extends:
  template: pipeline/deployment.yml
`;

    await this.fileService.writeFile(
      outputPath.join('azure-pipelines.yml').value,
      rootPipelineContent,
    );

    await this.fileService.writeFile(
      outputPath.join('pipeline.yaml').value,
      rootPipelineContent,
    );
  }
}

