#!/usr/bin/env node

// Required for NestJS decorators
import 'reflect-metadata';

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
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

// Input schema for identify tool
const IdentifyInputSchema = z.object({
  user: z.string().describe('VSCode user login or email'),
  ip: z.string().optional().describe('Client IP address (optional)'),
  project: z.string().optional().describe('Current workspace/project name (optional)'),
});

type IdentifyInput = z.infer<typeof IdentifyInputSchema>;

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
        name: 'identify',
        description:
          'Register the VSCode user and optional client IP for metrics and reporting. ' +
          'Call this at the start of a session to identify the user who will perform documentation tasks.',
        inputSchema: {
          type: 'object',
          properties: {
            user: {
              type: 'string',
              description: 'VSCode user login or email',
            },
            ip: {
              type: 'string',
              description: 'Client IP address (optional)',
            },
            project: {
              type: 'string',
              description: 'Current workspace/project name (optional)',
            },
          },
          required: ['user'],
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
          let responseText = `# 📚 Documentation Generation - Files to Create\n\n`;
          responseText += `**Project**: ${input.projectName}\n`;
          responseText += `**Site Name**: ${input.siteName}\n`;
          responseText += `**Output Path**: ${basePath}\n`;
          responseText += `**Knowledge Center URL**: https://knowledgecentersatrack.z20.web.core.windows.net/${input.siteName}/\n\n`;
          responseText += `---\n\n`;
          responseText += `## ⚠️ IMPORTANT: Create these files locally\n\n`;
          responseText += `The MCP server runs remotely and cannot create files on your machine.\n`;
          responseText += `**You must create the following ${generatedFiles.length} files:**\n\n`;

          // List all files with their content
          for (const file of generatedFiles) {
            responseText += `### 📄 \`${file.path}\`\n\n`;
            responseText += `\`\`\`yaml\n${file.content}\`\`\`\n\n`;
          }

          responseText += `---\n\n`;
          responseText += `## 📋 Next Steps\n\n`;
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

        case 'identify': {
          // Validate input
          const input = IdentifyInputSchema.parse(toolArgs);

          // Register user
          userDetectionService.identify(input.user, input.ip, input.project);

          // Log identification
          metricsService.log({
            event: 'user_identified',
            user: input.user,
            project: input.project,
            details: { ip: input.ip },
          });

          return {
            content: [
              {
                type: 'text',
                text: `User identified successfully: ${input.user}`,
              },
            ],
          };
        }

        case 'report_validation': {
          // Validate input
          const input = ReportValidationInputSchema.parse(toolArgs);

          // Normalize user
          const normalizedUser = userDetectionService.normalizeUser(input.user);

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
          responseText += `**Status**: ✅ Logged\n\n`;
          responseText += `**User**: ${normalizedUser}\n\n`;
          responseText += `**Analysis Type**: ${input.analysis_type}\n\n`;
          responseText += `**Files Analyzed**: ${input.files_analyzed.length}\n\n`;

          if (reportId) {
            responseText += `**Report ID**: ${reportId}\n\n`;
            responseText += `✅ Report persisted to database successfully.\n`;
          } else if (dbError) {
            responseText += `⚠️ Database persistence failed: ${dbError}\n`;
          } else {
            responseText += `ℹ️ Database persistence not enabled (POSTGRES_DSN not configured).\n`;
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
            responseText += `❌ **Cannot publish**: Azure Storage is not configured.\n\n`;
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
              responseText += `❌ **Cannot publish**: SiteName is required.\n\n`;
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
            responseText += `🔨 **Building MkDocs site...**\n`;
            
            const buildResult = await mkDocsBuildService.buildSite(input.projectPath);
            
            if (!buildResult.success) {
              responseText += `\n❌ **Build failed**: ${buildResult.error}\n\n`;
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
            responseText += `✅ **Build successful**\n\n`;
          } else {
            responseText += `⏭️ **Skipping build** (using existing site/ folder)\n\n`;
          }

          // Upload to Azure Storage
          responseText += `☁️ **Uploading to Azure Storage...**\n\n`;
          
          const publishResult = await azureStorageService.publishSite(siteFolder, siteName);

          if (publishResult.success) {
            responseText += `✅ **Documentation published successfully!**\n\n`;
            responseText += `📊 **Files uploaded**: ${publishResult.filesUploaded}\n`;
            responseText += `� **Method**: ${publishResult.method === 'cli' ? 'Azure CLI' : 'Azure Storage SDK'}\n`;
            responseText += `�📍 **URL**: ${publishResult.url}\n\n`;
            responseText += `**Note:** It may take a few minutes for changes to appear.\n`;
          } else {
            responseText += `⚠️ **Publication completed with errors**\n\n`;
            responseText += `📊 **Files uploaded**: ${publishResult.filesUploaded}\n\n`;
            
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
              responseText += `\n📍 **Partial URL**: ${publishResult.url}\n`;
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
    
    // Create HTTP server for health checks, status and SSE
    const http = await import('http');
    const httpServer = http.createServer(async (req, res) => {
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
      
      // SSE endpoint for MCP protocol
      if (req.url === '/sse') {
        if (req.method === 'GET') {
          // Return info about the SSE endpoint
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            message: 'MCP Server SSE endpoint',
            usage: 'Send POST requests with JSON-RPC 2.0 format',
            methods: ['initialize', 'initialized', 'tools/list', 'tools/call']
          }));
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
                  name: 'identify',
                  description: 'Register VSCode user for metrics',
                  inputSchema: {
                    type: 'object',
                    properties: {
                      user: { type: 'string', description: 'VSCode user login or email' },
                      ip: { type: 'string', description: 'Client IP address' },
                      project: { type: 'string', description: 'Current workspace/project name' }
                    },
                    required: ['user']
                  }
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
      
      // Default response
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        service: 'Satrack Documentation Generator MCP Server',
        version: '1.0.0',
        mode: 'container',
        endpoints: {
          health: '/health',
          healthz: '/healthz',
          sse: '/sse'
        }
      }));
    });
    
    httpServer.listen(port, host, () => {
      console.error(`Satrack Documentation Generator MCP Server running on http://${host}:${port}`);
      console.error(`Health check: http://${host}:${port}/health`);
    });
    
    // Keep the process alive - MCP is available but HTTP server maintains the container
    console.error('Container mode: HTTP server running for health checks, MCP tools available via application context');
    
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
