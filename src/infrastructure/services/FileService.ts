import { Injectable } from '@nestjs/common';
import { IFileService } from '../../application/ports/IFileService.js';
import { promises as fs } from 'fs';
import * as path from 'path';
import fg from 'fast-glob';
import {
  FileOperationException,
} from '../../domain/exceptions/DomainExceptions.js';

/**
 * File service implementation using Node.js fs module
 * Implements IFileService interface (Dependency Inversion Principle)
 */
@Injectable()
export class FileService implements IFileService {
  /**
   * Check if a path exists
   */
  async exists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Read file content
   */
  async readFile(filePath: string): Promise<string> {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch (error) {
      throw new FileOperationException('read', filePath, String(error));
    }
  }

  /**
   * Write file content
   */
  async writeFile(filePath: string, content: string): Promise<void> {
    try {
      await this.ensureDirectory(path.dirname(filePath));
      await fs.writeFile(filePath, content, 'utf-8');
    } catch (error) {
      throw new FileOperationException('write', filePath, String(error));
    }
  }

  /**
   * Create directory if it doesn't exist
   */
  async ensureDirectory(dirPath: string): Promise<void> {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      throw new FileOperationException('create directory', dirPath, String(error));
    }
  }

  /**
   * List files in a directory matching a pattern
   */
  async listFiles(directory: string, pattern?: string): Promise<string[]> {
    try {
      const searchPattern = pattern
        ? path.join(directory, pattern)
        : path.join(directory, '*');
      
      return await fg(searchPattern, { absolute: true });
    } catch (error) {
      throw new FileOperationException('list files in', directory, String(error));
    }
  }

  /**
   * Copy files from source to destination
   */
  async copyFiles(source: string, destination: string): Promise<void> {
    try {
      await this.ensureDirectory(destination);
      const stats = await fs.stat(source);

      if (stats.isDirectory()) {
        const files = await fs.readdir(source);
        for (const file of files) {
          const srcPath = path.join(source, file);
          const destPath = path.join(destination, file);
          await this.copyFiles(srcPath, destPath);
        }
      } else {
        await fs.copyFile(source, destination);
      }
    } catch (error) {
      throw new FileOperationException('copy', source, String(error));
    }
  }

  /**
   * Read JSON file and parse it
   */
  async readJson<T>(filePath: string): Promise<T> {
    try {
      const content = await this.readFile(filePath);
      return JSON.parse(content) as T;
    } catch (error) {
      throw new FileOperationException('read JSON', filePath, String(error));
    }
  }

  /**
   * Write JSON file
   */
  async writeJson<T>(filePath: string, data: T): Promise<void> {
    try {
      const content = JSON.stringify(data, null, 2);
      await this.writeFile(filePath, content);
    } catch (error) {
      throw new FileOperationException('write JSON', filePath, String(error));
    }
  }
}
