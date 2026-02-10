import { Injectable } from '@nestjs/common';
import { userInfo } from 'os';

/**
 * Service for detecting current user from various sources
 * Mimics the user detection logic from Python MCP
 */
@Injectable()
export class UserDetectionService {
  private registeredUser: string | null = null;
  private registeredIp: string | null = null;
  private registeredProject: string | null = null;

  /**
   * Register user identity explicitly
   */
  identify(user: string, ip?: string, project?: string): void {
    this.registeredUser = this.normalizeUser(user);
    this.registeredIp = ip || null;
    this.registeredProject = project || null;
  }

  /**
   * Get current user using multiple detection methods
   * 
   * Priority order:
   * 1. User registered explicitly with identify()
   * 2. Environment variable MCP_USER
   * 3. Environment variable VSCODE_USER
   * 4. Environment variable USER (Unix/Linux)
   * 5. Environment variable USERNAME (Windows)
   * 6. OS userInfo() (system user)
   * 7. "unknown" as last resort
   */
  getCurrentUser(): string {
    let user =
      this.registeredUser ||
      process.env.MCP_USER ||
      process.env.VSCODE_USER ||
      process.env.USER ||
      process.env.USERNAME ||
      null;

    // If still no user, try OS userInfo
    if (!user) {
      try {
        user = userInfo().username;
      } catch {
        user = 'unknown';
      }
    }

    return this.normalizeUser(user || 'unknown');
  }

  /**
   * Get registered IP address (if any)
   */
  getRegisteredIp(): string | null {
    return this.registeredIp;
  }

  /**
   * Get registered project (if any)
   */
  getRegisteredProject(): string | null {
    return this.registeredProject;
  }

  /**
   * Normalize username:
   * - Extract username from email (before @)
   * - Replace underscores with dots
   * - Convert to lowercase
   */
  normalizeUser(user: string): string {
    if (!user || user === 'unknown') {
      return 'unknown';
    }

    // If email, extract username part
    if (user.includes('@')) {
      user = user.split('@')[0];
    }

    // Replace underscores with dots and lowercase
    return user.replace(/_/g, '.').toLowerCase();
  }

  /**
   * Check if user has been registered
   */
  hasRegisteredUser(): boolean {
    return this.registeredUser !== null;
  }

  /**
   * Clear registered identity (useful for testing)
   */
  clear(): void {
    this.registeredUser = null;
    this.registeredIp = null;
    this.registeredProject = null;
  }
}
