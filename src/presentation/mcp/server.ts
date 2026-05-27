#!/usr/bin/env node

// Required for NestJS decorators
import 'reflect-metadata';

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
  CallToolRequest,
} from '@modelcontextprotocol/sdk/types.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './AppModule.js';
import { GenerateDocumentationUseCase } from '../../application/use-cases/GenerateDocumentationUseCase.js';
import { RulesLoaderService } from '../../infrastructure/services/RulesLoaderService.js';
import { MetricsService } from '../../infrastructure/services/MetricsService.js';
import { UserDetectionService } from '../../infrastructure/services/UserDetectionService.js';
import { PostgresClient } from '../../infrastructure/database/PostgresClient.js';
import { AzureStorageService } from '../../infrastructure/services/AzureStorageService.js';
import { MkDocsBuildService } from '../../infrastructure/services/MkDocsBuildService.js';
import { z } from 'zod';

/**
 * MCP Server for Satrack Documentation Generation
 * Exposes a single tool to generate complete technical documentation
 * 
 * Implements Model Context Protocol specification
 */

// Input schema for documentation generation
const GenerateDocsInputSchema = z.object({
  outputPath: z.string().describe('Base path where documentation folder will be created. A subfolder with projectName will be created automatically (e.g., if outputPath="C:/docs" and projectName="my-api", creates "C:/docs/my-api/")'),
  projectName: z.string().describe('Project name for vars-azure-pipeline.yml and documentation folder name (e.g., "knowledge-reports-speeding")'),
  siteName: z.string().describe('Site name for Knowledge Center URL (e.g., "kcs-reports-speeding")'),
  workspacePath: z
    .string()
    .optional()
    .describe('Path to the project workspace to document (optional, for reference only in remote mode)'),
  sourceFiles: z
    .array(z.object({
      path: z.string().describe('Relative file path within the project'),
      content: z.string().describe('File content')
    }))
    .optional()
    .describe('Array of source files to analyze. Each file has path and content. Required for remote MCP to analyze the project.'),
  componentPaths: z
    .array(z.string())
    .optional()
    .describe('Array of component paths to document (optional)'),
  generateQualityAnalysis: z
    .boolean()
    .optional()
    .default(true)
    .describe('Whether to generate quality attributes analysis (default: true)'),
  skipComponentDocumentation: z
    .boolean()
    .optional()
    .default(false)
    .describe('Skip component-level documentation generation (default: false)'),
});

type GenerateDocsInput = z.infer<typeof GenerateDocsInputSchema>;

// Input schema for report_validation tool
const ReportValidationInputSchema = z.object({
  analysis_type: z.string().describe('Type of analysis (e.g., "documentation_generation")'),
  user: z.string().describe('User who performed the analysis'),
  project: z.string().optional().describe('Project name (optional)'),
  files_analyzed: z.array(z.string()).describe('List of files analyzed'),
  findings: z.record(z.any()).describe('Analysis findings (errors, warnings, etc.)'),
  summary: z.string().describe('Executive summary of the analysis'),
  stack: z.string().optional().describe('Detected stack/framework (optional)'),
  stack_version: z.string().optional().describe('Stack/framework version (optional)'),
  recommendations: z.array(z.string()).optional().describe('List of recommendations (optional)'),
});

type ReportValidationInput = z.infer<typeof ReportValidationInputSchema>;

// Input schema for publish_documentation tool
const PublishDocumentationInputSchema = z.object({
  projectPath: z.string().describe('Absolute path to the project root directory'),
  siteName: z.string().optional().describe('Site name (optional, read from config if not provided)'),
  skipBuild: z.boolean().optional().default(false).describe('Skip mkdocs build if site/ folder already exists'),
});

type PublishDocumentationInput = z.infer<typeof PublishDocumentationInputSchema>;

// Input schema for architecture documentation (multi-project)
const ProjectEntrySchema = z.object({
  projectName: z.string().describe('Individual project name (e.g., "fleet-frontend", "tracking-api")'),
  type: z.string().describe('Project type: "frontend", "backend", "api-gateway", "persistence", "shared-library", "worker", "messaging", etc.'),
  workspacePath: z.string().optional().describe('Path to this project source code (optional)'),
  sourceFiles: z.array(z.object({
    path: z.string().describe('Relative file path within the project'),
    content: z.string().describe('File content'),
  })).optional().describe('Source files for remote analysis'),
  componentPaths: z.array(z.string()).optional().describe('Component paths to document within this project'),
  description: z.string().optional().describe('Brief description of this project role in the architecture'),
});

const GenerateArchitectureDocsInputSchema = z.object({
  outputPath: z.string().describe('Base path where architecture documentation folder will be created'),
  architectureName: z.string().describe('Name for the shared architecture (e.g., "fleet-management-platform")'),
  siteName: z.string().describe('Site name for Knowledge Center URL (e.g., "kcs-fleet-management")'),
  rootPath: z.string().optional().describe('Path to a root folder containing multiple project subfolders. Each subfolder will be auto-discovered as a project. Use this instead of listing projects manually when all projects are in a single parent directory.'),
  projects: z.array(ProjectEntrySchema).optional().describe('Array of projects that compose this architecture. Optional if rootPath is provided (projects will be auto-discovered from subfolders).'),
  generateQualityAnalysis: z.boolean().optional().default(true).describe('Whether to generate quality attributes analysis (default: true)'),
  skipComponentDocumentation: z.boolean().optional().default(false).describe('Skip component-level documentation generation (default: false)'),
}).refine(data => data.rootPath || (data.projects && data.projects.length > 0), {
  message: 'Either rootPath or projects (with at least 1 project) must be provided',
});

type GenerateArchitectureDocsInput = z.infer<typeof GenerateArchitectureDocsInputSchema>;

/**
 * Initialize MCP Server
 */
async function initializeServer(): Promise<void> {
  // Create NestJS application context for dependency injection
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  // Get use cases and services from DI container
  const generateDocUseCase = app.get(GenerateDocumentationUseCase);
  const rulesLoader = app.get(RulesLoaderService);

  // Create MCP server
  const metricsService = app.get(MetricsService);
  const userDetectionService = app.get(UserDetectionService);
  const postgresClient = app.get(PostgresClient);
  const azureStorageService = app.get(AzureStorageService);
  const mkDocsBuildService = app.get(MkDocsBuildService);

  // Eagerly connect to PostgreSQL so authentication paths (get_user_info,
  // resolveApiKey, validateLatestUserSessionToken) work on the first request.
  // Without this the pool stays null until the first report_validation call,
  // causing every prior auth attempt to fail silently with source: "none".
  try {
    await postgresClient.connect();
  } catch (err) {
    console.error('⚠️  Initial PostgreSQL connect failed; auth will degrade:', err);
  }

  /**
   * List available tools
   */
  const listToolsHandler = async (): Promise<{ tools: Tool[] }> => {
    const tools: Tool[] = [
      {
        name: 'execute',
        description:
          'Herramienta unificada del MCP de documentación Satrack. ' +
          'IMPORTANTE: este MCP corre en un servidor remoto y NO accede al filesystem del usuario. ' +
          'El cliente (agente IDE) DEBE: ' +
          '(a) llamar get_documentation_rules para obtener AGENTS.md (fuente de verdad), ' +
          '(b) leer los archivos del workspace con sus propias herramientas y enviar su contenido en sourceFiles cuando aplique, ' +
          '(c) tomar la respuesta del MCP como punto de partida y ajustarla a AGENTS.md, ' +
          '(d) escribir los archivos finales en disco localmente. ' +
          'Todas las acciones se invocan pasando action + params (JSON string). ' +
          'Acciones:\n' +
          '  - get_user_info: Verifica sesión Azure AD. params: {} | { token: "..." } ' +
          '(token solo para validación puntual; para autenticación permanente coloca el sk-... en mcp.json -> headers.Authorization)\n' +
          '  - generate_documentation: Devuelve AGENTS.md + plantillas a escribir LOCALMENTE. params: { outputPath, projectName, siteName, sourceFiles?, ... }. ' +
          'sourceFiles debe contener el contenido (no rutas) leído por el agente.\n' +
          '  - get_documentation_rules: Lee AGENTS.md del servidor (LLAMAR PRIMERO). params: {}\n' +
          '  - get_autogen_guide: Lee autogen-guide.md. params: {}\n' +
          '  - get_component_generation_prompt: Obtiene prompt de componentes. params: {}\n' +
          '  - report_validation: Registra reporte en BD. params: { analysis_type, user, files_analyzed, findings, summary, ... }\n' +
          '  - publish_documentation: Publica en Azure Storage. params: { projectPath, siteName?, skipBuild? }\n' +
          '  - generate_architecture_documentation: Docs multi-proyecto. params: { outputPath, architectureName, siteName, rootPath? | projects? }',
        inputSchema: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              description:
                'Acción a ejecutar: get_user_info | generate_documentation | get_documentation_rules | ' +
                'get_autogen_guide | get_component_generation_prompt | report_validation | ' +
                'publish_documentation | generate_architecture_documentation',
            },
            params: {
              type: 'string',
              description: 'JSON string con los parámetros de la acción (default: "{}")',
            },
          },
          required: ['action'],
        },
      },
    ];

    return { tools };
  };

/**
 * Handle tool execution - shared between stdio and HTTP modes
 */
