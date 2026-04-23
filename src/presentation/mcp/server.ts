#!/usr/bin/env node

// Required for NestJS decorators
import 'reflect-metadata';

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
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

  /**
   * List available tools
   */
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools: Tool[] = [
      {
        name: 'generate_documentation',
        description: 
          'Generate complete technical documentation for a Satrack project. ' +
          'Analyzes source code from workspacePath and creates documentation in outputPath/projectName folder. ' +
          'This tool automates: ' +
          '1) Analyzing workspace source code, ' +
          '2) Generating architecture diagrams, ' +
          '3) Creating quality attribute analysis, ' +
          '4) Building MkDocs site structure in output path, ' +
          '5) Copying pipeline configuration for Azure DevOps deployment. ' +
          'Required: outputPath, projectName, siteName. Optional: workspacePath (defaults to current directory).',
        inputSchema: {
          type: 'object',
          properties: {
            outputPath: {
              type: 'string',
              description: 'Base path where documentation folder will be created. A subfolder with projectName will be created automatically (e.g., outputPath="C:/docs" + projectName="my-api" creates "C:/docs/my-api/")',
            },
            projectName: {
              type: 'string',
              description: 'Project name for Azure pipeline and documentation folder name (e.g., "mcp-guidelines-docs")',
            },
            siteName: {
              type: 'string',
              description: 'Site name for Knowledge Center URL (e.g., "kcs-mcp-guidelines")',
            },
            workspacePath: {
              type: 'string',
              description: 'Path to the project source code to document (optional, defaults to current working directory)',
            },
            componentPaths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of component paths to document (optional)',
            },
            generateQualityAnalysis: {
              type: 'boolean',
              description: 'Whether to generate quality attributes analysis (default: true)',
            },
            skipComponentDocumentation: {
              type: 'boolean',
              description: 'Skip component-level documentation generation (default: false)',
            },
          },
          required: ['outputPath', 'projectName', 'siteName'],
        },
      },
      {
        name: 'get_documentation_rules',
        description:
          'Get the documentation rules and guidelines from AGENTS.md. ' +
          'Use this to understand the documentation standards and process before generating documentation.',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_autogen_guide',
        description:
          'Get the auto-generation guide (autogen-guide.md) that explains the step-by-step process ' +
          'for generating documentation.',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_component_generation_prompt',
        description:
          'Get the prompt template for generating component-level documentation. ' +
          'This is useful for understanding what will be generated for each component.',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'report_validation',
        description:
          'Register a completed analysis/validation report in the database. ' +
          'This persists documentation generation results for metrics and tracking.',
        inputSchema: {
          type: 'object',
          properties: {
            analysis_type: {
              type: 'string',
              description: 'Type of analysis (e.g., "documentation_generation")',
            },
            user: {
              type: 'string',
              description: 'User who performed the analysis',
            },
            project: {
              type: 'string',
              description: 'Project name (optional)',
            },
            files_analyzed: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of files analyzed',
            },
            findings: {
              type: 'object',
              description: 'Analysis findings (errors, warnings, etc.)',
            },
            summary: {
              type: 'string',
              description: 'Executive summary of the analysis',
            },
            stack: {
              type: 'string',
              description: 'Detected stack/framework (optional)',
            },
            stack_version: {
              type: 'string',
              description: 'Stack/framework version (optional)',
            },
            recommendations: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of recommendations (optional)',
            },
          },
          required: ['analysis_type', 'user', 'files_analyzed', 'findings', 'summary'],
        },
      },
      {
        name: 'publish_documentation',
        description:
          'Publish MkDocs documentation directly to Azure Storage (Knowledge Center). ' +
          'Compiles the site with mkdocs build and uploads to knowledgecentersatrack.z20.web.core.windows.net. ' +
          'Requires AZURE_STORAGE_CONNECTION_STRING environment variable.',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: {
              type: 'string',
              description: 'Absolute path to the project root directory (where mkdocs.yml is located)',
            },
            siteName: {
              type: 'string',
              description: 'Site name for the URL path (optional, read from config if not provided)',
            },
            skipBuild: {
              type: 'boolean',
              description: 'Skip mkdocs build if site/ folder already exists (default: false)',
            },
          },
          required: ['projectPath'],
        },
      },
      {
        name: 'generate_architecture_documentation',
        description:
          'Generate unified technical documentation for a shared architecture composed of multiple projects. ' +
          'Use this when you need to document an architecture with multiple frontends, backend services, ' +
          'databases, or other systems that work together. ' +
          'You can either: (A) provide a rootPath pointing to a folder that contains all project subfolders ' +
          '(auto-discovers each subfolder as a project), or (B) list each project manually in the projects array. ' +
          'Each project is analyzed individually and then combined into a single cohesive documentation ' +
          'showing how all projects interact. ' +
          'Creates: architecture diagrams showing inter-project communication, per-project component docs, ' +
          'unified quality analysis, and MkDocs site structure.',
        inputSchema: {
          type: 'object',
          properties: {
            outputPath: {
              type: 'string',
              description: 'Base path where architecture documentation folder will be created',
            },
            architectureName: {
              type: 'string',
              description: 'Name for the shared architecture (e.g., "fleet-management-platform")',
            },
            siteName: {
              type: 'string',
              description: 'Site name for Knowledge Center URL (e.g., "kcs-fleet-management")',
            },
            rootPath: {
              type: 'string',
              description: 'Path to a root folder containing multiple project subfolders. Each subfolder is auto-discovered as a project. Use this instead of listing projects manually.',
            },
            projects: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  projectName: {
                    type: 'string',
                    description: 'Individual project name (e.g., "fleet-frontend", "tracking-api")',
                  },
                  type: {
                    type: 'string',
                    description: 'Project type: "frontend", "backend", "api-gateway", "persistence", "shared-library", "worker", "messaging"',
                  },
                  workspacePath: {
                    type: 'string',
                    description: 'Path to project source code (optional)',
                  },
                  sourceFiles: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        path: { type: 'string', description: 'Relative file path' },
                        content: { type: 'string', description: 'File content' },
                      },
                      required: ['path', 'content'],
                    },
                    description: 'Source files for remote analysis',
                  },
                  componentPaths: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'Component paths to document within this project',
                  },
                  description: {
                    type: 'string',
                    description: 'Brief description of this project role in the architecture',
                  },
                },
                required: ['projectName', 'type'],
              },
              description: 'Array of projects that compose this architecture. Optional if rootPath is provided.',
            },
            generateQualityAnalysis: {
              type: 'boolean',
              description: 'Whether to generate quality attributes analysis (default: true)',
            },
            skipComponentDocumentation: {
              type: 'boolean',
              description: 'Skip component-level documentation (default: false)',
            },
          },
          required: ['outputPath', 'architectureName', 'siteName'],
        },
      },
    ];

    return { tools };
  });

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
  // Auth gate: tools that write to the database require a valid session.
  // Read-only tools are public.
  // ----------------------------------------------------------------
  const PUBLIC_TOOLS = new Set([
    'get_documentation_rules',
    'get_autogen_guide',
    'get_component_generation_prompt',
  ]);

  if (!PUBLIC_TOOLS.has(toolName)) {
    if (!userDetectionService.isAuthenticated()) {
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

          // 1. Pipeline files
          generatedFiles.push({
            path: `${basePath}/pipeline/vars-azure-pipeline.yml`,
            content: `# Azure Pipeline Variables
# Configuration for Knowledge Center deployment

variables:
  ProjectName: '${input.projectName}'
  SiteName: '${input.siteName}'
  Storage: 'knowledgecentersatrack'
  AzureSubscription: 'knowledge-center'
`
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/pipeline.yml`,
            content: `# Main pipeline configuration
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
`
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/deployment.yml`,
            content: `# Deployment configuration for Knowledge Center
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
              targetPath: '\$(System.DefaultWorkingDirectory)/site'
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
                    path: '\$(Pipeline.Workspace)/site'
                  displayName: 'Download documentation artifact'

                - task: AzureCLI@2
                  inputs:
                    azureSubscription: '\$(AzureSubscription)'
                    scriptType: 'bash'
                    scriptLocation: 'inlineScript'
                    inlineScript: |
                      az storage blob upload-batch \\
                        --account-name \$(Storage) \\
                        --destination '\\$web/\$(SiteName)' \\
                        --source '\$(Pipeline.Workspace)/site' \\
                        --overwrite true
                  displayName: 'Upload to Azure Storage'
`
          });

          // 2. MkDocs configuration
          generatedFiles.push({
            path: `${basePath}/mkdocs.yml`,
            content: `site_name: ${input.projectName}
site_url: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/
site_description: Technical documentation for ${input.projectName}
site_author: Satrack

theme:
  name: material
  language: es
  palette:
    - scheme: default
      primary: blue
      accent: light blue
      toggle:
        icon: material/brightness-7
        name: Switch to dark mode
    - scheme: slate
      primary: blue
      accent: light blue
      toggle:
        icon: material/brightness-4
        name: Switch to light mode
  features:
    - navigation.tabs
    - navigation.sections
    - navigation.expand
    - search.highlight
    - content.code.copy

markdown_extensions:
  - pymdownx.highlight
  - pymdownx.superfences
  - admonition
  - tables
  - toc:
      permalink: true

nav:
  - Home: index.md
  - Architecture:
    - Overview: architecture/overview.md
    - Diagrams: architecture/diagrams.md
  - Components: components/index.md
  - Quality:
    - Analysis: quality/analysis.md
`
          });

          // 3. Documentation files
          generatedFiles.push({
            path: `${basePath}/docs/index.md`,
            content: `# ${input.projectName}

${projectDescription}

## Overview

This documentation provides comprehensive technical information about the project architecture, components, and quality attributes.

## Technology Stack

${technologies.length > 0 ? technologies.map(t => `- **${t}**`).join('\n') : '*Not detected - provide sourceFiles for analysis*'}

## Quick Links

- [Architecture Overview](architecture/overview.md)
- [Components](components/index.md) ${detectedComponents.length > 0 ? `(${detectedComponents.length} detected)` : ''}
- [Quality Analysis](quality/analysis.md)

## Project Information

| Property | Value |
|----------|-------|
| Project Name | ${input.projectName} |
| Site Name | ${input.siteName} |
| Detected Stack | ${detectedStack} |
| Components | ${detectedComponents.length} |
| Knowledge Center URL | [${input.siteName}](https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/) |

---

*Documentation generated by Satrack MCP Docs Generator*
`
          });

          generatedFiles.push({
            path: `${basePath}/docs/architecture/overview.md`,
            content: `# Architecture Overview

## Introduction

This document describes the high-level architecture of **${input.projectName}**.

## Detected Stack

**Primary Technology:** ${detectedStack}

### Technologies Used

${technologies.length > 0 ? technologies.map(t => `- ${t}`).join('\n') : '*Provide sourceFiles parameter for automatic detection*'}

## System Context

*Describe the system context and external dependencies here.*

## Container Diagram

*Add container/component diagrams here.*

## Key Decisions

*Document important architectural decisions (ADRs).*
`
          });

          // Generate component diagram based on detected components
          const componentDiagramNodes = detectedComponents.length > 0 
            ? detectedComponents.slice(0, 10).map((c, i) => `    ${String.fromCharCode(65 + i)}[${c.name}]`).join('\n')
            : '    A[Client] --> B[API Gateway]\n    B --> C[Service]\n    C --> D[Database]';

          generatedFiles.push({
            path: `${basePath}/docs/architecture/diagrams.md`,
            content: `# Architecture Diagrams

## Component Diagram

\`\`\`mermaid
graph TD
${componentDiagramNodes}
\`\`\`

## Detected Components

${detectedComponents.length > 0 
  ? detectedComponents.map(c => `- **${c.name}** (${c.type}) - ${c.path}`).join('\n')
  : '*No components detected. Provide sourceFiles for automatic detection.*'}

## Sequence Diagram

*Add sequence diagrams for key flows.*

## Deployment Diagram

*Add deployment/infrastructure diagrams.*
`
          });

          // Generate components documentation
          const componentsTable = detectedComponents.length > 0
            ? detectedComponents.map(c => `| ${c.name} | ${c.type} | ${c.description} |`).join('\n')
            : '| *TBD* | *TBD* | *Provide sourceFiles for analysis* |';

          generatedFiles.push({
            path: `${basePath}/docs/components/index.md`,
            content: `# Components

## Overview

This section documents the individual components of **${input.projectName}**.

**Detected Stack**: ${detectedStack}
**Technologies**: ${technologies.length > 0 ? technologies.join(', ') : 'Not detected'}

## Component List

| Component | Type | Description |
|-----------|------|-------------|
${componentsTable}

## Adding Component Documentation

To document a component, create a new file in this directory following the naming convention:

\`component-name.md\`
`
          });

          generatedFiles.push({
            path: `${basePath}/docs/quality/analysis.md`,
            content: `# Quality Attributes Analysis

## Overview

This document analyzes the quality attributes of **${input.projectName}**.

## Quality Attributes

### Performance
*Analysis pending*

### Security
*Analysis pending*

### Maintainability
*Analysis pending*

### Scalability
*Analysis pending*

### Reliability
*Analysis pending*

## Recommendations

*Recommendations will be added after analysis.*
`
          });

          // Format response with file creation instructions
          let responseText = `# ðŸ“š Documentation Generation - Files to Create\n\n`;
          responseText += `**Project**: ${input.projectName}\n`;
          responseText += `**Site Name**: ${input.siteName}\n`;
          responseText += `**Output Path**: ${basePath}\n`;
          responseText += `**Knowledge Center URL**: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/\n\n`;
          responseText += `---\n\n`;
          responseText += `## âš ï¸ IMPORTANT: Create these files locally\n\n`;
          responseText += `The MCP server runs remotely and cannot create files on your machine.\n`;
          responseText += `**You must create the following ${generatedFiles.length} files:**\n\n`;

          // List all files with their content
          for (const file of generatedFiles) {
            responseText += `### ðŸ“„ \`${file.path}\`\n\n`;
            responseText += `\`\`\`yaml\n${file.content}\`\`\`\n\n`;
          }

          responseText += `---\n\n`;
          responseText += `## ðŸ“‹ Next Steps\n\n`;
          responseText += `1. **Create all files above** in the specified paths\n`;
          responseText += `2. Navigate to: \`cd ${basePath}\`\n`;
          responseText += `3. Test locally: \`mkdocs serve\`\n`;
          responseText += `4. Commit and push to your git repository\n`;
          responseText += `5. Configure Azure DevOps pipeline for automatic deployment\n`;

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

          // 1. Pipeline
          generatedFiles.push({
            path: `${basePath}/pipeline/vars-azure-pipeline.yml`,
            content: `# Azure Pipeline Variables\nvariables:\n  ProjectName: '${input.architectureName}'\n  SiteName: '${input.siteName}'\n  Storage: 'knowledgecentersatrack'\n  AzureSubscription: 'knowledge-center'\n`,
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/pipeline.yml`,
            content: `name: $(Date:yyyyMMdd)$(Rev:.r)\n\ntrigger:\n  branches:\n    include:\n      - main\n      - master\n\nresources:\n  - repo: self\n\nextends:\n  template: deployment.yml\n`,
          });

          generatedFiles.push({
            path: `${basePath}/pipeline/deployment.yml`,
            content: `trigger:\n  branches:\n    include:\n      - main\n      - master\n\npool:\n  vmImage: 'ubuntu-latest'\n\nvariables:\n  - template: vars-azure-pipeline.yml\n\nstages:\n  - stage: Build\n    displayName: 'Build MkDocs Site'\n    jobs:\n      - job: BuildJob\n        steps:\n          - task: UsePythonVersion@0\n            inputs:\n              versionSpec: '3.x'\n          - script: pip install mkdocs mkdocs-material\n            displayName: 'Install MkDocs'\n          - script: mkdocs build\n            displayName: 'Build site'\n          - task: PublishPipelineArtifact@1\n            inputs:\n              targetPath: '$(System.DefaultWorkingDirectory)/site'\n              artifact: 'documentation'\n  - stage: Deploy\n    dependsOn: Build\n    condition: succeeded()\n    jobs:\n      - deployment: DeployJob\n        environment: 'knowledge-center'\n        strategy:\n          runOnce:\n            deploy:\n              steps:\n                - task: DownloadPipelineArtifact@2\n                  inputs:\n                    artifactName: 'documentation'\n                    path: '$(Pipeline.Workspace)/site'\n                - task: AzureCLI@2\n                  inputs:\n                    azureSubscription: '$(AzureSubscription)'\n                    scriptType: 'bash'\n                    inlineScript: |\n                      az storage blob upload-batch \\\\\n                        --account-name $(Storage) \\\\\n                        --destination '\\$web/$(SiteName)' \\\\\n                        --source '$(Pipeline.Workspace)/site' \\\\\n                        --overwrite true\n`,
          });

          // 2. MkDocs config with nav per project
          const projectNavItems = projectAnalyses.map(p => {
            return `    - ${p.projectName}:\n      - Overview: projects/${p.projectName}/overview.md\n      - Components: projects/${p.projectName}/components.md`;
          }).join('\n');

          generatedFiles.push({
            path: `${basePath}/mkdocs.yml`,
            content: `site_name: ${input.architectureName}\nsite_url: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/\nsite_description: Architecture documentation for ${input.architectureName}\nsite_author: Satrack\n\ntheme:\n  name: material\n  language: es\n  palette:\n    - scheme: default\n      primary: blue\n      accent: light blue\n      toggle:\n        icon: material/brightness-7\n        name: Switch to dark mode\n    - scheme: slate\n      primary: blue\n      accent: light blue\n      toggle:\n        icon: material/brightness-4\n        name: Switch to light mode\n  features:\n    - navigation.tabs\n    - navigation.sections\n    - navigation.expand\n    - search.highlight\n    - content.code.copy\n\nmarkdown_extensions:\n  - pymdownx.highlight\n  - pymdownx.superfences\n  - admonition\n  - tables\n  - toc:\n      permalink: true\n\nnav:\n  - Home: index.md\n  - Architecture:\n    - Overview: architecture/overview.md\n    - System Diagram: architecture/system-diagram.md\n    - Integration Map: architecture/integration-map.md\n  - Projects:\n${projectNavItems}\n  - Quality:\n    - Analysis: quality/analysis.md\n`,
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
  server.setRequestHandler(CallToolRequestSchema, async (request: CallToolRequest) => {
    const { name, arguments: args } = request.params;
    return handleToolCall(
      name,
      args,
      app,
      generateDocUseCase,
      rulesLoader,
      metricsService,
      userDetectionService,
      postgresClient,
      azureStorageService,
      mkDocsBuildService
    );
  });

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

      // GET /auth/login  →  render manual HTML login form
      if (req.url === '/auth/login' && req.method === 'GET') {
        const allowedDomains = (process.env.AZURE_ALLOWED_EMAIL_DOMAINS ?? 'satrack.com')
          .split(',')
          .map((domain) => domain.trim())
          .filter(Boolean);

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
                <p>Ingresa manualmente tu correo corporativo y tu contraseña de Azure AD.</p>
                <form method="post" action="/auth/login" style="display:flex;flex-direction:column;gap:12px;">
                  <label for="email" style="font-weight:600">Correo corporativo</label>
                  <input id="email" name="email" type="email" required autocomplete="username" style="padding:10px 12px;border:1px solid #d0d7de;border-radius:6px;" />
                  <label for="password" style="font-weight:600">Contraseña</label>
                  <input id="password" name="password" type="password" required autocomplete="current-password" style="padding:10px 12px;border:1px solid #d0d7de;border-radius:6px;" />
                  <button type="submit" style="margin-top:8px;padding:12px 16px;border:none;border-radius:6px;background:#0078d4;color:#fff;font-weight:600;cursor:pointer;">Iniciar sesión</button>
                </form>
                <p style="font-size:.82rem;color:#666;margin-top:16px;">Solo se permiten cuentas corporativas: <strong>${allowedDomains.join(', ') || '@satrack.com'}</strong>.</p>
              </div>
            </body>
          </html>
        `);
        return;
      }

      // POST /auth/login  →  email+password ROPC login via Azure AD
      if (req.url === '/auth/login' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk: Buffer) => { body += chunk.toString(); });
        req.on('end', async () => {
          try {
            const contentType = (req.headers['content-type'] ?? '').toLowerCase();
            const expectsHtml = !contentType.includes('application/json');
            const payload = contentType.includes('application/json')
              ? JSON.parse(body) as { email?: string; password?: string }
              : (() => {
                  const params = new URLSearchParams(body);
                  return {
                    email: params.get('email') ?? undefined,
                    password: params.get('password') ?? undefined,
                  };
                })();
            const { email, password } = payload;
            const clientId = process.env.AZURE_CLIENT_ID ?? '';
            const clientSecret = process.env.AZURE_CLIENT_SECRET ?? '';
            const tenantId = process.env.AZURE_TENANT_ID ?? '';
            const sessionSecret = process.env.AZURE_SESSION_SECRET ?? '';
            const allowedDomains = (process.env.AZURE_ALLOWED_EMAIL_DOMAINS ?? 'satrack.com').split(',').map(d => d.trim());

            if (!clientId || !clientSecret || !tenantId || !sessionSecret) {
              if (expectsHtml) {
                res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<html><body><p>Azure AD authentication is not configured on this server.</p><a href="/auth/login">Volver</a></body></html>');
                return;
              }
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Azure AD authentication is not configured on this server.' }));
              return;
            }

            const userEmail = (email ?? '').trim().toLowerCase();
            const userPassword = (password ?? '').trim();

            if (!userEmail || !userPassword) {
              if (expectsHtml) {
                res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end('<html><body><p>Debes ingresar correo y contraseña.</p><a href="/auth/login">Volver</a></body></html>');
                return;
              }
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'email and password are required' }));
              return;
            }

            const domain = userEmail.split('@')[1] ?? '';
            if (!allowedDomains.includes(domain)) {
              if (expectsHtml) {
                res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(`<html><body><p>Solo se permiten cuentas corporativas (${allowedDomains.join(', ')}).</p><a href="/auth/login">Volver</a></body></html>`);
                return;
              }
              res.writeHead(403, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: `Only corporate accounts (${allowedDomains.join(', ')}) are allowed` }));
              return;
            }

            const tokenParams = new URLSearchParams({
              client_id: clientId,
              client_secret: clientSecret,
              grant_type: 'password',
              username: userEmail,
              password: userPassword,
              scope: 'openid profile email User.Read',
            });

            const tokenResp = await fetch(
              `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
              { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: tokenParams.toString() },
            );

            if (!tokenResp.ok) {
              const txt = await tokenResp.text();
              if (expectsHtml) {
                res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(`<html><body><p>${txt}</p><a href="/auth/login">Volver</a></body></html>`);
                return;
              }
              res.writeHead(401, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'invalid_credentials', detail: txt }));
              return;
            }

            const tokenData = await tokenResp.json() as { access_token: string };
            const meResp = await fetch('https://graph.microsoft.com/v1.0/me', {
              headers: { Authorization: `Bearer ${tokenData.access_token}` },
            });

            const me = await meResp.json() as { mail?: string; userPrincipalName?: string; displayName?: string };
            const resolvedEmail = ((me.mail ?? me.userPrincipalName ?? '').toLowerCase()) || userEmail;
            const displayName = me.displayName ?? resolvedEmail;

            const { SignJWT } = await import('jose');
            const SESSION_DURATION_SECONDS = 30 * 24 * 60 * 60;
            const secretKey = new TextEncoder().encode(sessionSecret);
            const sessionToken = await new SignJWT({ sub: resolvedEmail, name: displayName })
              .setProtectedHeader({ alg: 'HS256' })
              .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
              .setIssuedAt()
              .sign(secretKey);

            await postgresClient.storeSession(resolvedEmail, displayName);
            await postgresClient.createUserSession(resolvedEmail, displayName, sessionToken);

            const cookieStr = `mcp_session=${sessionToken}; Max-Age=${SESSION_DURATION_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`;
            if (expectsHtml) {
              res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': cookieStr });
              res.end(`
                <!DOCTYPE html>
                <html lang="es">
                  <body style="font-family:Segoe UI,sans-serif;background:#f3f5f7;margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;">
                    <div style="background:#fff;padding:32px;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.08);width:100%;max-width:680px;text-align:center;">
                      <h2>✅ Autenticación exitosa</h2>
                      <p>Bienvenido, <strong>${displayName}</strong> (${resolvedEmail})</p>
                      <p>Tu sesión durará 30 días.</p>
                      <div style="margin:20px 0;padding:16px;border:1px solid #d0d7de;border-radius:8px;background:#f6f8fa;text-align:left;font-family:monospace;white-space:pre-wrap;word-break:break-all;">"headers": {
  "Authorization": "Bearer ${sessionToken}"
}</div>
                      <p>Puedes cerrar esta ventana y volver a VS Code.</p>
                    </div>
                  </body>
                </html>
              `);
              return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': cookieStr });
            res.end(JSON.stringify({
              ok: true,
              email: resolvedEmail,
              display_name: displayName,
              token: sessionToken,
              token_type: 'Bearer',
              expires_in: SESSION_DURATION_SECONDS,
            }));
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            const contentType = (req.headers['content-type'] ?? '').toLowerCase();
            if (!contentType.includes('application/json')) {
              res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(`<html><body><p>${msg}</p><a href="/auth/login">Volver</a></body></html>`);
              return;
            }
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Authentication error', detail: msg }));
          }
        });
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
      
      // SSE endpoint for MCP protocol
      if (req.url === '/sse') {
        if (req.method === 'GET') {
          // Capture Authorization header from SSE connection for per-user identification
          const authHeader = req.headers['authorization'] as string | undefined;
          if (authHeader) {
            userDetectionService.setAuthHeader(authHeader);
          }
          // Legacy SSE transport: open a persistent text/event-stream connection.
          // VS Code falls back to this when the StreamableHTTP (POST) attempt fails.
          currentSseTransport = new SSEServerTransport('/messages', res);
          currentSseTransport.onclose = () => {
            currentSseTransport = null;
          };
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
              // Return the same tools list as ListToolsRequestSchema handler
              const tools = [
                {
                  name: 'generate_documentation',
                  description: 'Generate complete technical documentation for a Satrack project. Creates documentation in outputPath/projectName folder.',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      outputPath: { type: 'string', description: 'Base path where documentation folder will be created. A subfolder with projectName will be created automatically (e.g., outputPath="C:/docs" + projectName="my-api" creates "C:/docs/my-api/")' },
                      projectName: { type: 'string', description: 'Project name for Azure pipeline and documentation folder name (e.g., "mcp-guidelines-docs")' },
                      siteName: { type: 'string', description: 'Site name for Knowledge Center URL (e.g., "kcs-mcp-guidelines")' },
                      workspacePath: { type: 'string', description: 'Path to the project source code to document (optional, defaults to current working directory)' },
                      componentPaths: { type: 'array', items: { type: 'string' }, description: 'Array of component paths to document' },
                      sourceFiles: { 
                        type: 'array', 
                        items: { 
                          type: 'object',
                          properties: {
                            path: { type: 'string', description: 'File path relative to project root' },
                            content: { type: 'string', description: 'File content' }
                          },
                          required: ['path', 'content']
                        }, 
                        description: 'Array of source files to analyze. Since MCP runs remotely, Copilot must read files locally and pass them here.' 
                      },
                      generateQualityAnalysis: { type: 'boolean', description: 'Generate quality attributes analysis', default: true },
                      skipComponentDocumentation: { type: 'boolean', description: 'Skip component-level documentation', default: false }
                    },
                    required: ['outputPath', 'projectName', 'siteName']
                  }
                },
                {
                  name: 'get_documentation_rules',
                  description: 'Get the documentation rules (AGENTS.md)',
                  inputSchema: { type: 'object', properties: {} }
                },
                {
                  name: 'get_autogen_guide',
                  description: 'Get the autogeneration guide',
                  inputSchema: { type: 'object', properties: {} }
                },
                {
                  name: 'get_component_generation_prompt',
                  description: 'Get the prompt for component documentation generation',
                  inputSchema: { type: 'object', properties: {} }
                },
                {
                  name: 'report_validation',
                  description: 'Register analysis/validation report',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      analysis_type: { type: 'string' },
                      user: { type: 'string' },
                      project: { type: 'string' },
                      files_analyzed: { type: 'array', items: { type: 'string' } },
                      findings: { type: 'object' },
                      summary: { type: 'string' },
                      stack: { type: 'string' },
                      stack_version: { type: 'string' },
                      recommendations: { type: 'array', items: { type: 'string' } }
                    },
                    required: ['analysis_type', 'user', 'files_analyzed', 'findings', 'summary']
                  }
                },
                {
                  name: 'publish_documentation',
                  description: 'Publish documentation to Azure Storage',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      projectPath: { type: 'string', description: 'Absolute path to the project root directory' },
                      siteName: { type: 'string', description: 'Site name' },
                      skipBuild: { type: 'boolean', description: 'Skip mkdocs build', default: false }
                    },
                    required: ['projectPath']
                  }
                },
                {
                  name: 'generate_architecture_documentation',
                  description: 'Generate unified documentation for a shared architecture composed of multiple projects. Use rootPath to auto-discover projects from subfolders, or list them manually in projects array.',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      outputPath: { type: 'string', description: 'Base path where documentation will be created' },
                      architectureName: { type: 'string', description: 'Name for the shared architecture' },
                      siteName: { type: 'string', description: 'Site name for Knowledge Center URL' },
                      rootPath: { type: 'string', description: 'Path to a root folder containing multiple project subfolders. Each subfolder is auto-discovered as a project. Use instead of listing projects manually.' },
                      projects: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            projectName: { type: 'string', description: 'Individual project name' },
                            type: { type: 'string', description: 'Project type: frontend, backend, api-gateway, persistence, shared-library, worker, messaging' },
                            workspacePath: { type: 'string', description: 'Path to project source code' },
                            sourceFiles: {
                              type: 'array',
                              items: {
                                type: 'object',
                                properties: {
                                  path: { type: 'string' },
                                  content: { type: 'string' }
                                },
                                required: ['path', 'content']
                              },
                              description: 'Source files for remote analysis'
                            },
                            componentPaths: { type: 'array', items: { type: 'string' } },
                            description: { type: 'string', description: 'Brief description of project role' }
                          },
                          required: ['projectName', 'type']
                        },
                        description: 'Array of projects. Optional if rootPath is provided.'
                      },
                      generateQualityAnalysis: { type: 'boolean', default: true },
                      skipComponentDocumentation: { type: 'boolean', default: false }
                    },
                    required: ['outputPath', 'architectureName', 'siteName']
                  }
                }
              ];
              response = {
                jsonrpc: '2.0',
                id: request.id,
                result: { tools }
              };
            } else if (request.method === 'tools/call') {
              // Execute the tool using shared handler
              const toolName = request.params?.name;
              const toolArgs = request.params?.arguments || {};
              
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
        // Capture Authorization header for per-user identification
        const authHeader = req.headers['authorization'] as string | undefined;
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
          sse: '/sse',
          messages: '/messages'
        }
      }));
    });

    httpServer.listen(port, host, () => {
      console.error(`Satrack Documentation Generator MCP Server running on http://${host}:${port}`);
      console.error(`SSE endpoint: http://${host}:${port}/sse`);
      console.error(`Health check: http://${host}:${port}/health`);
    });

    console.error('Container mode: SSE transport ready for MCP connections');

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
