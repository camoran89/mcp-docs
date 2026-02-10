import { Injectable, Inject } from '@nestjs/common';
import { IFileService } from '../../application/ports/IFileService.js';
import * as path from 'path';

/**
 * Service to load and provide access to documentation rules
 * Rules are stored in the rules/ directory
 */
@Injectable()
export class RulesLoaderService {
  private readonly rulesBasePath: string;

  constructor(@Inject('IFileService') private readonly fileService: IFileService) {
    // Get rules path relative to project root
    this.rulesBasePath = path.resolve(process.cwd(), 'rules');
  }

  /**
   * Get AGENTS.md content
   */
  async getAgentsGuide(): Promise<string> {
    const agentsPath = path.join(this.rulesBasePath, 'AGENTS.md');
    return await this.fileService.readFile(agentsPath);
  }

  /**
   * Get autogen-guide.md content
   */
  async getAutogenGuide(): Promise<string> {
    const guidePath = path.join(this.rulesBasePath, 'autogen-guide.md');
    return await this.fileService.readFile(guidePath);
  }

  /**
   * Get specific prompt file content
   */
  async getPrompt(promptName: string): Promise<string> {
    const promptPath = path.join(this.rulesBasePath, 'prompts', `${promptName}.md`);
    return await this.fileService.readFile(promptPath);
  }

  /**
   * Get metadata schema
   */
  async getMetadataSchema(): Promise<any> {
    const schemaPath = path.join(
      this.rulesBasePath,
      'referencia-metadata',
      'esquema-metadatos-estandar.json',
    );
    return await this.fileService.readJson(schemaPath);
  }

  /**
   * Get metadata schema documentation
   */
  async getMetadataSchemaDoc(): Promise<string> {
    const docPath = path.join(
      this.rulesBasePath,
      'referencia-metadata',
      'ESQUEMA_METADATOS_ESTANDAR.md',
    );
    return await this.fileService.readFile(docPath);
  }

  /**
   * Get component generation prompt
   */
  async getComponentGenerationPrompt(): Promise<string> {
    const promptPath = path.join(
      this.rulesBasePath,
      'referencia-metadata',
      'promtp-generación-doc-componente.md',
    );
    return await this.fileService.readFile(promptPath);
  }

  /**
   * List all available prompts
   */
  async listPrompts(): Promise<string[]> {
    const promptsPath = path.join(this.rulesBasePath, 'prompts');
    const files = await this.fileService.listFiles(promptsPath, '*.md');
    return files.map((f) => path.basename(f, '.md'));
  }

  /**
   * Get rules base path
   */
  getRulesBasePath(): string {
    return this.rulesBasePath;
  }
}