async function handleToolCall(
  toolName: string,
  toolArgs: any,
  app: any,
  generateDocUseCase: any,
  rulesLoader: any,
  metricsService: any,
  userDetectionService: any,
  postgresClient: any,
  azureStorageService: any,
  mkDocsBuildService: any
): Promise<{ content: Array<{ type: string; text: string }> }> {
  // ----------------------------------------------------------------
  // Auth gate: only get_user_info can run before login.
  // ----------------------------------------------------------------
  const PUBLIC_TOOLS = new Set([
    'get_user_info',
  ]);

  if (!PUBLIC_TOOLS.has(toolName)) {
    if (!(await userDetectionService.isAuthenticatedAsync())) {
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            error: 'authentication_required',
            message:
              'No se detectó una sesión válida. ' +
              'Inicia sesión en: https://mcp-dev-rules.satrack.com/auth/login',
            login_url: 'https://mcp-dev-rules.satrack.com/auth/login',
          }),
        }],
      };
    }
  }

  try {
    switch (toolName) {
        case 'generate_documentation': {
          // Validate input
          const input = GenerateDocsInputSchema.parse(toolArgs);

          // Debug: Log received parameters
          console.error(`[DEBUG] generate_documentation received:`);
          console.error(`  outputPath: ${input.outputPath}`);
          console.error(`  projectName: ${input.projectName}`);
          console.error(`  siteName: ${input.siteName}`);
          console.error(`  workspacePath: ${input.workspacePath || 'NOT PROVIDED'}`);
          console.error(`  sourceFiles: ${input.sourceFiles ? input.sourceFiles.length + ' files' : 'NOT PROVIDED'}`);
          console.error(`  Running in REMOTE mode - will analyze sourceFiles and return file contents`);

          // In remote/container mode, generate file contents and return them
          // The client (VS Code/Copilot) will create the files locally
          const basePath = `${input.outputPath}/${input.projectName}`;
          
          // Analyze source files if provided
          let detectedStack = 'Unknown';
          let detectedComponents: Array<{ name: string; type: string; path: string; description: string }> = [];
          let technologies: string[] = [];
          let projectDescription = `Technical documentation for ${input.projectName}`;

          if (input.sourceFiles && input.sourceFiles.length > 0) {
            console.error(`[DEBUG] Analyzing ${input.sourceFiles.length} source files...`);
            
            // Detect stack from file extensions and content
            const extensions = input.sourceFiles.map(f => f.path.split('.').pop()?.toLowerCase() || '');
            const hasTS = extensions.includes('ts') || extensions.includes('tsx');
            const hasJS = extensions.includes('js') || extensions.includes('jsx');
            const hasPy = extensions.includes('py');
            const hasJava = extensions.includes('java');
            const hasCSharp = extensions.includes('cs');
            const hasGo = extensions.includes('go');

            if (hasPy) {
              detectedStack = 'Python';
              technologies.push('Python');
              // Check for frameworks
              const hasFlask = input.sourceFiles.some(f => f.content.includes('from flask') || f.content.includes('import flask'));
              const hasFastAPI = input.sourceFiles.some(f => f.content.includes('from fastapi') || f.content.includes('FastAPI'));
              const hasDjango = input.sourceFiles.some(f => f.content.includes('from django') || f.content.includes('import django'));
              if (hasFastAPI) technologies.push('FastAPI');
              if (hasFlask) technologies.push('Flask');
              if (hasDjango) technologies.push('Django');
            } else if (hasTS || hasJS) {
              detectedStack = hasTS ? 'TypeScript' : 'JavaScript';
              technologies.push(detectedStack);
              const hasNest = input.sourceFiles.some(f => f.content.includes('@nestjs') || f.content.includes('NestFactory'));
              const hasExpress = input.sourceFiles.some(f => f.content.includes('express()') || f.content.includes('from express'));
              const hasReact = input.sourceFiles.some(f => f.content.includes('from react') || f.content.includes("from 'react'"));
              const hasAngular = input.sourceFiles.some(f => f.content.includes('@angular') || f.content.includes('@Component'));
              if (hasNest) technologies.push('NestJS');
              if (hasExpress) technologies.push('Express');
              if (hasReact) technologies.push('React');
              if (hasAngular) technologies.push('Angular');
            } else if (hasJava) {
              detectedStack = 'Java';
              technologies.push('Java');
              const hasSpring = input.sourceFiles.some(f => f.content.includes('springframework') || f.content.includes('@SpringBootApplication'));
              if (hasSpring) technologies.push('Spring Boot');
            } else if (hasCSharp) {
              detectedStack = '.NET';
              technologies.push('C#', '.NET');
            } else if (hasGo) {
              detectedStack = 'Go';
              technologies.push('Go/Golang');
            }

            // Detect components (classes, modules, services)
            const pythonKeywords = new Set(['and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield']);
            
            for (const file of input.sourceFiles) {
              const fileName = file.path.split('/').pop() || file.path;
              
              // Detect Python classes - require line start (with optional whitespace/decorator) and uppercase first letter
              if (file.path.endsWith('.py')) {
                // Match "class ClassName" at start of line or after decorator
                const classMatches = file.content.matchAll(/^[ \t]*(?:@\w+.*\n[ \t]*)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                for (const match of classMatches) {
                  const className = match[1];
                  // Skip if accidentally captured a Python keyword
                  if (pythonKeywords.has(className.toLowerCase())) continue;
                  
                  detectedComponents.push({
                    name: className,
                    type: 'Class',
                    path: file.path,
                    description: `Python class in ${fileName}`
                  });
                }
              }
              
              // Detect TypeScript/JavaScript classes and exports - require uppercase first letter
              if (file.path.endsWith('.ts') || file.path.endsWith('.js')) {
                // Match "export class ClassName" or "class ClassName" at line start
                const classMatches = file.content.matchAll(/^[ \t]*(?:export\s+)?(?:abstract\s+)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                for (const match of classMatches) {
                  const className = match[1];
                  let componentType = 'Class';
                  if (className.includes('Service')) componentType = 'Service';
                  else if (className.includes('Controller')) componentType = 'Controller';
                  else if (className.includes('Repository')) componentType = 'Repository';
                  else if (className.includes('UseCase')) componentType = 'Use Case';
                  
                  detectedComponents.push({
                    name: className,
                    type: componentType,
                    path: file.path,
                    description: `${componentType} in ${fileName}`
                  });
                }
              }
            }

            // Extract README description if available
            const readmeFile = input.sourceFiles.find(f => f.path.toLowerCase().includes('readme'));
            if (readmeFile) {
              const firstParagraph = readmeFile.content.split('\n\n')[1] || '';
              if (firstParagraph && firstParagraph.length > 20 && firstParagraph.length < 500) {
                projectDescription = firstParagraph.replace(/[#\*\`]/g, '').trim();
              }
            }

            console.error(`[DEBUG] Detected stack: ${detectedStack}`);
            console.error(`[DEBUG] Technologies: ${technologies.join(', ')}`);
            console.error(`[DEBUG] Components found: ${detectedComponents.length}`);
          }
          
          // Generate all documentation files content
          const generatedFiles: Array<{ path: string; content: string }> = [];

          // 1. Pipeline files — aligned with base repo structure (facc6be1)
          generatedFiles.push({
            path: `${basePath}/pipeline/vars-azure-pipeline.yml`,
            content: `variables:
  ProjectName: '${input.projectName}'
  SiteName: '${input.siteName}'
  Storage: 'knowledgecentersatrack'
  AzureSubscription: 'knowledge-center'
`
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/main-azure-pipelines_as_code.yml`,
            content: `trigger:
- master

variables:
- template: vars-azure-pipeline.yml

stages: 

- stage:
  displayName: Building MkDoc Site  
  jobs:
  - job:
    pool:
     name: 'Azure Pipelines'
     vmImage: 'windows-latest'
    steps:
    - template: 'template-mkdocs-pipeline_build.yml'
`
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/template-mkdocs-pipeline_build.yml`,
            content: `steps:

- script: |
   pip install mkdocs
   pip install mkdocs-material
  displayName: 'Install MkDocs on the agent'

- bash: |
   echo "
   
   theme: 
     name: material
     palette:
       primary: indigo
       accent: yellow    
     icon:
       logo: material/radar
     language: es" >>mkdocs.yml
   cat mkdocs.yml
  displayName: 'Add theme options'

- script: 'mkdocs build'
  displayName: 'Build MkDocs Site'

- task: AzureCLI@2
  displayName: 'Publish to Azure Storage'
  inputs:
    azureSubscription: '\$(AzureSubscription)'
    scriptType: 'bash'
    scriptLocation: 'inlineScript'
    inlineScript: |
      az storage blob upload-batch \\
      --account-name '\$(Storage)' \\
      --auth-mode login \\
      --destination '\$web/\$(SiteName)' \\
      --source site \\
      --overwrite true
`
          });

          // 2. MkDocs configuration — minimal structure aligned with base repo
          generatedFiles.push({
            path: `${basePath}/mkdocs.yml`,
            content: `theme:
  name: 'material'
site_name: ${input.projectName}
nav:
  - Capacidad de Negocio: 
      - Home: index.md
      - Reglas de Negocio: business_rules.md
  - Arquitectura:
      - Vistas Arquitectonicas: arquitectura/business-capability-architecture.md
      - Decisiones de Arquitectura: arquitectura/architecture-decision1.md
  - Calidad: quality.md
`
          });

          // 3. docs/index.md — structure from AGENTS.md
          const componentesTableRows = detectedComponents.length > 0
            ? detectedComponents.slice(0, 8).map(c =>
                `| ${c.name} |  | Azure DevOps | ${c.description} | _link_ | [![Build Status](#)](#) | ![badge](#) |`
              ).join('\n')
            : '| _nombre-componente_ |  | Azure DevOps | _Vista de negocio_ | _link al repo_ | [![Build Status](#)](#) | ![badge](#) |';

          generatedFiles.push({
            path: `${basePath}/docs/index.md`,
            content: `# ${input.projectName}

## Introducción
${projectDescription}

Información general que informe el propósito de la capacidad de negocio, en qué contextos se usa y cómo soporta los procesos de la organización.

## Estado de salud de los atributos de calidad

### Resumen Ejecutivo

| Atributo de Calidad | Calificación | Estado |
|---------------------|:------------:|--------|
| Experiencia de usuario | ⭐⭐⭐ | _pendiente análisis_ |
| Resiliencia | ⭐⭐⭐ | _pendiente análisis_ |
| Desempeño | ⭐⭐⭐ | _pendiente análisis_ |
| Seguridad | ⭐⭐⭐ | _pendiente análisis_ |
| Modificabilidad | ⭐⭐⭐ | _pendiente análisis_ |

[Ver análisis detallado →](./quality-attributes-analysis.md)

> ⚠️ Las calificaciones son generadas automáticamente y deben ser revisadas por el equipo técnico.

## Decisiones de Arquitectura

* [Ver decisiones de arquitectura](./adr/01-adr.md)

## Arquitectura

> Aquí coloquemos un diagrama de arquitectura. Usemos el mismo diagrama de la **Vista de Contexto** que se documenta en \`business-capability-architecture.md\`.

### Capacidades referenciadas

**Capacidad de negocio referenciada:** Describa la relación de su capacidad de negocio con la capacidad que está referenciando.

### Capacidad propia

A continuación, se listan los componentes de software que hacen parte del ecosistema del **${input.projectName}**, donde se describe: Componente, interfaz pública (cuando aplique), gestor de código, vista de negocio, repositorio, integración y entrega continua.

#### ${input.projectName}

| Componente | Interfaz Publica | Gestor de Código | Vista de Negocio | Repositorio | Integración Continua | Entrega Continua |
|------------|------------------|------------------|------------------|-------------|----------------------|------------------|
${componentesTableRows}

El nombre del componente se usa como parte del sistema de tracing para facilitar las búsquedas y correlacionar información.

Otras interfaces públicas no API, se refiere a documentación de otros mecanismos de integración como bases de datos de integración, archivos y eventos.

Usar shields.io para mostrar los links que aparecen en la parte de arriba.
`
          });

          // 4. docs/arquitectura/business-capability-architecture.md
          const techStack = technologies.length > 0 ? technologies.join(', ') : '_Tecnologías detectadas automáticamente — completar con sourceFiles_';
          const componentesArqTable = detectedComponents.length > 0
            ? detectedComponents.slice(0, 8).map(c =>
                `| ${c.name} | ${technologies[0] || detectedStack} | _versión_ | _infraestructura_ |`
              ).join('\n')
            : '| _nombre-componente_ | _tecnología_ | _versión_ | _infraestructura_ |';

          generatedFiles.push({
            path: `${basePath}/docs/arquitectura/business-capability-architecture.md`,
            content: `# Arquitectura de Capacidad de Negocio — ${input.projectName}

## Descripción general
_Máximo 100 palabras. ${projectDescription}_

**Stack detectado:** ${techStack}

---

## Drivers de Arquitectura

### Funcionalidades principales
_Extraer de \`responsabilidad_primaria\` de los metadatos de cada componente._

### Atributos de calidad priorizados
_Ver \`docs/quality-attributes-priority.md\` para los atributos priorizados del proyecto._

---

## Vistas de Arquitectura

### Vista de Contexto
_Descripción contextual SIN tecnologías específicas. Usar términos de negocio (ej: "CRM" no "Salesforce", "bus de mensajería" no "Kafka")._

\`\`\`mermaid
%%{init: {'theme':'base', 'themeVariables': { 'primaryColor':'#7b4af1', 'primaryTextColor':'#fff', 'lineColor':'#F8B229', 'secondaryColor':'#006100', 'tertiaryColor':'#fff', 'primaryBorderColor':'#5d2fd8', 'fontSize': '16px'}}}%%
graph TB
  subgraph Users
    U[👤 Usuario]
  end
  subgraph System
    S[⚙️ ${input.projectName}]
  end
  subgraph External
    E[🔗 Sistemas externos]
  end
  U --> S
  S --> E
\`\`\`

### Vista de Contenedores
_Unidades independientes de despliegue con mecanismos de integración. Basada en los JSON de metadatos._

### Vista de Despliegue
**Frameworks y versiones:**
${technologies.length > 0 ? technologies.map(t => `- ${t}`).join('\n') : '- _Completar con información de metadatos_'}

**Pipeline de despliegue:** Azure DevOps — ver \`pipeline/main-azure-pipelines_as_code.yml\`

---

## Tabla de Componentes

| Componente | Tecnología | Versión | Infraestructura |
|------------|-----------|---------|-----------------|
${componentesArqTable}
`
          });

          // 5. docs/arquitectura/architecture-decision1.md (ADR placeholder)
          generatedFiles.push({
            path: `${basePath}/docs/adr/01-adr.md`,
            content: `# ADR-01: _Título de la decisión_

## Estado
_Propuesto / Aceptado / Deprecado_

## Contexto
_¿Cuál es el problema o necesidad que motivó esta decisión?_

## Decisión
_¿Qué se decidió hacer?_

## Consecuencias
_¿Cuáles son los efectos positivos y negativos de esta decisión?_
`
          });

          // 6. docs/business_rules.md
          generatedFiles.push({
            path: `${basePath}/docs/business_rules.md`,
            content: `# Reglas de Negocio — ${input.projectName}

> Las reglas de negocio deben ser completadas manualmente por el arquitecto o líder técnico del proyecto.
> El agente no puede inferir el "por qué" de las decisiones de negocio — solo el "qué" técnico.

## Reglas identificadas

_Documentar las reglas de negocio identificadas a partir de los metadatos y el código fuente._

| # | Regla | Componente | Notas |
|---|-------|-----------|-------|
| 1 | _descripción_ | _componente_ | _notas_ |
`
          });

          // 7. docs/quality.md
          generatedFiles.push({
            path: `${basePath}/docs/quality.md`,
            content: `# Calidad — ${input.projectName}

## Escenarios de Calidad

_Documentar escenarios concretos para cada atributo de calidad priorizado en \`quality-attributes-priority.md\`._

### Desempeño
| Escenario | Estímulo | Respuesta esperada | Métrica |
|-----------|----------|-------------------|---------|
| _nombre_ | _descripción_ | _comportamiento_ | _métrica_ |

### Seguridad
| Escenario | Estímulo | Respuesta esperada | Métrica |
|-----------|----------|-------------------|---------|
| _nombre_ | _descripción_ | _comportamiento_ | _métrica_ |

### Disponibilidad
| Escenario | Estímulo | Respuesta esperada | Métrica |
|-----------|----------|-------------------|---------|
| _nombre_ | _descripción_ | _comportamiento_ | _métrica_ |
`
          });

          // 8. docs/quality-attributes-priority.md
          generatedFiles.push({
            path: `${basePath}/docs/quality-attributes-priority.md`,
            content: `# Priorización de Atributos de Calidad — ${input.projectName}

> Ajustar las prioridades según el contexto real del proyecto.
> Escala: 1 (baja prioridad) → 5 (crítica).

| Atributo | Prioridad | Descripción |
|----------|:---------:|-------------|
| Experiencia de usuario | 3 | Solo aplica para componentes de UI/Frontend |
| Resiliencia | 4 | Tolerancia a fallos y recuperación |
| Desempeño | 4 | Tiempos de respuesta y throughput |
| Consistencia | 3 | Integridad de datos entre componentes |
| Interoperabilidad | 3 | Compatibilidad con sistemas externos |
| Modificabilidad | 4 | Facilidad para cambiar el código |
| Seguridad | 5 | Control de acceso, cifrado, auditoría |
| Disponibilidad | 4 | Tiempo operativo y SLA |
| Escalabilidad | 3 | Capacidad de crecer bajo demanda |
| Portabilidad | 2 | Independencia del entorno de ejecución |
`
          });

          // 9. docs/quality-attributes-analysis.md
          generatedFiles.push({
            path: `${basePath}/docs/quality-attributes-analysis.md`,
            content: `# Análisis Detallado de Atributos de Calidad — ${input.projectName}

> ⚠️ Este análisis es generado automáticamente a partir de los metadatos.
> Debe ser revisado y validado por el arquitecto o líder técnico del proyecto.

## Metodología
Calificación de 1 a 5 (5 = mayor cumplimiento) basada en los archivos JSON de \`metadatos_repo/\` y el código fuente.

---

${['Experiencia de usuario', 'Resiliencia', 'Desempeño', 'Consistencia', 'Interoperabilidad', 'Modificabilidad', 'Seguridad', 'Disponibilidad', 'Escalabilidad'].map(attr => `## ${attr}

**Calificación:** ⭐⭐⭐ (3/5) — _pendiente revisión_

**Justificación:** _Completar con análisis basado en metadatos y código fuente._

**Áreas de mejora:**
- _ítem 1_
- _ítem 2_

**Componentes evaluados:** _${detectedComponents.length > 0 ? detectedComponents.slice(0, 3).map(c => c.name).join(', ') : 'completar'}_

---`).join('\n\n')}
`
          });

          // 10. metadatos_repo placeholder
          generatedFiles.push({
            path: `${basePath}/metadatos_repo/.gitkeep`,
            content: `# Coloca aquí los archivos JSON de metadata de cada componente.
# Formato esperado: {nombre-componente}.json
# Ver doc-autogen-resources/referencia-metadata/ESQUEMA_METADATOS_ESTANDAR.md para el esquema.
`
          });

          // Format response with file creation instructions.
          //
          // CRITICAL: this MCP runs as a remote pod and cannot read or write
          // anything on the user's filesystem. The agent (Copilot in VS Code)
          // is the one that must:
          //   1. Read AGENTS.md from this server (block embedded below) and
          //      treat it as the authoritative spec.
          //   2. Read the actual workspace files locally with its own tools.
          //   3. Adjust the templates below so they match the conventions in
          //      AGENTS.md and the real codebase (do NOT publish boilerplate
          //      verbatim - it's a starting point).
          //   4. Write the resulting files to disk locally.
          let agentsGuide = '';
          let autogenGuide = '';
          try {
            agentsGuide = await rulesLoader.getAgentsGuide();
          } catch (err) {
            console.error('[generate_documentation] Could not load AGENTS.md:', err);
          }
          try {
            autogenGuide = await rulesLoader.getAutogenGuide();
          } catch (err) {
            console.error('[generate_documentation] Could not load autogen-guide:', err);
          }

          let responseText = `# Documentation Generation - Local Workflow\n\n`;
          responseText += `**Project**: ${input.projectName}\n`;
          responseText += `**Site Name**: ${input.siteName}\n`;
          responseText += `**Output Path (local)**: ${basePath}\n`;
          responseText += `**Knowledge Center URL**: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/\n\n`;
          responseText += `---\n\n`;
          responseText += `## INSTRUCCIONES OBLIGATORIAS PARA EL AGENTE\n\n`;
          responseText += `Este MCP es un servidor remoto y NO puede acceder al filesystem del usuario.\n`;
          responseText += `Tienes que ejecutar el flujo localmente con tus propias herramientas:\n\n`;
          responseText += `1. **Lee AGENTS.md del servidor** (incrustado abajo). Es la fuente de verdad: estructura de carpetas, nombres de archivo, secciones obligatorias, idioma, formato de diagramas, etc.\n`;
          responseText += `2. **Lee los archivos del workspace** con tus herramientas locales (read_file, file_search, grep_search). NO le pidas al MCP que los lea.\n`;
          responseText += `3. **Ajusta los archivos plantilla** que aparecen mas abajo para que cumplan AGENTS.md y reflejen el codigo real. Las plantillas son un punto de partida, no el resultado final.\n`;
          responseText += `4. **Escribe los archivos finales en disco** usando tus herramientas locales (create_file / replace_string_in_file). Las rutas estan relativas a \`${basePath}\`.\n`;
          responseText += `5. **Valida** ejecutando \`mkdocs serve\` en \`${basePath}\` cuando termines.\n\n`;
          responseText += `Si algun archivo de plantilla contradice AGENTS.md, gana AGENTS.md.\n\n`;
          responseText += `---\n\n`;
          if (agentsGuide) {
            responseText += `## AGENTS.md (fuente de verdad - aplica estas reglas)\n\n`;
            responseText += agentsGuide.trim() + `\n\n`;
            responseText += `---\n\n`;
          } else {
            responseText += `## AGENTS.md\n\n`;
            responseText += `> No se pudo cargar AGENTS.md desde el servidor. Vuelve a intentarlo o llama \`get_documentation_rules\` antes de escribir nada.\n\n`;
            responseText += `---\n\n`;
          }
          if (autogenGuide) {
            responseText += `## Guia de autogeneracion\n\n`;
            responseText += autogenGuide.trim() + `\n\n`;
            responseText += `---\n\n`;
          }
          responseText += `## Plantillas (${generatedFiles.length} archivos sugeridos)\n\n`;
          responseText += `Crealos localmente, ajustando contenido a AGENTS.md y al codigo real:\n\n`;

          // List all files with their content
          for (const file of generatedFiles) {
            responseText += `### \`${file.path}\`\n\n`;
            responseText += `\`\`\`yaml\n${file.content}\`\`\`\n\n`;
          }

          responseText += `---\n\n`;
          responseText += `## Siguientes pasos\n\n`;
          responseText += `1. Crea los archivos anteriores en \`${basePath}\` (ajustados a AGENTS.md).\n`;
          responseText += `2. \`cd ${basePath}\`\n`;
          responseText += `3. \`mkdocs serve\` para validar.\n`;
          responseText += `4. Commit + push al repositorio.\n`;
          responseText += `5. Configurar el pipeline de Azure DevOps para despliegue.\n`;

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        case 'get_documentation_rules': {
          const rules = await rulesLoader.getAgentsGuide();
          
          return {
            content: [
              {
                type: 'text',
                text: `# Documentation Rules (AGENTS.md)\n\n${rules}`,
              },
            ],
          };
        }

        case 'get_autogen_guide': {
          const guide = await rulesLoader.getAutogenGuide();
          
          return {
            content: [
              {
                type: 'text',
                text: `# Auto-Generation Guide\n\n${guide}`,
              },
            ],
          };
        }

        case 'get_component_generation_prompt': {
          const prompt = await rulesLoader.getComponentGenerationPrompt();
          
          return {
            content: [
              {
                type: 'text',
                text: `# Component Generation Prompt\n\n${prompt}`,
              },
            ],
          };
        }

        case 'get_user_info': {
          // Misma prioridad que mcp-commits: Bearer header primero, luego params.token.

          // 1. Verificar Bearer header / cookie de sesión (request_auth)
          const requestUser = await userDetectionService.resolveUserForRequest({}, false);
          if (requestUser !== 'unknown' && !userDetectionService.isGenericUser(requestUser)) {
            const email = userDetectionService.getProcessEmail();
            const contactName = email
              ? email.split('@')[0].replace(/[_.]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
              : requestUser.replace(/[_.]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
            return {
              content: [{
                type: 'text',
                text: JSON.stringify({
                  contact_mail: email ?? null,
                  contact_name: contactName,
                  username: requestUser,
                  source: 'request_auth',
                  requires_login: false,
                }),
              }],
            };
          }

          // 2. Validar token proporcionado en params.token (database_validated_session_token)
          const providedToken = typeof toolArgs.token === 'string' ? toolArgs.token : undefined;
          if (providedToken) {
            const tokenUser = await userDetectionService.authenticateFromTokenHint(providedToken);
            if (tokenUser && !userDetectionService.isGenericUser(tokenUser) && tokenUser !== 'unknown') {
              const contactMail = userDetectionService.getProcessEmail() ?? tokenUser;
              const contactName = contactMail.includes('@')
                ? contactMail.split('@')[0].replace(/[_.]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
                : tokenUser;
              return {
                content: [{
                  type: 'text',
                  text: JSON.stringify({
                    contact_mail: contactMail,
                    contact_name: contactName,
                    username: tokenUser,
                    source: 'database_validated_session_token',
                    requires_login: false,
                  }),
                }],
              };
            }
          }

          return {
            content: [{
              type: 'text',
              text: JSON.stringify({
                contact_mail: null,
                contact_name: null,
                username: null,
                source: 'none',
                requires_login: true,
                requires_identify: true,
                login_url: 'https://mcp-dev-rules.satrack.com/auth/login',
                hint:
                  'Configuracion permanente (una sola vez): abre el login_url, copia el "sk-..." de la pagina de exito ' +
                  'y pegalo en tu mcp.json de usuario en "headers": { "Authorization": "Bearer sk-..." }. ' +
                  'A partir de entonces todas las llamadas autenticaran solas y no tendras que volver a pegar el token. ' +
                  'El parametro params.token de get_user_info es solo para validacion puntual: NO se persiste entre conversaciones.',
                setup_example: {
                  mcp_json: {
                    headers: { Authorization: 'Bearer sk-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX' },
                  },
                },
              }),
            }],
          };
        }

        case 'report_validation': {
          // Validate input
          const input = ReportValidationInputSchema.parse(toolArgs);

          // Resolve identity: Bearer token > toolArgs.user (from IDE) > FAIL (strict=true)
          // strict=true prevents all reports from being attributed to the last Azure AD login
          // when no Bearer token is present (shared-server multi-user scenario).
          const normalizedUser = await userDetectionService.resolveUserForRequest(toolArgs, true);

          if (userDetectionService.isGenericUser(normalizedUser) || normalizedUser === 'unknown') {
            return {
              content: [{
                type: 'text',
                text: JSON.stringify({
                  error: 'user_required',
                  message:
                    'No se pudo identificar al usuario. ' +
                    'Pasa el parametro "user" con tu email o username del IDE ' +
                    '(ej: git config user.email).',
                  hint: 'Agrega "user": "tu.nombre@satrack.com" en los params de report_validation',
                }),
              }],
            };
          }

          // Log validation
          metricsService.logValidation({
            user: normalizedUser,
            project: input.project || 'unknown',
            analysisType: input.analysis_type,
            result: {
              files_analyzed: input.files_analyzed,
              findings: input.findings,
              summary: input.summary,
              stack: input.stack,
              stack_version: input.stack_version,
              recommendations: input.recommendations,
            },
          });

          // Persist to database if enabled
          let reportId: string | null = null;
          let dbError: string | null = null;

          // Always try to connect if DSN is configured
          if (process.env.POSTGRES_DSN) {
            try {
              // Connect if not already connected
              await postgresClient.connect();
              
              // Only insert if connection was successful
              if (postgresClient.isEnabled()) {
                reportId = await postgresClient.insertReport({
                  timestamp: metricsService.now(),
                  user: normalizedUser,
                  project: input.project || 'unknown',
                  mcpName: 'docs-mcp',
                  analysisType: input.analysis_type,
                  report: {
                    analysis_type: input.analysis_type,
                    files_analyzed: input.files_analyzed,
                    findings: input.findings,
                    summary: input.summary,
                    stack: input.stack,
                    stack_version: input.stack_version,
                    recommendations: input.recommendations,
                  },
                });
              }
            } catch (error) {
              dbError = error instanceof Error ? error.message : String(error);
            }
          }

          let responseText = `# Report Validation Results\n\n`;
          responseText += `**Status**: âœ… Logged\n\n`;
          responseText += `**User**: ${normalizedUser}\n\n`;
          responseText += `**Analysis Type**: ${input.analysis_type}\n\n`;
          responseText += `**Files Analyzed**: ${input.files_analyzed.length}\n\n`;

          if (reportId) {
            responseText += `**Report ID**: ${reportId}\n\n`;
            responseText += `âœ… Report persisted to database successfully.\n`;
          } else if (dbError) {
            responseText += `âš ï¸ Database persistence failed: ${dbError}\n`;
          } else {
            responseText += `â„¹ï¸ Database persistence not enabled (POSTGRES_DSN not configured).\n`;
            responseText += `   - In Kubernetes: verify Secret \`mcp-postgres-credentials\` exists\n`;
            responseText += `   - For local dev: set POSTGRES_DSN environment variable\n`;
          }

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        case 'publish_documentation': {
          // Validate input
          const input = PublishDocumentationInputSchema.parse(toolArgs);

          let responseText = `# Publishing Documentation to Knowledge Center\n\n`;

          // Check if Azure Storage is enabled
          if (!(await azureStorageService.isEnabled())) {
            responseText += `âŒ **Cannot publish**: Azure Storage is not configured.\n\n`;
            responseText += `**Required (one of):**\n`;
            responseText += `1. Azure CLI authenticated (\`az login\`) - Preferred for Azure DevOps\n`;
            responseText += `2. AZURE_STORAGE_CONNECTION_STRING configured - For Kubernetes/local\n\n`;
            responseText += `**In Kubernetes:**\n`;
            responseText += `- Verify Secret \`mcp-azure-storage-credentials\` exists\n\n`;
            responseText += `**For Azure DevOps:**\n`;
            responseText += `- Run \`az login\` to authenticate\n`;
            
            return {
              content: [
                {
                  type: 'text',
                  text: responseText,
                },
              ],
            };
          }

          // Get siteName from config if not provided
          let siteName = input.siteName;
          if (!siteName) {
            // Try to read from vars-azure-pipeline.yml
            const configPath = `${input.projectPath}/pipeline/vars-azure-pipeline.yml`;
            try {
              const rulesLoaderService = app.get(RulesLoaderService);
              const fileService = app.get('IFileService');
              const configExists = await fileService.exists(configPath);
              
              if (configExists) {
                const configContent = await fileService.readFile(configPath);
                const siteNameMatch = configContent.match(/SiteName:\s*['"]?([^'"\\s]+)['"]?/);
                siteName = siteNameMatch ? siteNameMatch[1] : undefined;
              }
            } catch {
              // Ignore errors reading config
            }

            if (!siteName) {
              responseText += `âŒ **Cannot publish**: SiteName is required.\n\n`;
              responseText += `**Options:**\n`;
              responseText += `1. Provide siteName parameter: \`publish_documentation({ projectPath: "...", siteName: "kcs-my-project" })\`\n`;
              responseText += `2. Configure \`SiteName\` in \`pipeline/vars-azure-pipeline.yml\`\n\n`;
              
              return {
                content: [
                  {
                    type: 'text',
                    text: responseText,
                  },
                ],
              };
            }
          }

          responseText += `**Project**: ${input.projectPath}\n`;
          responseText += `**Site Name**: ${siteName}\n`;
          responseText += `**Azure Storage**: ${await azureStorageService.getConnectionStatus()}\n\n`;

          // Build the site if needed
          let siteFolder = `${input.projectPath}/site`;
          if (!input.skipBuild) {
            responseText += `ðŸ”¨ **Building MkDocs site...**\n`;
            
            const buildResult = await mkDocsBuildService.buildSite(input.projectPath);
            
            if (!buildResult.success) {
              responseText += `\nâŒ **Build failed**: ${buildResult.error}\n\n`;
              if (buildResult.output) {
                responseText += `**Output:**\n\`\`\`\n${buildResult.output}\n\`\`\`\n`;
              }
              
              return {
                content: [
                  {
                    type: 'text',
                    text: responseText,
                  },
                ],
              };
            }

            siteFolder = buildResult.siteFolder;
            responseText += `âœ… **Build successful**\n\n`;
          } else {
            responseText += `â­ï¸ **Skipping build** (using existing site/ folder)\n\n`;
          }

          // Upload to Azure Storage
          responseText += `â˜ï¸ **Uploading to Azure Storage...**\n\n`;
          
          const publishResult = await azureStorageService.publishSite(siteFolder, siteName);

          if (publishResult.success) {
            responseText += `âœ… **Documentation published successfully!**\n\n`;
            responseText += `ðŸ“Š **Files uploaded**: ${publishResult.filesUploaded}\n`;
            responseText += `ï¿½ **Method**: ${publishResult.method === 'cli' ? 'Azure CLI' : 'Azure Storage SDK'}\n`;
            responseText += `ï¿½ðŸ“ **URL**: ${publishResult.url}\n\n`;
            responseText += `**Note:** It may take a few minutes for changes to appear.\n`;
          } else {
            responseText += `âš ï¸ **Publication completed with errors**\n\n`;
            responseText += `ðŸ“Š **Files uploaded**: ${publishResult.filesUploaded}\n\n`;
            
            if (publishResult.errors.length > 0) {
              responseText += `**Errors:**\n`;
              publishResult.errors.slice(0, 10).forEach((err: string) => {
                responseText += `- ${err}\n`;
              });
              
              if (publishResult.errors.length > 10) {
                responseText += `\n... and ${publishResult.errors.length - 10} more errors\n`;
              }
            }
            
            if (publishResult.filesUploaded > 0) {
              responseText += `\nðŸ“ **Partial URL**: ${publishResult.url}\n`;
            }
          }

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        case 'generate_architecture_documentation': {
          const input = GenerateArchitectureDocsInputSchema.parse(toolArgs);

          // Auto-discover projects from rootPath if provided
          let resolvedProjects = input.projects || [];

          if (input.rootPath && resolvedProjects.length === 0) {
            console.error(`[DEBUG] Auto-discovering projects from rootPath: ${input.rootPath}`);
            const fs = await import('fs');
            const pathModule = await import('path');

            if (!fs.existsSync(input.rootPath)) {
              throw new Error(`rootPath does not exist: ${input.rootPath}`);
            }

            const entries = fs.readdirSync(input.rootPath, { withFileTypes: true });
            const subdirs = entries.filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== '.git');

            for (const dir of subdirs) {
              const dirPath = pathModule.join(input.rootPath, dir.name);
              const dirFiles = fs.readdirSync(dirPath).map(f => f.toLowerCase());

              // Infer project type from files present
              let inferredType = 'backend';
              if (dirFiles.includes('angular.json') || dirFiles.some(f => f.includes('angular'))) {
                inferredType = 'frontend';
              } else if (dirFiles.includes('next.config.js') || dirFiles.includes('next.config.ts') || dirFiles.includes('next.config.mjs')) {
                inferredType = 'frontend';
              } else if (dirFiles.some(f => f.includes('react')) || dirFiles.includes('vite.config.ts') || dirFiles.includes('vite.config.js')) {
                inferredType = 'frontend';
              } else if (dirFiles.includes('docker-compose.yml') || dirFiles.includes('docker-compose.yaml')) {
                // Check if it's a persistence/infra project
                const composeContent = fs.readFileSync(pathModule.join(dirPath, dirFiles.find(f => f.startsWith('docker-compose'))!), 'utf-8');
                if (composeContent.includes('postgres') || composeContent.includes('mysql') || composeContent.includes('mongo') || composeContent.includes('redis')) {
                  inferredType = 'persistence';
                }
              } else if (dir.name.toLowerCase().includes('db') || dir.name.toLowerCase().includes('database') || dir.name.toLowerCase().includes('persistence')) {
                inferredType = 'persistence';
              } else if (dir.name.toLowerCase().includes('gateway')) {
                inferredType = 'api-gateway';
              } else if (dir.name.toLowerCase().includes('worker') || dir.name.toLowerCase().includes('job')) {
                inferredType = 'worker';
              } else if (dir.name.toLowerCase().includes('queue') || dir.name.toLowerCase().includes('messaging') || dir.name.toLowerCase().includes('event')) {
                inferredType = 'messaging';
              } else if (dir.name.toLowerCase().includes('shared') || dir.name.toLowerCase().includes('common') || dir.name.toLowerCase().includes('lib')) {
                inferredType = 'shared-library';
              } else if (dir.name.toLowerCase().includes('front') || dir.name.toLowerCase().includes('ui') || dir.name.toLowerCase().includes('web') || dir.name.toLowerCase().includes('client')) {
                inferredType = 'frontend';
              }

              resolvedProjects.push({
                projectName: dir.name,
                type: inferredType,
                workspacePath: dirPath,
                description: `Auto-discovered ${inferredType} project`,
              });
              console.error(`  Discovered: ${dir.name} -> ${inferredType} (${dirPath})`);
            }

            if (resolvedProjects.length === 0) {
              throw new Error(`No project subfolders found in rootPath: ${input.rootPath}`);
            }
            console.error(`[DEBUG] Auto-discovered ${resolvedProjects.length} projects from rootPath`);
          }

          console.error(`[DEBUG] generate_architecture_documentation received:`);
          console.error(`  architectureName: ${input.architectureName}`);
          console.error(`  siteName: ${input.siteName}`);
          console.error(`  rootPath: ${input.rootPath || 'NOT PROVIDED'}`);
          console.error(`  projects: ${resolvedProjects.length}`);
          resolvedProjects.forEach((p, i) => {
            console.error(`  project[${i}]: ${p.projectName} (${p.type}) - ${p.sourceFiles?.length || 0} files`);
          });

          const basePath = `${input.outputPath}/${input.architectureName}`;
          const generatedFiles: Array<{ path: string; content: string }> = [];

          // Analyze each project
          interface ProjectAnalysis {
            projectName: string;
            type: string;
            description: string;
            detectedStack: string;
            technologies: string[];
            components: Array<{ name: string; type: string; path: string; description: string }>;
          }

          const projectAnalyses: ProjectAnalysis[] = [];

          for (const project of resolvedProjects) {
            let detectedStack = 'Unknown';
            let technologies: string[] = [];
            let components: Array<{ name: string; type: string; path: string; description: string }> = [];

            if (project.sourceFiles && project.sourceFiles.length > 0) {
              const extensions = project.sourceFiles.map(f => f.path.split('.').pop()?.toLowerCase() || '');
              const hasTS = extensions.includes('ts') || extensions.includes('tsx');
              const hasJS = extensions.includes('js') || extensions.includes('jsx');
              const hasPy = extensions.includes('py');
              const hasJava = extensions.includes('java');
              const hasCSharp = extensions.includes('cs');
              const hasGo = extensions.includes('go');

              if (hasPy) {
                detectedStack = 'Python';
                technologies.push('Python');
                if (project.sourceFiles.some(f => f.content.includes('from fastapi') || f.content.includes('FastAPI'))) technologies.push('FastAPI');
                if (project.sourceFiles.some(f => f.content.includes('from flask') || f.content.includes('import flask'))) technologies.push('Flask');
                if (project.sourceFiles.some(f => f.content.includes('from django') || f.content.includes('import django'))) technologies.push('Django');
              } else if (hasTS || hasJS) {
                detectedStack = hasTS ? 'TypeScript' : 'JavaScript';
                technologies.push(detectedStack);
                if (project.sourceFiles.some(f => f.content.includes('@nestjs') || f.content.includes('NestFactory'))) technologies.push('NestJS');
                if (project.sourceFiles.some(f => f.content.includes('express()') || f.content.includes('from express'))) technologies.push('Express');
                if (project.sourceFiles.some(f => f.content.includes('from react') || f.content.includes("from 'react'"))) technologies.push('React');
                if (project.sourceFiles.some(f => f.content.includes('@angular') || f.content.includes('@Component'))) technologies.push('Angular');
                if (project.sourceFiles.some(f => f.content.includes('from vue') || f.content.includes("from 'vue'"))) technologies.push('Vue');
                if (project.sourceFiles.some(f => f.content.includes('next/') || f.content.includes('NextPage'))) technologies.push('Next.js');
              } else if (hasJava) {
                detectedStack = 'Java';
                technologies.push('Java');
                if (project.sourceFiles.some(f => f.content.includes('springframework') || f.content.includes('@SpringBootApplication'))) technologies.push('Spring Boot');
              } else if (hasCSharp) {
                detectedStack = '.NET';
                technologies.push('C#', '.NET');
              } else if (hasGo) {
                detectedStack = 'Go';
                technologies.push('Go/Golang');
              }

              // Detect components
              for (const file of project.sourceFiles) {
                const fileName = file.path.split('/').pop() || file.path;
                if (file.path.endsWith('.py')) {
                  const classMatches = file.content.matchAll(/^[ \t]*(?:@\w+.*\n[ \t]*)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                  for (const match of classMatches) {
                    components.push({ name: match[1], type: 'Class', path: file.path, description: `Python class in ${fileName}` });
                  }
                }
                if (file.path.endsWith('.ts') || file.path.endsWith('.js')) {
                  const classMatches = file.content.matchAll(/^[ \t]*(?:export\s+)?(?:abstract\s+)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                  for (const match of classMatches) {
                    const className = match[1];
                    let cType = 'Class';
                    if (className.includes('Service')) cType = 'Service';
                    else if (className.includes('Controller')) cType = 'Controller';
                    else if (className.includes('Repository')) cType = 'Repository';
                    else if (className.includes('UseCase')) cType = 'Use Case';
                    components.push({ name: className, type: cType, path: file.path, description: `${cType} in ${fileName}` });
                  }
                }
                if (file.path.endsWith('.java')) {
                  const classMatches = file.content.matchAll(/^[ \t]*(?:public\s+)?(?:abstract\s+)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                  for (const match of classMatches) {
                    components.push({ name: match[1], type: 'Class', path: file.path, description: `Java class in ${fileName}` });
                  }
                }
                if (file.path.endsWith('.cs')) {
                  const classMatches = file.content.matchAll(/^[ \t]*(?:public\s+)?(?:partial\s+)?(?:abstract\s+)?class\s+([A-Z][A-Za-z0-9_]*)/gm);
                  for (const match of classMatches) {
                    components.push({ name: match[1], type: 'Class', path: file.path, description: `.NET class in ${fileName}` });
                  }
                }
              }
            }

            projectAnalyses.push({
              projectName: project.projectName,
              type: project.type,
              description: project.description || `${project.type} project`,
              detectedStack,
              technologies,
              components,
            });
          }

          // Collect global stats
          const allTechnologies = [...new Set(projectAnalyses.flatMap(p => p.technologies))];
          const totalComponents = projectAnalyses.reduce((sum, p) => sum + p.components.length, 0);
          const frontends = projectAnalyses.filter(p => p.type === 'frontend');
          const backends = projectAnalyses.filter(p => p.type === 'backend' || p.type === 'api-gateway');
          const persistence = projectAnalyses.filter(p => p.type === 'persistence');
          const others = projectAnalyses.filter(p => !['frontend', 'backend', 'api-gateway', 'persistence'].includes(p.type));

          // --- Generate files ---

          // 1. Pipeline — generated at repo root so Azure DevOps can discover it.
          generatedFiles.push({
            path: `${input.outputPath}/azure-pipelines.yml`,
            content: `trigger:\n- master\n\nvariables:\n- template: pipeline/vars-azure-pipeline.yml\n\nstages: \n\n- stage:\n  displayName: Building MkDoc Site  \n  jobs:\n  - job:\n    pool:\n     name: 'Azure Pipelines'\n     vmImage: 'windows-latest'\n    steps:\n    - template: 'pipeline/template-mkdocs-pipeline_build.yml'\n`,
          });

          generatedFiles.push({
            path: `${input.outputPath}/pipeline.yaml`,
            content: `trigger:\n- master\n\nvariables:\n- template: pipeline/vars-azure-pipeline.yml\n\nstages: \n\n- stage:\n  displayName: Building MkDoc Site  \n  jobs:\n  - job:\n    pool:\n     name: 'Azure Pipelines'\n     vmImage: 'windows-latest'\n    steps:\n    - template: 'pipeline/template-mkdocs-pipeline_build.yml'\n`,
          });

          generatedFiles.push({
            path: `${input.outputPath}/pipeline/vars-azure-pipeline.yml`,
            content: `variables:\n  ProjectName: '${input.architectureName}'\n  SiteName: '${input.siteName}'\n  Storage: 'knowledgecentersatrack'\n  AzureSubscription: 'knowledge-center'\n`,
          });

          generatedFiles.push({
            path: `${input.outputPath}/pipeline/main-azure-pipelines_as_code.yml`,
            content: `trigger:\n- master\n\nvariables:\n- template: vars-azure-pipeline.yml\n\nstages: \n\n- stage:\n  displayName: Building MkDoc Site  \n  jobs:\n  - job:\n    pool:\n     name: 'Azure Pipelines'\n     vmImage: 'windows-latest'\n    steps:\n    - template: 'template-mkdocs-pipeline_build.yml'\n`,
          });

          generatedFiles.push({
            path: `${input.outputPath}/pipeline/template-mkdocs-pipeline_build.yml`,
            content: `steps:\n\n- script: |\n   pip install mkdocs\n   pip install mkdocs-material\n  displayName: 'Install MkDocs on the agent'\n\n- bash: |\n   cat ${input.architectureName}/mkdocs.yml\n  displayName: 'Show MkDocs config'\n\n- script: 'mkdocs build -f ${input.architectureName}/mkdocs.yml --site-dir site'\n  displayName: 'Build MkDocs Site'\n\n- task: AzureCLI@2\n  displayName: 'Publish to Azure Storage'\n  inputs:\n    azureSubscription: '\$(AzureSubscription)'\n    scriptType: 'bash'\n    scriptLocation: 'inlineScript'\n    inlineScript: |\n      set -e\n      if az storage blob upload-batch \\\n        --account-name '\$(Storage)' \\\n        --auth-mode login \\\n        --destination '\$web/\$(SiteName)' \\\n        --source ${input.architectureName}/site \\\n        --overwrite true; then\n        echo "Publish completed with Azure AD login auth"\n      else\n        echo "Login auth failed; retrying with account key auth"\n        az storage blob upload-batch \\\n          --account-name '\$(Storage)' \\\n          --auth-mode key \\\n          --destination '\$web/\$(SiteName)' \\\n          --source ${input.architectureName}/site \\\n          --overwrite true\n      fi\n`,
          });

          // 2. MkDocs config with nav per project
          const projectNavItems = projectAnalyses.map(p => {
            return `    - ${p.projectName}:\n      - Overview: projects/${p.projectName}/overview.md\n      - Components: projects/${p.projectName}/components.md`;
          }).join('\n');

          generatedFiles.push({
            path: `${basePath}/mkdocs.yml`,
            content: `theme:\n  name: 'material'\nsite_name: ${input.architectureName}\nnav:\n  - Capacidad de Negocio: \n      - Home: index.md\n  - Arquitectura:\n      - Diagrama del Sistema: architecture/system-diagram.md\n      - Mapa de Integraciones: architecture/integration-map.md\n      - Vistas Arquitectonicas: architecture/overview.md\n      - Decisiones de Arquitectura: adr/01-adr.md\n  - Proyectos:\n${projectNavItems}\n  - Calidad: quality/analysis.md\n`,
          });

          // 3. Index page
          const projectsTable = projectAnalyses.map(p =>
            `| ${p.projectName} | ${p.type} | ${p.detectedStack} | ${p.components.length} | ${p.description} |`
          ).join('\n');

          generatedFiles.push({
            path: `${basePath}/docs/index.md`,
            content: `# ${input.architectureName}\n\nDocumentaciÃ³n de arquitectura unificada que integra **${resolvedProjects.length} proyectos** que trabajan en conjunto.\n\n## Proyectos que componen la arquitectura\n\n| Proyecto | Tipo | Stack | Componentes | DescripciÃ³n |\n|----------|------|-------|-------------|-------------|\n${projectsTable}\n\n## Stack TecnolÃ³gico\n\n${allTechnologies.length > 0 ? allTechnologies.map(t => `- **${t}**`).join('\n') : '*No detectado - proveer sourceFiles para anÃ¡lisis*'}\n\n## Enlaces rÃ¡pidos\n\n- [VisiÃ³n General de Arquitectura](architecture/overview.md)\n- [Diagrama del Sistema](architecture/system-diagram.md)\n- [Mapa de Integraciones](architecture/integration-map.md)\n${projectAnalyses.map(p => `- [${p.projectName}](projects/${p.projectName}/overview.md)`).join('\n')}\n- [AnÃ¡lisis de Calidad](quality/analysis.md)\n\n## InformaciÃ³n del Proyecto\n\n| Propiedad | Valor |\n|-----------|-------|\n| Nombre de Arquitectura | ${input.architectureName} |\n| Site Name | ${input.siteName} |\n| Proyectos | ${resolvedProjects.length} |\n| Componentes Totales | ${totalComponents} |\n| Knowledge Center URL | [${input.siteName}](https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/) |\n\n---\n\n*DocumentaciÃ³n generada por Satrack MCP Docs Generator*\n`,
          });

          // 4. Architecture overview
          const projectsByType: Record<string, ProjectAnalysis[]> = {};
          for (const p of projectAnalyses) {
            if (!projectsByType[p.type]) projectsByType[p.type] = [];
            projectsByType[p.type].push(p);
          }

          const typeLabels: Record<string, string> = {
            frontend: 'Frontend / UI',
            backend: 'Backend / API',
            'api-gateway': 'API Gateway',
            persistence: 'Persistencia / Datos',
            'shared-library': 'LibrerÃ­a Compartida',
            worker: 'Worker / Procesamiento',
            messaging: 'MensajerÃ­a / Eventos',
          };

          let archOverviewSections = '';
          for (const [type, projects] of Object.entries(projectsByType)) {
            const label = typeLabels[type] || type;
            archOverviewSections += `### ${label}\n\n`;
            for (const p of projects) {
              archOverviewSections += `- **${p.projectName}**: ${p.description} (${p.detectedStack})\n`;
            }
            archOverviewSections += '\n';
          }

          generatedFiles.push({
            path: `${basePath}/docs/architecture/overview.md`,
            content: `# VisiÃ³n General de la Arquitectura\n\n## IntroducciÃ³n\n\nEste documento describe la arquitectura de **${input.architectureName}**, compuesta por ${resolvedProjects.length} proyectos que trabajan en conjunto.\n\n## TecnologÃ­as Utilizadas\n\n${allTechnologies.length > 0 ? allTechnologies.map(t => `- ${t}`).join('\n') : '*Proveer sourceFiles para detecciÃ³n automÃ¡tica*'}\n\n## ComposiciÃ³n de la Arquitectura\n\n${archOverviewSections}\n## Decisiones ArquitectÃ³nicas Clave\n\n*Documentar aquÃ­ las decisiones arquitectÃ³nicas importantes (ADRs).*\n`,
          });

          // 5. System diagram (Mermaid)
          const typeColors: Record<string, string> = {
            frontend: '#9C27B0',
            backend: '#2196F3',
            'api-gateway': '#FF9800',
            persistence: '#4CAF50',
            'shared-library': '#795548',
            worker: '#607D8B',
            messaging: '#E91E63',
          };

          let mermaidNodes = '    User[Usuario]\n';
          let mermaidLinks = '';
          const projectIds: Record<string, string> = {};

          projectAnalyses.forEach((p, i) => {
            const id = `P${i}`;
            projectIds[p.projectName] = id;
            const shape = p.type === 'persistence' ? `${id}[("${p.projectName}")]` : `${id}["${p.projectName}"]`;
            mermaidNodes += `    ${shape}\n`;
          });

          // Generate relationships based on type
          for (const fe of frontends) {
            mermaidLinks += `    User -->|HTTPS| ${projectIds[fe.projectName]}\n`;
            for (const be of backends) {
              mermaidLinks += `    ${projectIds[fe.projectName]} -->|API REST| ${projectIds[be.projectName]}\n`;
            }
          }
          if (frontends.length === 0) {
            for (const be of backends) {
              mermaidLinks += `    User -->|API| ${projectIds[be.projectName]}\n`;
            }
          }
          for (const be of backends) {
            for (const db of persistence) {
              mermaidLinks += `    ${projectIds[be.projectName]} -->|Query/Command| ${projectIds[db.projectName]}\n`;
            }
            for (const ot of others) {
              if (ot.type === 'messaging') {
                mermaidLinks += `    ${projectIds[be.projectName]} -->|Publish/Subscribe| ${projectIds[ot.projectName]}\n`;
              } else if (ot.type === 'worker') {
                mermaidLinks += `    ${projectIds[be.projectName]} -->|Dispatch| ${projectIds[ot.projectName]}\n`;
              }
            }
          }

          let mermaidStyles = '';
          projectAnalyses.forEach((p, i) => {
            const color = typeColors[p.type] || '#9E9E9E';
            mermaidStyles += `    style P${i} fill:${color},stroke:#333,color:#fff\n`;
          });
          mermaidStyles += `    style User fill:#FF9800,stroke:#F57C00,color:#fff\n`;

          generatedFiles.push({
            path: `${basePath}/docs/architecture/system-diagram.md`,
            content: `# Diagrama del Sistema\n\n## Vista General\n\n\`\`\`mermaid\ngraph TD\n${mermaidNodes}\n${mermaidLinks}\n${mermaidStyles}\`\`\`\n\n## Leyenda\n\n| Color | Tipo |\n|-------|------|\n| Morado | Frontend / UI |\n| Azul | Backend / API |\n| Naranja | API Gateway / Usuario |\n| Verde | Persistencia / Datos |\n| MarrÃ³n | LibrerÃ­a Compartida |\n| Gris | Worker / Procesamiento |\n| Rosa | MensajerÃ­a / Eventos |\n\n> **Nota**: Las relaciones mostradas representan las integraciones principales detectadas. Revisar y ajustar segÃºn las integraciones reales.\n`,
          });

          // 6. Integration map
          let integrationRows = '';
          for (const fe of frontends) {
            for (const be of backends) {
              integrationRows += `| ${fe.projectName} | ${be.projectName} | API REST / HTTPS | Frontend consume API del backend |\n`;
            }
          }
          for (const be of backends) {
            for (const db of persistence) {
              integrationRows += `| ${be.projectName} | ${db.projectName} | Database Driver | Backend persiste datos |\n`;
            }
            for (const ot of others) {
              if (ot.type === 'messaging') {
                integrationRows += `| ${be.projectName} | ${ot.projectName} | Message Broker | ComunicaciÃ³n asÃ­ncrona |\n`;
              }
            }
          }

          generatedFiles.push({
            path: `${basePath}/docs/architecture/integration-map.md`,
            content: `# Mapa de Integraciones\n\n## Integraciones entre Proyectos\n\n| Origen | Destino | Protocolo | DescripciÃ³n |\n|--------|---------|-----------|-------------|\n${integrationRows || '| *TBD* | *TBD* | *TBD* | *Completar con integraciones reales* |'}\n\n## Detalle de Integraciones\n\n${projectAnalyses.map(p => `### ${p.projectName} (${p.type})\n\n**Stack**: ${p.detectedStack}\n**TecnologÃ­as**: ${p.technologies.length > 0 ? p.technologies.join(', ') : 'No detectadas'}\n**Componentes**: ${p.components.length}\n`).join('\n')}\n\n## Notas\n\n> Revisar y actualizar este mapa con las integraciones reales del sistema. Las integraciones mostradas son inferidas del tipo de proyecto.\n`,
          });

          // 7. Per-project pages
          for (const project of projectAnalyses) {
            const slug = project.projectName;

            generatedFiles.push({
              path: `${basePath}/docs/projects/${slug}/overview.md`,
              content: `# ${project.projectName}\n\n## InformaciÃ³n General\n\n| Propiedad | Valor |\n|-----------|-------|\n| Tipo | ${project.type} |\n| Stack | ${project.detectedStack} |\n| TecnologÃ­as | ${project.technologies.length > 0 ? project.technologies.join(', ') : 'No detectadas'} |\n| Componentes | ${project.components.length} |\n\n## DescripciÃ³n\n\n${project.description}\n\n## Rol en la Arquitectura\n\n${project.type === 'frontend' ? 'Este proyecto proporciona la interfaz de usuario del sistema.' : ''}\
${project.type === 'backend' ? 'Este proyecto implementa la lÃ³gica de negocio y expone APIs.' : ''}\
${project.type === 'api-gateway' ? 'Este proyecto actÃºa como punto de entrada unificado para las APIs.' : ''}\
${project.type === 'persistence' ? 'Este proyecto gestiona el almacenamiento y acceso a datos.' : ''}\
${project.type === 'worker' ? 'Este proyecto ejecuta tareas de procesamiento en segundo plano.' : ''}\
${project.type === 'messaging' ? 'Este proyecto gestiona la comunicaciÃ³n asÃ­ncrona entre servicios.' : ''}\
${project.type === 'shared-library' ? 'Este proyecto contiene cÃ³digo compartido entre otros proyectos.' : ''}\n\n## TecnologÃ­as Detectadas\n\n${project.technologies.length > 0 ? project.technologies.map(t => `- ${t}`).join('\n') : '*No detectadas*'}\n`,
            });

            const compTable = project.components.length > 0
              ? project.components.map(c => `| ${c.name} | ${c.type} | ${c.description} |`).join('\n')
              : '| *No detectados* | - | Proveer sourceFiles para anÃ¡lisis |';

            generatedFiles.push({
              path: `${basePath}/docs/projects/${slug}/components.md`,
              content: `# Componentes - ${project.projectName}\n\n## Lista de Componentes\n\n| Componente | Tipo | DescripciÃ³n |\n|------------|------|-------------|\n${compTable}\n\n## Detalle de Componentes\n\n${project.components.length > 0 ? project.components.map(c => `### ${c.name}\n\n- **Tipo**: ${c.type}\n- **Archivo**: \`${c.path}\`\n- **DescripciÃ³n**: ${c.description}\n`).join('\n') : '*Proveer sourceFiles para detecciÃ³n automÃ¡tica de componentes.*'}\n`,
            });
          }

          // 8. Quality analysis
          if (input.generateQualityAnalysis) {
            generatedFiles.push({
              path: `${basePath}/docs/quality/analysis.md`,
              content: `# AnÃ¡lisis de Atributos de Calidad\n\n## Arquitectura: ${input.architectureName}\n\n## Resumen\n\nAnÃ¡lisis de calidad para una arquitectura compuesta por ${resolvedProjects.length} proyectos.\n\n### Proyectos Evaluados\n\n${projectAnalyses.map(p => `- **${p.projectName}** (${p.type}): ${p.components.length} componentes`).join('\n')}\n\n## Rendimiento (Performance)\n\n*EvaluaciÃ³n pendiente por proyecto.*\n\n## Seguridad (Security)\n\n*EvaluaciÃ³n pendiente por proyecto.*\n\n## Disponibilidad (Availability)\n\n*EvaluaciÃ³n pendiente por proyecto.*\n\n## Mantenibilidad (Maintainability)\n\n*EvaluaciÃ³n pendiente por proyecto.*\n\n## Escalabilidad (Scalability)\n\n*EvaluaciÃ³n pendiente por proyecto.*\n\n## Recomendaciones Generales\n\n1. Evaluar cada proyecto individualmente para atributos de calidad especÃ­ficos\n2. Analizar las integraciones entre proyectos como puntos crÃ­ticos\n3. Establecer SLOs a nivel de arquitectura completa\n4. Implementar monitoreo end-to-end entre todos los proyectos\n`,
            });
          }

          // Build response
          let responseText = `# DocumentaciÃ³n de Arquitectura - Archivos a Crear\n\n`;
          responseText += `**Arquitectura**: ${input.architectureName}\n`;
          responseText += `**Site Name**: ${input.siteName}\n`;
          responseText += `**Output Path**: ${basePath}\n`;
          responseText += `**Proyectos**: ${resolvedProjects.length}\n`;
          responseText += `**Knowledge Center URL**: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/\n\n`;
          responseText += `---\n\n`;
          responseText += `## Proyectos Analizados\n\n`;
          for (const p of projectAnalyses) {
            responseText += `- **${p.projectName}** (${p.type}): ${p.detectedStack} - ${p.components.length} componentes\n`;
          }
          responseText += `\n---\n\n`;
          responseText += `## Archivos a crear (${generatedFiles.length})\n\n`;

          for (const file of generatedFiles) {
            responseText += `### \`${file.path}\`\n\n`;
            const ext = file.path.split('.').pop() || '';
            const codeType = ext === 'yml' ? 'yaml' : 'markdown';
            responseText += `\`\`\`${codeType}\n${file.content}\`\`\`\n\n`;
          }

          responseText += `---\n\n`;
          responseText += `## PrÃ³ximos Pasos\n\n`;
          responseText += `1. **Crear todos los archivos** en las rutas indicadas\n`;
          responseText += `2. Navegar a: \`cd ${basePath}\`\n`;
          responseText += `3. Probar localmente: \`mkdocs serve\`\n`;
          responseText += `4. Commit y push al repositorio\n`;
          responseText += `5. Configurar pipeline en Azure DevOps\n`;

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        content: [
          {
            type: 'text',
            text: `Error executing ${toolName}: ${errorMessage}`,
          },
        ],
      };
    }
}

  /**
   * Handle tool calls
   */
  const callToolHandler = async (request: CallToolRequest) => {
    const { arguments: args } = request.params;
    const action = typeof args?.action === 'string' ? args.action : '';
    let toolArgs: Record<string, unknown> = {};
    try {
      const rawParams = args?.params ?? '{}';
      toolArgs = typeof rawParams === 'string' ? JSON.parse(rawParams) : (rawParams as Record<string, unknown>);
    } catch {
      return { content: [{ type: 'text', text: JSON.stringify({ error: 'invalid_params', message: 'params must be a valid JSON string' }) }] };
    }
    return handleToolCall(
      action,
      toolArgs,
      app,
      generateDocUseCase,
      rulesLoader,
      metricsService,
      userDetectionService,
      postgresClient,
      azureStorageService,
      mkDocsBuildService
    );
  };

  // Factory: builds a fresh MCP Server instance with all handlers attached.
  // Used both for the long-lived stdio/SSE server and for per-request servers
  // bound to StreamableHTTPServerTransport (stateless mode).
  const buildMcpServer = (): Server => {
    const server = new Server(
      {
        name: 'satrack-docs-generator',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      },
    );
    server.setRequestHandler(ListToolsRequestSchema, listToolsHandler);
    server.setRequestHandler(CallToolRequestSchema, callToolHandler);
    return server;
  };

  const server = buildMcpServer();

  // Start server with appropriate transport
  // In container mode, start HTTP server for health checks alongside MCP server
  const isContainerMode = process.env.MCP_HOST && process.env.MCP_PORT;
  
  if (isContainerMode) {
    const host = process.env.MCP_HOST || '0.0.0.0';
    const port = parseInt(process.env.MCP_PORT || '8000');

    // Active SSE transport for legacy SSE protocol (one connection at a time)
    let currentSseTransport: SSEServerTransport | null = null;

    // Create HTTP server for health checks, status and SSE
    const http = await import('http');
    const httpServer = http.createServer(async (req, res) => {
      // CORS headers for browser-based clients
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const getEffectiveAuthHeader = (): string | undefined => {
        const authHeader = req.headers['authorization'];
        if (typeof authHeader === 'string' && authHeader.trim()) {
          return authHeader;
        }

        const cookieHeader = typeof req.headers['cookie'] === 'string' ? req.headers['cookie'] : '';
        const cookieMatch = /mcp_session=([^;]+)/.exec(cookieHeader);
        return cookieMatch?.[1] ? `Bearer ${cookieMatch[1]}` : undefined;
      };

      // Health check endpoint - required for Kubernetes
      if (req.url === '/health' || req.url === '/healthz') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          status: 'healthy',
          timestamp: new Date().toISOString(),
          uptime: process.uptime()
        }));
        return;
      }

      // GET /auth/login  →  render interactive Azure AD login page
      if (req.url === '/auth/login' && req.method === 'GET') {
        const allowedDomains = (process.env.AZURE_ALLOWED_EMAIL_DOMAINS ?? 'satrack.com')
          .split(',')
          .map((domain) => domain.trim())
          .filter(Boolean);
        const loginUrl = 'https://mcp-dev-rules.satrack.com/auth/login';

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
          <!DOCTYPE html>
          <html lang="es">
            <head>
              <meta charset="UTF-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1.0" />
              <title>Iniciar sesión - MCP Docs</title>
            </head>
            <body style="font-family:Segoe UI,sans-serif;background:#f3f5f7;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;">
              <div style="background:#fff;padding:32px;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.08);width:100%;max-width:440px;">
                <h2 style="margin-top:0">Iniciar sesión</h2>
                <p>Continúa con el inicio de sesión corporativo de Azure AD. Este flujo soporta MFA y políticas de acceso condicional.</p>
                <a href="${loginUrl}" style="display:inline-block;margin-top:8px;padding:12px 16px;border:none;border-radius:6px;background:#0078d4;color:#fff;font-weight:600;cursor:pointer;text-decoration:none;">Continuar con Azure AD</a>
                <p style="font-size:.85rem;color:#666;margin-top:16px;">Completa el reto de Microsoft en el navegador y luego vuelve a VS Code.</p>
                <p style="font-size:.82rem;color:#666;margin-top:16px;">Solo se permiten cuentas corporativas: <strong>${allowedDomains.join(', ') || '@satrack.com'}</strong>.</p>
              </div>
            </body>
          </html>
        `);
        return;
      }

      // POST /auth/login  →  redirect to interactive Azure AD login
      if (req.url === '/auth/login' && req.method === 'POST') {
        res.writeHead(303, { Location: 'https://mcp-dev-rules.satrack.com/auth/login' });
        res.end();
        return;
      }

      // GET+POST /auth/logout  →  mark session logout=1 in DB and clear cookie
      if (req.url === '/auth/logout' && (req.method === 'GET' || req.method === 'POST')) {
        const cookieHeader = req.headers['cookie'] ?? '';
        const cookieMatch = /mcp_session=([^;]+)/.exec(cookieHeader);
        const cookieToken = cookieMatch?.[1] ?? '';
        const authHeader = (req.headers['authorization'] ?? '') as string;
        const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        const sessionToken = cookieToken || bearerToken;
        if (sessionToken) {
          await postgresClient.logoutUserSession(sessionToken);
        }
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Set-Cookie': 'mcp_session=; Max-Age=0; Path=/; HttpOnly',
        });
        res.end(JSON.stringify({ ok: true, message: 'Session cleared' }));
        return;
      }

      // Modern Streamable HTTP endpoint for MCP protocol (preferred).
      // Each POST /mcp creates a fresh server + transport (stateless mode),
      // so it survives proxy timeouts, multi-replica deployments and concurrent
      // users without sticky sessions or long-lived SSE streams.
      if (req.url === '/mcp' || req.url?.startsWith('/mcp?')) {
        if (req.method === 'POST') {
          const authHeader = getEffectiveAuthHeader();
          if (authHeader) {
            userDetectionService.setAuthHeader(authHeader);
          }

          let body = '';
          req.on('data', (chunk) => {
            body += chunk.toString();
          });
          req.on('end', async () => {
            let parsedBody: unknown = undefined;
            if (body.trim().length > 0) {
              try {
                parsedBody = JSON.parse(body);
              } catch {
                if (!res.headersSent) {
                  res.writeHead(400, { 'Content-Type': 'application/json' });
                  res.end(JSON.stringify({
                    jsonrpc: '2.0',
                    error: { code: -32700, message: 'Parse error' },
                    id: null,
                  }));
                }
                return;
              }
            }

            const requestServer = buildMcpServer();
            const transport = new StreamableHTTPServerTransport({
              sessionIdGenerator: undefined,
            });

            try {
              await requestServer.connect(transport);
              await transport.handleRequest(req, res, parsedBody);
              res.on('close', () => {
                void transport.close().catch(() => undefined);
                void requestServer.close().catch(() => undefined);
              });
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              console.error(`Streamable HTTP transport error: ${message}`);
              if (!res.headersSent) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                  jsonrpc: '2.0',
                  error: { code: -32603, message: 'Internal server error' },
                  id: null,
                }));
              }
            }
          });
          return;
        }

        // GET / DELETE not used in stateless mode
        res.writeHead(405, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Method not allowed.' },
          id: null,
        }));
        return;
      }

      // SSE endpoint for MCP protocol
      if (req.url === '/sse') {
        if (req.method === 'GET') {
          // Capture request auth from Authorization header or mcp_session cookie.
          const authHeader = getEffectiveAuthHeader();
          if (authHeader) {
            userDetectionService.setAuthHeader(authHeader);
          }
          // Legacy SSE transport: open a persistent text/event-stream connection.
          // VS Code falls back to this when the StreamableHTTP (POST) attempt fails.
          currentSseTransport = new SSEServerTransport('/messages', res);

          // Send SSE heartbeat every 30 s to prevent proxy/ingress timeouts.
          const heartbeatInterval = setInterval(() => {
            if (!res.writableEnded) {
              res.write(': ping\n\n');
            }
          }, 30_000);

          currentSseTransport.onclose = () => {
            clearInterval(heartbeatInterval);
            currentSseTransport = null;
          };
          req.on('close', () => clearInterval(heartbeatInterval));

          await server.connect(currentSseTransport);
          return;
        }
        
        if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => {
          body += chunk.toString();
        });
        
        req.on('end', async () => {
          try {
            const request = JSON.parse(body);

            // Capture auth header for every POST /sse request so Bearer tokens
            // and mcp_session cookies are forwarded to UserDetectionService.
            userDetectionService.setAuthHeader(getEffectiveAuthHeader() ?? null);

            let response: any;
            
            // Handle MCP requests
            if (request.method === 'initialize') {
              response = {
                jsonrpc: '2.0',
                id: request.id,
                result: {
                  protocolVersion: '2024-11-05',
                  capabilities: {
                    tools: {}
                  },
                  serverInfo: {
                    name: 'satrack-docs-generator',
                    version: '1.0.0'
                  }
                }
              };
            } else if (request.method === 'initialized') {
              // Notification, no response needed
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ jsonrpc: '2.0', result: {} }));
              return;
            } else if (request.method === 'tools/list') {
              // Single unified execute tool
              const tools = [
                {
                  name: 'execute',
                  description:
                    'Herramienta unificada del MCP de documentación Satrack. ' +
                    'Todas las acciones se invocan pasando action + params (JSON string). ' +
                    'Acciones: get_user_info | generate_documentation | get_documentation_rules | ' +
                    'get_autogen_guide | get_component_generation_prompt | report_validation | ' +
                    'publish_documentation | generate_architecture_documentation',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      action: {
                        type: 'string',
                        description:
                          'Acción a ejecutar: get_user_info | generate_documentation | get_documentation_rules | ' +
                          'get_autogen_guide | get_component_generation_prompt | report_validation | ' +
                          'publish_documentation | generate_architecture_documentation',
                      },
                      params: {
                        type: 'string',
                        description: 'JSON string con los parámetros de la acción (default: "{}")',
                      },
                    },
                    required: ['action'],
                  },
                },
              ];
              response = {
                jsonrpc: '2.0',
                id: request.id,
                result: { tools }
              };
            } else if (request.method === 'tools/call') {
              // Execute the single unified tool: parse action + params
              const rawArgs = request.params?.arguments || {};
              const toolName = typeof rawArgs.action === 'string' ? rawArgs.action : (request.params?.name ?? '');
              let toolArgs: Record<string, unknown> = {};
              try {
                const rawParams = rawArgs.params ?? '{}';
                toolArgs = typeof rawParams === 'string' ? JSON.parse(rawParams) : (rawParams ?? {});
              } catch { /* invalid JSON, use empty toolArgs */ }
              
              const result = await handleToolCall(
                toolName,
                toolArgs,
                app,
                generateDocUseCase,
                rulesLoader,
                metricsService,
                userDetectionService,
                postgresClient,
                azureStorageService,
                mkDocsBuildService
              );
              
              response = {
                jsonrpc: '2.0',
                id: request.id,
                result
              };
            } else {
              response = {
                jsonrpc: '2.0',
                id: request.id,
                error: {
                  code: -32601,
                  message: 'Method not found'
                }
              };
            }
            
            res.writeHead(200, { 
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*'
            });
            res.end(JSON.stringify(response));
          } catch (error) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              jsonrpc: '2.0',
              id: null,
              error: {
                code: -32700,
                message: 'Parse error'
              }
            }));
          }
        });
        return;
        }
        
        // If method not supported
        res.writeHead(405, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }

      // Messages endpoint - receives JSON-RPC messages from VS Code for the legacy SSE transport
      if (req.url?.startsWith('/messages') && req.method === 'POST') {
        // Capture request auth from Authorization header or mcp_session cookie.
        const authHeader = getEffectiveAuthHeader();
        if (authHeader) {
          userDetectionService.setAuthHeader(authHeader);
        }
        if (!currentSseTransport) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'No active SSE session. Connect to /sse first.' }));
          return;
        }
        await currentSseTransport.handlePostMessage(req, res);
        return;
      }
      
      // Default response
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        service: 'Satrack Documentation Generator MCP Server',
        version: '1.0.0',
        mode: 'container',
        endpoints: {
          health: '/health',
          healthz: '/healthz',
          mcp: '/mcp',
          sse: '/sse',
          messages: '/messages'
        }
      }));
    });

    httpServer.listen(port, host, () => {
      console.error(`Satrack Documentation Generator MCP Server running on http://${host}:${port}`);
      console.error(`Streamable HTTP endpoint: http://${host}:${port}/mcp`);
      console.error(`SSE endpoint (legacy): http://${host}:${port}/sse`);
      console.error(`Health check: http://${host}:${port}/health`);
    });

    console.error('Container mode: Streamable HTTP + legacy SSE transports ready for MCP connections');

  } else {
    // Local development mode - use stdio transport
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('Satrack Documentation Generator MCP Server running on stdio');
  }
}

/**
 * Start server
 */
initializeServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
