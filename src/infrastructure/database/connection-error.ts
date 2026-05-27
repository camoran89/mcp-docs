import { CONNECTION_ERROR_CODES } from './connection-error-codes.js';
import { CONNECTION_ERROR_MESSAGES } from './connection-error-messages.js';

/**
 * Returns true when the error is caused by a transient network / connection problem.
 */
export function isConnectionError(error: Error): boolean {
  return (
    CONNECTION_ERROR_CODES.some(code => error.message.includes(code)) ||
    CONNECTION_ERROR_MESSAGES.some(msg => error.message.includes(msg))
  );
}
