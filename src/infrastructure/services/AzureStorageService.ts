import { Injectable } from '@nestjs/common';
import { BlobServiceClient, ContainerClient } from '@azure/storage-blob';
import { promises as fs } from 'fs';
import * as path from 'path';
import glob from 'fast-glob';
import { exec } from 'child_process';
import { promisify } from 'util';
import { AppConfigurationService } from './AppConfigurationService.js';

const execAsync = promisify(exec);

/**
 * Service for uploading documentation to Azure Storage (Knowledge Center)
 * Supports two authentication methods:
 * 1. Azure CLI (--auth-mode login) - Preferred for Azure DevOps pipelines
 * 2. Connection String - For Kubernetes/local development
 * 
 * Configuration is loaded from Azure App Configuration if available,
 * otherwise falls back to environment variables
 */
@Injectable()
export class AzureStorageService {
  private connectionString: string | undefined;
  private storageAccount: string;
  private containerName = '$web';
  private preferredMethod: 'cli' | 'sdk' | 'auto';
  private configInitialized = false;

  constructor(private appConfigService: AppConfigurationService) {
    // Default values from environment (fallback)
    this.connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
    this.storageAccount = process.env.AZURE_STORAGE_ACCOUNT || 'knowledgecentersatrack';
    this.preferredMethod = (process.env.AZURE_STORAGE_METHOD as 'cli' | 'sdk' | 'auto') || 'auto';
  }

  /**
   * Initialize configuration from App Configuration or environment variables
   * Called lazily on first use
   */
  private async initializeConfig(): Promise<void> {
    if (this.configInitialized) {
      return;
    }

    // Try to load from App Configuration first
    if (this.appConfigService.enabled()) {
      console.log('🔄 Loading Azure Storage config from App Configuration...');
      try {
        const config = await this.appConfigService.getAzureStorageConfig();
        
        if (config.connectionString) {
          this.connectionString = config.connectionString;
          console.log('✅ Azure Storage connection string loaded from App Configuration');
        }
        
        if (config.accountName) {
          this.storageAccount = config.accountName;
          console.log(`✅ Azure Storage account: ${this.storageAccount}`);
        }
        
        if (config.method) {
          this.preferredMethod = config.method;
          console.log(`✅ Azure Storage method: ${this.preferredMethod}`);
        }
      } catch (error) {
        console.error('⚠️  Failed to load config from App Configuration, using fallback values:', error);
      }
    } else {
      console.log('ℹ️  Using Azure Storage config from environment variables');
    }

    this.configInitialized = true;
  }

  /**
   * Check if Azure Storage is enabled (either CLI or SDK)
   */
  async isEnabled(): Promise<boolean> {
    await this.initializeConfig();
    
    if (this.preferredMethod === 'cli' || this.preferredMethod === 'auto') {
      const cliAvailable = await this.isAzureCliAvailable();
      if (cliAvailable) return true;
    }
    
    if (this.preferredMethod === 'sdk' || this.preferredMethod === 'auto') {
      return !!this.connectionString && this.connectionString.length > 0;
    }
    
    return false;
  }

  /**
   * Get connection status without exposing credentials
   */
  async getConnectionStatus(): Promise<string> {
    await this.initializeConfig();
    
    const methods: string[] = [];
    
    if (await this.isAzureCliAvailable()) {
      methods.push('Azure CLI ');
    }
    
    if (this.connectionString) {
      methods.push('Connection String ');
    }
    
    if (methods.length === 0) {
      return ' Not configured (neither Azure CLI nor Connection String available)';
    }
    
    return methods.join(' | ');
  }

