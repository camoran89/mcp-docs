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
   * This method would trigger an LLM to generate documentation based on the rules
   */
  async generateComponentDocumentation(
    componentPath: string,
    componentType: string,
  ): Promise<void> {
    // This is a placeholder - in a real implementation, this would:
    // 1. Load the component generation prompt from rules
    // 2. Analyze the component source code
    // 3. Generate documentation using an LLM
    // 4. Save the generated documentation to docs/

    const prompt = await this.rulesLoader.getComponentGenerationPrompt();
    const metadata = await this.extractMetadata(componentPath);
    
    // Create docs structure
    const docsPath = path.join(componentPath, 'docs');
    await this.fileService.ensureDirectory(docsPath);

    const metadataPath = path.join(docsPath, 'metadata');
    await this.fileService.ensureDirectory(metadataPath);

    // Save metadata
    const metadataFile = path.join(metadataPath, `${metadata.name}.json`);
    await this.fileService.writeJson(metadataFile, metadata);

    // Note: Actual documentation generation would require LLM integration
    // For now, we just create the structure and save metadata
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
