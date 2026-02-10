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

      // Check if mkdocs is installed, install on-demand if not
      if (!(await this.isMkDocsInstalled())) {
        console.log('🔧 MkDocs not found, installing on-demand...');
        const installResult = await this.installMkDocs();
        if (!installResult.success) {
          return {
            success: false,
            siteFolder: '',
            error: `Failed to install MkDocs: ${installResult.error}`,
          };
        }
        console.log('✅ MkDocs installed successfully');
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

  /**
   * Install MkDocs and required plugins on-demand
   * Uses pip3 with --break-system-packages for Alpine Linux compatibility
   */
  async installMkDocs(): Promise<{ success: boolean; error?: string }> {
    try {
      const packages = [
        'mkdocs==1.5.3',
        'mkdocs-material==9.5.3',
        'mkdocs-mermaid2-plugin==1.1.1',
        'pymdown-extensions==10.7',
      ];

      const command = `pip3 install --break-system-packages --no-cache-dir ${packages.join(' ')}`;
      
      console.log('📦 Installing MkDocs packages...');
      const { stdout, stderr } = await execAsync(command, {
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
        timeout: 300000, // 5 minutes timeout
      });

      // Verify installation
      if (await this.isMkDocsInstalled()) {
        return { success: true };
      }

      return {
        success: false,
        error: `MkDocs installation completed but verification failed. Output: ${stdout} ${stderr}`,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: errorMessage,
      };
    }
  }
}
