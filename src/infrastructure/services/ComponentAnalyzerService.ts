import { Injectable, Inject } from '@nestjs/common';
import { IComponentAnalyzerService } from '../../application/ports/IComponentAnalyzerService.js';
import { ComponentMetadataDto } from '../../application/dtos/DocumentationDtos.js';
import { IFileService } from '../../application/ports/IFileService.js';
import { RulesLoaderService } from './RulesLoaderService.js';
import * as path from 'path';

/**
 * Component analyzer service implementation
 * Analyzes components to extract metadata and generate documentation
 */
@Injectable()
export class ComponentAnalyzerService implements IComponentAnalyzerService {
  constructor(
    @Inject('IFileService') private readonly fileService: IFileService,
    private readonly rulesLoader: RulesLoaderService,
  ) {}

  /**
   * Detect component type from its structure and dependencies
   */
  async detectComponentType(componentPath: string): Promise<string> {
    const packageJsonPath = path.join(componentPath, 'package.json');
    const hasPackageJson = await this.fileService.exists(packageJsonPath);

    if (!hasPackageJson) {
      // Try to detect from directory structure
      return await this.detectFromStructure(componentPath);
    }

    try {
      const packageJson = await this.fileService.readJson<any>(packageJsonPath);
      const dependencies = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies,
      };

      // Detect API
      if (
        dependencies['@nestjs/core'] ||
        dependencies['express'] ||
        dependencies['fastify'] ||
        dependencies['@hapi/hapi']
      ) {
        return 'api';
      }

      // Detect Worker
      if (
        dependencies['bull'] ||
        dependencies['bee-queue'] ||
        dependencies['agenda'] ||
        packageJson.scripts?.worker ||
        packageJson.scripts?.['start:worker']
      ) {
        return 'worker';
      }

      // Detect Frontend/Web
      if (
        dependencies['react'] ||
        dependencies['vue'] ||
        dependencies['@angular/core'] ||
        dependencies['svelte'] ||
        dependencies['next'] ||
        dependencies['nuxt']
      ) {
        return 'frontend';
      }

      // Default to checking structure
      return await this.detectFromStructure(componentPath);
    } catch (error) {
      // If package.json parsing fails, try structure detection
      return await this.detectFromStructure(componentPath);
    }
  }

  /**
   * Detect component type from directory structure
   */
  private async detectFromStructure(componentPath: string): Promise<string> {
    const srcPath = path.join(componentPath, 'src');
    const hasSrc = await this.fileService.exists(srcPath);

    if (hasSrc) {
      const files = await this.fileService.listFiles(srcPath, '**/*.{ts,js}');
      const fileContents = await Promise.all(
        files.slice(0, 10).map((f) => this.fileService.readFile(f)),
      );

      const allContent = fileContents.join('\n').toLowerCase();

      // Check for API patterns
      if (
        allContent.includes('@controller') ||
        allContent.includes('router.') ||
        allContent.includes('app.get(') ||
        allContent.includes('app.post(')
      ) {
        return 'api';
      }

      // Check for Worker patterns
      if (
        allContent.includes('@processor') ||
        allContent.includes('queue.process') ||
        allContent.includes('worker.on')
      ) {
        return 'worker';
      }

      // Check for Frontend patterns
      if (
        allContent.includes('jsx') ||
        allContent.includes('tsx') ||
        allContent.includes('vue') ||
        allContent.includes('component')
      ) {
        return 'frontend';
      }
    }

    // Default to API if can't determine
    return 'api';
  }

  /**
   * Extract metadata from component source code
   */
  async extractMetadata(componentPath: string): Promise<ComponentMetadataDto> {
    const componentType = await this.detectComponentType(componentPath);
    const componentName = path.basename(componentPath);

    // Try to read existing metadata if available
    const metadataPath = path.join(componentPath, 'docs', 'metadata', `${componentName}.json`);
    const hasMetadata = await this.fileService.exists(metadataPath);

    if (hasMetadata) {
      try {
        return await this.fileService.readJson<ComponentMetadataDto>(metadataPath);
      } catch {
        // If metadata exists but is invalid, continue with extraction
      }
    }

    // Extract metadata from package.json and structure
    const packageJsonPath = path.join(componentPath, 'package.json');
    const hasPackageJson = await this.fileService.exists(packageJsonPath);

    let technologies: string[] = [];
    let version = '1.0.0';

    if (hasPackageJson) {
      try {
        const packageJson = await this.fileService.readJson<any>(packageJsonPath);
        version = packageJson.version || '1.0.0';
        
        const dependencies = {
          ...packageJson.dependencies,
          ...packageJson.devDependencies,
        };

        technologies = Object.keys(dependencies)
          .filter((dep) => !dep.startsWith('@types/'))
          .slice(0, 10);
      } catch {
        // Ignore package.json parsing errors
      }
    }

    // Create basic metadata structure
    const metadata: ComponentMetadataDto = {
      name: componentName,
      type: componentType,
      primaryResponsibility: `${componentType} component for ${componentName}`,
      architecturalPatterns: this.inferArchitecturalPatterns(componentType),
      keyTechnologies: technologies,
      externalConfigurations: {
        databases: [],
        queues: [],
        consumedApis: [],
        exposedApis: [],
      },
      version,
    };

    return metadata;
  }

  /**
   * Infer architectural patterns based on component type
   */
  private inferArchitecturalPatterns(componentType: string): string[] {
    const patterns: Record<string, string[]> = {
      api: ['REST API', 'Layered Architecture', 'Dependency Injection'],
      worker: ['Message Queue', 'Event-Driven', 'Background Processing'],
      frontend: ['Component-Based', 'Single Page Application', 'Reactive'],
    };

    return patterns[componentType] || ['Modular'];
  }

  /**
   * Generate component documentation
   * Generates real documentation based on component analysis
   */
  async generateComponentDocumentation(
    componentPath: string,
    componentType: string,
    outputBasePath: string,
  ): Promise<void> {
    // Extract metadata from component
    const metadata = await this.extractMetadata(componentPath);
    
    // Create metadatos_repo structure in output path
    const metadataRepoPath = path.join(outputBasePath, 'metadatos_repo');
    await this.fileService.ensureDirectory(metadataRepoPath);

    // Save metadata JSON
    const metadataFile = path.join(metadataRepoPath, `${metadata.name}.json`);
    await this.fileService.writeJson(metadataFile, metadata);

    // Generate component markdown documentation in output path
    const docsPath = path.join(outputBasePath, 'docs', 'components');
    await this.fileService.ensureDirectory(docsPath);

    const componentDoc = await this.generateComponentMarkdown(metadata, componentType);
    const docFile = path.join(docsPath, `${metadata.name}.md`);
    await this.fileService.writeFile(docFile, componentDoc);

    // Generate component diagram in output path
    const diagramContent = this.generateComponentDiagram(metadata);
    const diagramsPath = path.join(outputBasePath, 'docs', 'diagrams');
    await this.fileService.ensureDirectory(diagramsPath);
    
    const diagramFile = path.join(diagramsPath, `component-${metadata.name}.md`);
    await this.fileService.writeFile(diagramFile, diagramContent);
  }

  /**
   * Generate component markdown documentation
   */
  private async generateComponentMarkdown(
    metadata: any,
    componentType: string,
  ): Promise<string> {
    const name = metadata.nombre_componente || metadata.name;
    const description = metadata.descripcion || 'Componente del sistema';
    const tech = metadata.tecnologias || [];
    const dependencies = metadata.dependencias || [];

    let content = `# ${name}\n\n`;
    content += `## Descripción\n\n${description}\n\n`;
    content += `## Tipo de Componente\n\n**${componentType}**\n\n`;

    // Technologies
    if (tech.length > 0) {
      content += `## Tecnologías\n\n`;
      tech.forEach((t: any) => {
        content += `- **${t.nombre || t}**: ${t.version || 'N/A'}\n`;
      });
      content += `\n`;
    }

    // Dependencies
    if (dependencies.length > 0) {
      content += `## Dependencias\n\n`;
      dependencies.forEach((dep: any) => {
        if (typeof dep === 'string') {
          content += `- ${dep}\n`;
        } else {
          content += `- **${dep.nombre}**: ${dep.descripcion || ''}\n`;
        }
      });
      content += `\n`;
    }

    // Patterns
    const patterns = this.inferArchitecturalPatterns(componentType);
    if (patterns.length > 0) {
      content += `## Patrones de Diseño\n\n`;
      patterns.forEach((pattern: string) => {
        content += `- ${pattern}\n`;
      });
      content += `\n`;
    }

    // Structure
    content += `## Estructura\n\n`;
    content += `\`\`\`\n`;
    content += `${name}/\n`;
    content += `├── src/\n`;
    content += `│   ├── controllers/    # Controladores y endpoints\n`;
    content += `│   ├── services/       # Lógica de negocio\n`;
    content += `│   ├── models/         # Modelos de datos\n`;
    content += `│   └── utils/          # Utilidades\n`;
    content += `├── tests/              # Pruebas unitarias\n`;
    content += `└── docs/               # Documentación\n`;
    content += `\`\`\`\n\n`;

    // Quality attributes
    if (metadata.atributos_calidad && metadata.atributos_calidad.length > 0) {
      content += `## Atributos de Calidad\n\n`;
      metadata.atributos_calidad.forEach((attr: any) => {
        content += `### ${attr.nombre || attr}\n\n`;
        if (attr.evidencias) {
          content += `**Evidencias**:\n`;
          attr.evidencias.forEach((ev: string) => {
            content += `- ${ev}\n`;
          });
        }
        content += `\n`;
      });
    }

    // Diagram reference
    content += `## Diagrama\n\n`;
    content += `Ver [Diagrama de Componente](../diagrams/component-${metadata.name}.md) para representación visual.\n\n`;

    // Metadata
    content += `---\n\n`;
    content += `**Última actualización**: ${new Date().toISOString().split('T')[0]}\n`;
    content += `**Generado**: Automáticamente por MCP Documentation Generator\n`;

    return content;
  }

  /**
   * Generate component diagram in Mermaid format
   */
  private generateComponentDiagram(metadata: any): string {
    const name = metadata.nombre_componente || metadata.name;
    const dependencies = metadata.dependencias || [];

    let diagram = `# Diagrama de Componente: ${name}\n\n`;
    diagram += `\`\`\`mermaid\ngraph TB\n`;
    diagram += `    ${name}["${name}"]\n`;

    if (dependencies.length > 0) {
      dependencies.forEach((dep: any, idx: number) => {
        const depName = typeof dep === 'string' ? dep : dep.nombre;
        diagram += `    Dep${idx}["${depName}"]\n`;
        diagram += `    ${name} -->|usa| Dep${idx}\n`;
      });
    } else {
      diagram += `    External[Sistemas Externos]\n`;
      diagram += `    ${name} -->|interactúa| External\n`;
    }

    diagram += `    \n`;
    diagram += `    style ${name} fill:#2196F3,stroke:#1976D2,color:#fff\n`;
    diagram += `\`\`\`\n\n`;

    diagram += `## Descripción\n\n`;
    diagram += metadata.descripcion || 'Componente del sistema';

    return diagram;
  }

  /**
   * Validate component structure
   */
  async validateComponent(
    componentPath: string,
  ): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Check if path exists
    const exists = await this.fileService.exists(componentPath);
    if (!exists) {
      errors.push(`Component path does not exist: ${componentPath}`);
      return { valid: false, errors };
    }

    // Check for package.json or src directory
    const hasPackageJson = await this.fileService.exists(
      path.join(componentPath, 'package.json'),
    );
    const hasSrc = await this.fileService.exists(path.join(componentPath, 'src'));

    if (!hasPackageJson && !hasSrc) {
      errors.push('Component must have either package.json or src/ directory');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
