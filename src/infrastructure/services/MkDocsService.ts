import { Injectable, Inject } from '@nestjs/common';
import { IMkDocsService } from '../../application/ports/IMkDocsService.js';
import { IFileService } from '../../application/ports/IFileService.js';
import * as path from 'path';
import * as yaml from 'js-yaml';

/**
 * MkDocs service implementation
 * Handles MkDocs configuration and operations
 */
@Injectable()
export class MkDocsService implements IMkDocsService {
  constructor(@Inject('IFileService') private readonly fileService: IFileService) {}

  /**
   * Generate MkDocs configuration file
   */
  async generateConfig(
    projectPath: string,
    projectName: string,
    siteName: string,
  ): Promise<void> {
    const configPath = path.join(projectPath, 'mkdocs.yml');
    
    // Check if mkdocs.yml already exists
    const exists = await this.fileService.exists(configPath);
    
    if (exists) {
      // Update existing configuration
      await this.updateExistingConfig(configPath, projectName, siteName);
    } else {
      // Create new configuration
      await this.createNewConfig(configPath, projectName, siteName);
    }
  }

  /**
   * Create new MkDocs configuration
   */
  private async createNewConfig(
    configPath: string,
    projectName: string,
    siteName: string,
  ): Promise<void> {
    const config = {
      site_name: siteName,
      site_description: `Documentación técnica de ${projectName}`,
      site_author: 'Satrack',
      theme: {
        name: 'material',
        language: 'es',
        palette: {
          primary: 'indigo',
          accent: 'indigo',
        },
        features: [
          'navigation.tabs',
          'navigation.sections',
          'navigation.expand',
          'search.suggest',
          'search.highlight',
        ],
      },
      plugins: ['search'],
      markdown_extensions: [
        'admonition',
        'codehilite',
        'pymdownx.superfences',
        'pymdownx.tabbed',
        'pymdownx.details',
        'toc',
      ],
      nav: [
        { Home: 'index.md' },
        {
          Arquitectura: [
            'business-capability-architecture.md',
            { 'Decisiones de Arquitectura': 'architecture-decisions/' },
          ],
        },
        {
          Calidad: [
            'quality-attributes-priority.md',
            'quality-attributes-analysis.md',
          ],
        },
        {
          Componentes: [
            'components/README.md',
          ],
        },
      ],
    };

    const yamlContent = yaml.dump(config, {
      indent: 2,
      lineWidth: 120,
    });

    await this.fileService.writeFile(configPath, yamlContent);
  }

  /**
   * Update existing MkDocs configuration
   */
  private async updateExistingConfig(
    configPath: string,
    projectName: string,
    siteName: string,
  ): Promise<void> {
    try {
      const content = await this.fileService.readFile(configPath);
      const config = yaml.load(content) as any;

      // Update basic fields
      config.site_name = siteName;
      if (!config.site_description) {
        config.site_description = `Documentación técnica de ${projectName}`;
      }

      const yamlContent = yaml.dump(config, {
        indent: 2,
        lineWidth: 120,
      });

      await this.fileService.writeFile(configPath, yamlContent);
    } catch (error) {
      // If update fails, create new config
      await this.createNewConfig(configPath, projectName, siteName);
    }
  }

  /**
   * Build MkDocs site
   * Note: This would require mkdocs to be installed and available in PATH
   */
  async build(projectPath: string): Promise<void> {
    // This would execute: mkdocs build
    // For now, this is a placeholder
    // In a real implementation, this would use child_process to execute mkdocs
    throw new Error('MkDocs build not yet implemented - requires mkdocs CLI');
  }

  /**
   * Serve MkDocs site locally
   * Note: This would require mkdocs to be installed and available in PATH
   */
  async serve(projectPath: string, port: number = 8000): Promise<void> {
    // This would execute: mkdocs serve
    // For now, this is a placeholder
    throw new Error('MkDocs serve not yet implemented - requires mkdocs CLI');
  }

  /**
   * Validate MkDocs configuration
   */
  async validateConfig(
    projectPath: string,
  ): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];
    const configPath = path.join(projectPath, 'mkdocs.yml');

    // Check if config exists
    const exists = await this.fileService.exists(configPath);
    if (!exists) {
      errors.push('mkdocs.yml not found');
      return { valid: false, errors };
    }

    // Try to parse YAML
    try {
      const content = await this.fileService.readFile(configPath);
      const config = yaml.load(content) as any;

      // Validate required fields
      if (!config.site_name) {
        errors.push('site_name is required in mkdocs.yml');
      }

      if (!config.nav && !config.pages) {
        errors.push('nav or pages configuration is required');
      }

      // Check if docs directory exists
      const docsPath = path.join(projectPath, 'docs');
      const docsExists = await this.fileService.exists(docsPath);
      if (!docsExists) {
        errors.push('docs/ directory not found');
      }
    } catch (error) {
      errors.push(`Failed to parse mkdocs.yml: ${error}`);
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}
