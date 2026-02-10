import { Documentation } from '../entities/Documentation.js';
import { FilePath } from '../value-objects/FilePath.js';

/**
 * Repository interface for Documentation operations
 * Defines the contract for documentation persistence (Interface Segregation Principle)
 */
export interface IDocumentationRepository {
  /**
   * Find documentation by its ID
   */
  findById(id: string): Promise<Documentation | null>;

  /**
   * Find documentation by project path
   */
  findByProjectPath(path: FilePath): Promise<Documentation | null>;

  /**
   * Save documentation
   */
  save(documentation: Documentation): Promise<void>;

  /**
   * Get all documentation
   */
  findAll(): Promise<Documentation[]>;

  /**
   * Delete documentation
   */
  delete(id: string): Promise<void>;
}
