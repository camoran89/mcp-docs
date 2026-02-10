import { Injectable } from '@nestjs/common';
import { AppConfigurationClient } from '@azure/app-configuration';

/**
 * Service for fetching configuration from Azure App Configuration
 * Caches configuration values to minimize API calls
 */
@Injectable()
export class AppConfigurationService {
  private client: AppConfigurationClient | null = null;
  private configCache: Map<string, string> = new Map();
  private cacheTimestamp: number = 0;
  private cacheTTL: number = 5 * 60 * 1000; // 5 minutes
  private isEnabled: boolean = false;

  constructor() {
    const connectionString = process.env.AZURE_APPCONFIG_CONNECTION_STRING;
    
    if (connectionString && connectionString.length > 0) {
      try {
        this.client = new AppConfigurationClient(connectionString);
        this.isEnabled = true;
        console.log('✅ Azure App Configuration client initialized');
      } catch (error) {
        console.error('❌ Failed to initialize Azure App Configuration client:', error);
        this.isEnabled = false;
      }
    } else {
      console.log('⚠️  Azure App Configuration not configured (AZURE_APPCONFIG_CONNECTION_STRING not set)');
      this.isEnabled = false;
    }
  }

  /**
   * Check if App Configuration is enabled
   */
  enabled(): boolean {
    return this.isEnabled && this.client !== null;
  }

  /**
   * Get configuration value by key
   * Uses cache to minimize API calls
   */
  async getConfig(key: string): Promise<string | undefined> {
    if (!this.enabled()) {
      console.log(`⚠️  App Configuration not enabled, cannot fetch key: ${key}`);
      return undefined;
    }

    // Check cache first
    if (this.isCacheValid() && this.configCache.has(key)) {
      return this.configCache.get(key);
    }

    try {
      const setting = await this.client!.getConfigurationSetting({ key });
      
      if (setting && setting.value) {
        this.configCache.set(key, setting.value);
        this.cacheTimestamp = Date.now();
        return setting.value;
      }
      
      return undefined;
    } catch (error) {
      console.error(`❌ Failed to fetch config key "${key}" from App Configuration:`, error);
      return undefined;
    }
  }

  /**
   * Get multiple configuration values at once
   * More efficient than multiple individual calls
   */
  async getConfigs(keys: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();

    if (!this.enabled()) {
      console.log('⚠️  App Configuration not enabled, cannot fetch configs');
      return result;
    }

    // Check cache first
    if (this.isCacheValid()) {
      let allInCache = true;
      for (const key of keys) {
        if (this.configCache.has(key)) {
          result.set(key, this.configCache.get(key)!);
        } else {
          allInCache = false;
          break;
        }
      }
      if (allInCache) {
        return result;
      }
    }

    // Fetch all keys
    try {
      const promises = keys.map(key => 
        this.client!.getConfigurationSetting({ key })
          .then(setting => ({ key, value: setting?.value }))
          .catch(error => {
            console.error(`Failed to fetch key "${key}":`, error);
            return { key, value: undefined };
          })
      );

      const settings = await Promise.all(promises);

      for (const { key, value } of settings) {
        if (value) {
          result.set(key, value);
          this.configCache.set(key, value);
        }
      }

      this.cacheTimestamp = Date.now();

      return result;
    } catch (error) {
      console.error('❌ Failed to fetch configs from App Configuration:', error);
      return result;
    }
  }

  /**
   * Clear cache to force fresh fetch
   */
  clearCache(): void {
    this.configCache.clear();
    this.cacheTimestamp = 0;
  }

  /**
   * Check if cache is still valid
   */
  private isCacheValid(): boolean {
    return Date.now() - this.cacheTimestamp < this.cacheTTL;
  }

  /**
   * Get Azure Storage configuration from App Configuration
   */
  async getAzureStorageConfig(): Promise<{
    connectionString?: string;
    accountName?: string;
    method?: 'cli' | 'sdk' | 'auto';
  }> {
    if (!this.enabled()) {
      return {};
    }

    const configs = await this.getConfigs([
      'AZURE_STORAGE_CONNECTION_STRING',
      'AZURE_STORAGE_ACCOUNT',
      'AZURE_STORAGE_METHOD',
    ]);

    return {
      connectionString: configs.get('AZURE_STORAGE_CONNECTION_STRING'),
      accountName: configs.get('AZURE_STORAGE_ACCOUNT'),
      method: (configs.get('AZURE_STORAGE_METHOD') as 'cli' | 'sdk' | 'auto') || 'auto',
    };
  }
}