 /**
   * Check if Azure CLI is available and authenticated
   */
  private async isAzureCliAvailable(): Promise<boolean> {
    try {
      await execAsync('az account show --output none');
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Publish MkDocs site to Azure Storage
   * Automatically selects best method: Azure CLI (preferred) or SDK
   */
  async publishSite(siteFolder: string, siteName: string): Promise<{
    success: boolean;
    url: string;
    filesUploaded: number;
    errors: string[];
    method: 'cli' | 'sdk';
  }> {
    try {
      await this.initializeConfig();
      
      if (!(await this.isEnabled())) {
        throw new Error('Azure Storage is not configured. Need either Azure CLI logged in or AZURE_STORAGE_CONNECTION_STRING');
      }

      try {
        await fs.access(siteFolder);
      } catch {
        throw new Error(`Site folder does not exist: ${siteFolder}. Did you run mkdocs build?`);
      }

      const cliAvailable = await this.isAzureCliAvailable();
      
      if ((this.preferredMethod === 'cli' || this.preferredMethod === 'auto') && cliAvailable) {
        console.log(' Using Azure CLI for publication...');
        const result = await this.publishWithCli(siteFolder, siteName);
        return { ...result, method: 'cli' };
      }
      
      if ((this.preferredMethod === 'sdk' || this.preferredMethod === 'auto') && this.connectionString) {
        console.log(' Using Azure Storage SDK for publication...');
        const result = await this.publishWithSdk(siteFolder, siteName);
        return { ...result, method: 'sdk' };
      }

      throw new Error('No authentication method available. Need either Azure CLI or Connection String');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        success: false,
        url: '',
        filesUploaded: 0,
        errors: [errorMessage],
        method: 'sdk',
      };
    }
  }

  private async publishWithCli(siteFolder: string, siteName: string): Promise<{
    success: boolean;
    url: string;
    filesUploaded: number;
    errors: string[];
  }> {
    try {
      const destination = `$web/${siteName}`;
      let stdout = '';
      let stderr = '';

      try {
        const loginCommand = `az storage blob upload-batch --account-name "${this.storageAccount}" --auth-mode login --destination "${destination}" --source "${siteFolder}" --overwrite true --output json`;
        const loginResult = await execAsync(loginCommand);
        stdout = loginResult.stdout;
        stderr = loginResult.stderr;
      } catch (loginError) {
        const keyCommand = `az storage blob upload-batch --account-name "${this.storageAccount}" --auth-mode key --destination "${destination}" --source "${siteFolder}" --overwrite true --output json`;
        const keyResult = await execAsync(keyCommand);
        stdout = keyResult.stdout;
        stderr = keyResult.stderr;
      }
      
      if (stderr && !stderr.includes('WARNING')) {
        throw new Error(`Azure CLI error: ${stderr}`);
      }

      const files = await glob('**/*', {
        cwd: siteFolder,
        onlyFiles: true,
        dot: true,
      });

      const url = `https://${this.storageAccount}.z20.web.core.windows.net/${siteName}/`;

      return {
        success: true,
        url,
        filesUploaded: files.length,
        errors: [],
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        url: '',
        filesUploaded: 0,
        errors: [errorMessage],
      };
    }
  }

  private async publishWithSdk(siteFolder: string, siteName: string): Promise<{
    success: boolean;
    url: string;
    filesUploaded: number;
    errors: string[];
  }> {
    const errors: string[] = [];
    let filesUploaded = 0;

    try {
      const blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString!);
      const containerClient = blobServiceClient.getContainerClient(this.containerName);

      const files = await glob('**/*', {
        cwd: siteFolder,
        onlyFiles: true,
        dot: true,
      });

      if (files.length === 0) {
        throw new Error(`No files found in site folder: ${siteFolder}`);
      }

      for (const file of files) {
        try {
          const filePath = path.join(siteFolder, file);
          const blobName = `${siteName}/${file.replace(/\\/g, '/')}`;
          
          const blockBlobClient = containerClient.getBlockBlobClient(blobName);
          const fileContent = await fs.readFile(filePath);
          const contentType = this.getContentType(file);
          
          await blockBlobClient.upload(fileContent, fileContent.length, {
            blobHTTPHeaders: {
              blobContentType: contentType,
            },
          });

          filesUploaded++;
        } catch (error) {
          errors.push(`Failed to upload ${file}: ${error}`);
        }
      }

      const url = `https://${this.storageAccount}.z20.web.core.windows.net/${siteName}/`;

      return {
        success: errors.length === 0,
        url,
        filesUploaded,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        success: false,
        url: '',
        filesUploaded,
        errors: [errorMessage],
      };
    }
  }

  private getContentType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    
    const contentTypes: Record<string, string> = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.xml': 'application/xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif':  'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.eot': 'application/vnd.ms-fontobject',
      '.otf': 'font/otf',
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.pdf': 'application/pdf',
      '.zip': 'application/zip',
    };

    return contentTypes[ext] || 'application/octet-stream';
  }

  async deleteSite(siteName: string): Promise<{
    success: boolean;
    filesDeleted: number;
    errors: string[];
  }> {
    const errors: string[] = [];
    let filesDeleted = 0;

    try {
      await this.initializeConfig();
      
      if (!(await this.isEnabled())) {
        throw new Error('Azure Storage is not configured');
      }

      if (!this.connectionString) {
        throw new Error('Connection string required for deletion. Azure CLI method not supported for delete operations.');
      }

      const blobServiceClient = BlobServiceClient.fromConnectionString(this.connectionString!);
      const containerClient = blobServiceClient.getContainerClient(this.containerName);

      const prefix = `${siteName}/`;
      const iterator = containerClient.listBlobsFlat({ prefix });

      for await (const blob of iterator) {
        try {
          await containerClient.deleteBlob(blob.name);
          filesDeleted++;
        } catch (error) {
          errors.push(`Failed to delete ${blob.name}: ${error}`);
        }
      }

      return {
        success: errors.length === 0,
        filesDeleted,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        success: false,
        filesDeleted,
        errors: [errorMessage, ...errors],
      };
    }
  }
}
