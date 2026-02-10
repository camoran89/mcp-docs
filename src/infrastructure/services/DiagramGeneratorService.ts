import { Injectable, Inject } from '@nestjs/common';
import { IDiagramGeneratorService } from '../../application/ports/IDiagramGeneratorService.js';
import { IFileService } from '../../application/ports/IFileService.js';
import * as path from 'path';

/**
 * Diagram generator service implementation
 * Generates Mermaid diagrams from component metadata
 */
@Injectable()
export class DiagramGeneratorService implements IDiagramGeneratorService {
  constructor(@Inject('IFileService') private readonly fileService: IFileService) {}

  /**
   * Generate architecture diagrams from metadata
   */
  async generateArchitectureDiagrams(
    metadataFiles: string[],
    outputPath: string,
  ): Promise<void> {
    // Load all metadata
    const metadataList = await Promise.all(
      metadataFiles.map((file) => this.fileService.readJson<any>(file)),
    );

    // Generate context diagram
    await this.generateContextDiagram(metadataFiles, outputPath);

    // Generate container diagram
    await this.generateContainerDiagram(metadataList, outputPath);

    // Generate individual component diagrams
    for (let i = 0; i < metadataFiles.length; i++) {
      await this.generateComponentDiagram(metadataFiles[i], outputPath);
    }
  }

  /**
   * Generate component-specific diagram
   */
  async generateComponentDiagram(metadataPath: string, outputPath: string): Promise<void> {
    const metadata = await this.fileService.readJson<any>(metadataPath);
    const componentName = metadata.nombre_componente || metadata.name;

    const diagram = this.createComponentFlowDiagram(metadata);
    
    const diagramsPath = path.join(outputPath, 'diagrams');
    await this.fileService.ensureDirectory(diagramsPath);

    const filename = `component-${componentName}.md`;
    const filepath = path.join(diagramsPath, filename);

    const content = `# Diagrama de Componente: ${componentName}\n\n${diagram}`;
    await this.fileService.writeFile(filepath, content);
  }

  /**
   * Generate context diagram for the solution
   */
  async generateContextDiagram(
    metadataFiles: string[],
    outputPath: string,
  ): Promise<void> {
    const metadataList = await Promise.all(
      metadataFiles.map((file) => this.fileService.readJson<any>(file)),
    );

    const diagram = this.createContextDiagram(metadataList);
    
    const diagramsPath = path.join(outputPath, 'diagrams');
    await this.fileService.ensureDirectory(diagramsPath);

    const filepath = path.join(diagramsPath, 'context-diagram.md');
    const content = `# Diagrama de Contexto\n\n${diagram}`;
    
    await this.fileService.writeFile(filepath, content);
  }

  /**
   * Generate container diagram
   */
  private async generateContainerDiagram(
    metadataList: any[],
    outputPath: string,
  ): Promise<void> {
    const diagram = this.createContainerDiagram(metadataList);
    
    const diagramsPath = path.join(outputPath, 'diagrams');
    await this.fileService.ensureDirectory(diagramsPath);

    const filepath = path.join(diagramsPath, 'container-diagram.md');
    const content = `# Diagrama de Contenedores\n\n${diagram}`;
    
    await this.fileService.writeFile(filepath, content);
  }

  /**
   * Create context diagram in Mermaid format
   */
  private createContextDiagram(metadataList: any[]): string {
    let mermaid = '```mermaid\ngraph TB\n';
    mermaid += '    User[Usuario]\n';

    for (const metadata of metadataList) {
      const name = metadata.nombre_componente || metadata.name;
      const type = metadata.tipo_componente || metadata.type;
      const nodeId = this.sanitizeId(name);

      if (type === 'frontend' || type === 'web') {
        mermaid += `    User --> ${nodeId}[${name}]\n`;
      } else {
        mermaid += `    ${nodeId}[${name}]\n`;
      }
    }

    // Add external systems
    const externalSystems = new Set<string>();
    for (const metadata of metadataList) {
      const configs = metadata.configuraciones_externas || metadata.externalConfigurations || {};
      
      (configs.consumedApis || configs.apis_consumidas || []).forEach((api: string) => {
        externalSystems.add(api);
      });
    }

    for (const system of externalSystems) {
      const systemId = this.sanitizeId(system);
      mermaid += `    ${systemId}[${system}]\n`;
    }

    mermaid += '```\n';
    return mermaid;
  }

  /**
   * Create container diagram in Mermaid format
   */
  private createContainerDiagram(metadataList: any[]): string {
    let mermaid = '```mermaid\ngraph TB\n';

    // Add components
    for (const metadata of metadataList) {
      const name = metadata.nombre_componente || metadata.name;
      const type = metadata.tipo_componente || metadata.type;
      const nodeId = this.sanitizeId(name);
      const technologies = (metadata.tecnologias_clave || metadata.keyTechnologies || []).slice(0, 3).join(', ');

      mermaid += `    ${nodeId}["${name}<br/>(${type})<br/>${technologies}"]\n`;
    }

    // Add relationships
    for (const metadata of metadataList) {
      const name = metadata.nombre_componente || metadata.name;
      const nodeId = this.sanitizeId(name);
      const configs = metadata.configuraciones_externas || metadata.externalConfigurations || {};

      // Databases
      (configs.databases || configs.bases_de_datos || []).forEach((db: string) => {
        const dbId = this.sanitizeId(db);
        mermaid += `    ${nodeId} --> ${dbId}[(${db})]\n`;
      });

      // Queues
      (configs.queues || configs.colas_o_topicos || []).forEach((queue: string) => {
        const queueId = this.sanitizeId(queue);
        mermaid += `    ${nodeId} --> ${queueId}{{${queue}}}\n`;
      });
    }

    mermaid += '```\n';
    return mermaid;
  }

  /**
   * Create component flow diagram
   */
  private createComponentFlowDiagram(metadata: any): string {
    const name = metadata.nombre_componente || metadata.name;
    let mermaid = '```mermaid\nflowchart LR\n';

    const configs = metadata.configuraciones_externas || metadata.externalConfigurations || {};
    
    // Input sources
    const inputs: string[] = [];
    if (configs.consumedApis || configs.apis_consumidas) {
      inputs.push(...(configs.consumedApis || configs.apis_consumidas));
    }
    if (configs.queues || configs.colas_o_topicos) {
      inputs.push(...(configs.queues || configs.colas_o_topicos));
    }

    // Component node
    const compId = this.sanitizeId(name);
    
    // Add inputs
    if (inputs.length > 0) {
      inputs.forEach((input, i) => {
        const inputId = this.sanitizeId(`input${i}`);
        mermaid += `    ${inputId}[${input}] --> ${compId}\n`;
      });
    }

    mermaid += `    ${compId}[${name}]\n`;

    // Add outputs
    (configs.databases || configs.bases_de_datos || []).forEach((db: string) => {
      const dbId = this.sanitizeId(db);
      mermaid += `    ${compId} --> ${dbId}[(${db})]\n`;
    });

    (configs.exposedApis || configs.apis_expuestas || []).forEach((api: string) => {
      const apiId = this.sanitizeId(api);
      mermaid += `    ${compId} --> ${apiId}[${api}]\n`;
    });

    mermaid += '```\n';
    return mermaid;
  }

  /**
   * Sanitize ID for Mermaid
   */
  private sanitizeId(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/^_+/, '')
      .replace(/_+$/, '');
  }
}
