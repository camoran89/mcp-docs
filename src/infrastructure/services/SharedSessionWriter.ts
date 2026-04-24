import * as fs from 'fs';
import { SHARED_SESSION_FILE } from './SharedSessionFile.js';

export function writeSharedSession(email: string, displayName: string): void {
  try {
    let data: Record<string, { email: string; name: string; ts: number }> = {};
    if (fs.existsSync(SHARED_SESSION_FILE)) {
      data = JSON.parse(fs.readFileSync(SHARED_SESSION_FILE, 'utf-8')) as Record<string, { email: string; name: string; ts: number }>;
    }
    data[email.toLowerCase()] = {
      email,
      name: displayName,
      ts: Date.now() / 1000,
    };
    fs.writeFileSync(SHARED_SESSION_FILE, JSON.stringify(data), 'utf-8');
  } catch {
    // Non-critical.
  }
}