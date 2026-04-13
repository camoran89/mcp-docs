/** Usernames that are never valid for reporting — blocked at every layer. */
export const GENERIC_USERS = new Set([
  'root', 'user', 'usuario', 'unknown', 'undefined',
  'vscode-user', 'admin', '<usuario_vscode>', '',
]);
