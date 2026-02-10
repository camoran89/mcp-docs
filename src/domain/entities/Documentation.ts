import { Entity } from './Entity.js';
import { FilePath } from '../value-objects/FilePath.js';

/**
 * Quality attribute rating (1-5 scale)
 */
export interface QualityAttributeRating {
  attribute: string;
  score: number; // 1-5
  justification: string;
  improvements: string[];
  evaluatedComponents: string[];
}

/**
 * Project configuration interface
 */
export interface ProjectConfiguration {
  projectName: string;
  siteName: string;
  storage: string;
  azureSubscription: string;
}

/**
 * Documentation entity representing the full documentation of a solution
 * Aggregates multiple components and quality assessments
 */
export class Documentation extends Entity<string> {
  private readonly _projectPath: FilePath;
  private readonly _components: string[]; // Component IDs
  private readonly _qualityRatings: QualityAttributeRating[];
  private readonly _config?: ProjectConfiguration;
  private _isGenerated: boolean;

  private constructor(
    id: string,
    projectPath: FilePath,
    components: string[] = [],
    qualityRatings: QualityAttributeRating[] = [],
    config?: ProjectConfiguration,
    isGenerated: boolean = false,
  ) {
    super(id);
    this._projectPath = projectPath;
    this._components = components;
    this._qualityRatings = qualityRatings;
    this._config = config;
    this._isGenerated = isGenerated;
  }

  get projectPath(): FilePath {
    return this._projectPath;
  }

  get components(): string[] {
    return [...this._components];
  }

  get qualityRatings(): QualityAttributeRating[] {
    return [...this._qualityRatings];
  }

  get config(): ProjectConfiguration | undefined {
    return this._config;
  }

  get isGenerated(): boolean {
    return this._isGenerated;
  }

  /**
   * Factory method to create Documentation
   */
  public static create(
    id: string,
    projectPath: FilePath,
    config?: ProjectConfiguration,
  ): Documentation {
    if (!id || id.trim() === '') {
      throw new Error('Documentation ID cannot be empty');
    }

    return new Documentation(id, projectPath, [], [], config);
  }

  /**
   * Add a component to the documentation
   */
  public addComponent(componentId: string): void {
    if (!this._components.includes(componentId)) {
      this._components.push(componentId);
    }
  }

  /**
   * Add quality rating
   */
  public addQualityRating(rating: QualityAttributeRating): void {
    if (rating.score < 1 || rating.score > 5) {
      throw new Error('Quality score must be between 1 and 5');
    }
    this._qualityRatings.push(rating);
  }

  /**
   * Mark documentation as generated
   */
  public markAsGenerated(): void {
    this._isGenerated = true;
  }

  /**
   * Check if documentation has minimum required data
   */
  public hasMinimumData(): boolean {
    return this._components.length > 0 || this._config !== undefined;
  }
}
