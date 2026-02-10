import { Injectable } from '@nestjs/common';
import { exec } from 'child_process';
import { promisify } from 'util';
import { promises as fs } from 'fs';
import * as path from 'path';

const execAsync = promisify(exec);

/**
 * Service for building MkDocs sites
 * Executes mkdocs build command and manages site folder
 */
@Injectable()
export class MkDocsBuildService {
  /**
   * Build MkDocs site
   * 
   * @param projectPath - Path to the project root (where mkdocs.yml is located)
   * @returns Object with success status and site folder path
   */
  async buildSite(projectPath: string): Promise<{
    success: boolean;
    siteFolder: string;
    error?: string;
    output?: string;
  }> {
    try {
      // Verify mkdocs.yml exists
      const mkdocsConfigPath = path.join(projectPath, 'mkdocs.yml');
      try {
        await fs.access(mkdocsConfigPath);
      } catch {
        return {
          success: false,
          siteFolder: '',
          error: `mkdocs.yml not found in ${projectPath}`,
        };
      }

      // Check if mkdocs is installed
      try {
        await execAsync('mkdocs --version');
      } catch {
        return {
          success: false,
          siteFolder: '',
          error: 'MkDocs is not installed. Install it with: pip install mkdocs mkdocs-material',
        };
      }

      // Build the site
      const { stdout, stderr } = await execAsync('mkdocs build', {
        cwd: projectPath,
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      });

      const siteFolder = path.join(projectPath, 'site');

      // Verify site folder was created
      try {
        await fs.access(siteFolder);
      } catch {
        return {
          success: false,
          siteFolder: '',
          error: 'Site folder was not created after mkdocs build',
          output: stdout + stderr,
        };
      }

      return {
        success: true,
        siteFolder,
        output: stdout,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const stderr = (error as any).stderr || '';
      
      return {
        success: false,
        siteFolder: '',
        error: errorMessage,
        output: stderr,
      };
    }
  }

  /**
   * Check if MkDocs is installed and available
   */
  async isMkDocsInstalled(): Promise<boolean> {
    try {
      await execAsync('mkdocs --version');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get MkDocs version
   */
  async getMkDocsVersion(): Promise<string | null> {
    try {
      const { stdout } = await execAsync('mkdocs --version');
      return stdout.trim();
    } catch {
      return null;
    }
  }
}
