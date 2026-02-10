import { Entity } from './Entity.js';
import { ComponentType } from '../value-objects/ComponentType.js';
import { FilePath } from '../value-objects/FilePath.js';

/**
 * External configuration interface
 */
export interface ExternalConfiguration {
  databases?: string[];
  queues?: string[];
  consumedApis?: string[];
  exposedApis?: string[];
  [key: string]: string[] | undefined;
}

/**
 * Component metadata interface
 */
export interface ComponentMetadata {
  name: string;
  type: ComponentType;
  primaryResponsibility: string;
  architecturalPatterns: string[];
  keyTechnologies: string[];
  externalConfigurations: ExternalConfiguration;
  version?: string;
}

/**
 * Component entity representing a software component to be documented
 * Aggregates all information about a component
 */
export class Component extends Entity<string> {
  private readonly _metadata: ComponentMetadata;
  private readonly _path: FilePath;
  private _hasDocumentation: boolean;

  private constructor(
    id: string,
    metadata: ComponentMetadata,
    componentPath: FilePath,
    hasDocumentation: boolean = false,
  ) {
    super(id);
    this._metadata = metadata;
    this._path = componentPath;
    this._hasDocumentation = hasDocumentation;
  }

  get metadata(): ComponentMetadata {
    return this._metadata;
  }

  get path(): FilePath {
    return this._path;
  }

  get hasDocumentation(): boolean {
    return this._hasDocumentation;
  }

  get name(): string {
    return this._metadata.name;
  }

  get type(): ComponentType {
    return this._metadata.type;
  }

  /**
   * Factory method to create a Component
   */
  public static create(
    id: string,
    metadata: ComponentMetadata,
    componentPath: FilePath,
  ): Component {
    if (!id || id.trim() === '') {
      throw new Error('Component ID cannot be empty');
    }

    if (!metadata.name || metadata.name.trim() === '') {
      throw new Error('Component name cannot be empty');
    }

    return new Component(id, metadata, componentPath);
  }

  /**
   * Mark component as having documentation
   */
  public markAsDocumented(): void {
    this._hasDocumentation = true;
  }

  /**
   * Check if component is an API
   */
  public isApi(): boolean {
    return this._metadata.type.isApi();
  }

  /**
   * Check if component is a Worker
   */
  public isWorker(): boolean {
    return this._metadata.type.isWorker();
  }

  /**
   * Check if component is Frontend
   */
  public isFrontend(): boolean {
    return this._metadata.type.isFrontend();
  }
}
