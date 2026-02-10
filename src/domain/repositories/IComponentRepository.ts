import { Component } from '../entities/Component.js';
import { FilePath } from '../value-objects/FilePath.js';

/**
 * Repository interface for Component operations
 * Defines the contract for component persistence (Interface Segregation Principle)
 */
export interface IComponentRepository {
  /**
   * Find a component by its ID
   */
  findById(id: string): Promise<Component | null>;

  /**
   * Find a component by its path
   */
  findByPath(path: FilePath): Promise<Component | null>;

  /**
   * Save a component
   */
  save(component: Component): Promise<void>;

  /**
   * Get all components
   */
  findAll(): Promise<Component[]>;

  /**
   * Delete a component
   */
  delete(id: string): Promise<void>;
}
