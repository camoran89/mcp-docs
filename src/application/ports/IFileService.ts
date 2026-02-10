import { ComponentMetadataDto } from '../dtos/DocumentationDtos.js';

/**
 * Service interface for reading and parsing files
 * (Dependency Inversion Principle - depend on abstractions)
 */
export interface IFileService {
  /**
   * Check if a path exists
   */
  exists(path: string): Promise<boolean>;

  /**
   * Read file content
   */
  readFile(path: string): Promise<string>;

  /**
   * Write file content
   */
  writeFile(path: string, content: string): Promise<void>;

  /**
   * Create directory if it doesn't exist
   */
  ensureDirectory(path: string): Promise<void>;

  /**
   * List files in a directory matching a pattern
   */
  listFiles(directory: string, pattern?: string): Promise<string[]>;

  /**
   * Copy files from source to destination
   */
  copyFiles(source: string, destination: string): Promise<void>;

  /**
   * Read JSON file and parse it
   */
  readJson<T>(path: string): Promise<T>;

  /**
   * Write JSON file
   */
  writeJson<T>(path: string, data: T): Promise<void>;
}
