/**
 * Base class for all domain exceptions
 */
export abstract class DomainException extends Error {
  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Exception thrown when a component is not found
 */
export class ComponentNotFoundException extends DomainException {
  constructor(componentId: string) {
    super(`Component with ID '${componentId}' not found`);
  }
}

/**
 * Exception thrown when component validation fails
 */
export class InvalidComponentException extends DomainException {
  constructor(reason: string) {
    super(`Invalid component: ${reason}`);
  }
}

/**
 * Exception thrown when documentation generation fails
 */
export class DocumentationGenerationException extends DomainException {
  constructor(reason: string) {
    super(`Documentation generation failed: ${reason}`);
  }
}

/**
 * Exception thrown when metadata is invalid
 */
export class InvalidMetadataException extends DomainException {
  constructor(reason: string) {
    super(`Invalid metadata: ${reason}`);
  }
}

/**
 * Exception thrown when configuration is invalid
 */
export class InvalidConfigurationException extends DomainException {
  constructor(reason: string) {
    super(`Invalid configuration: ${reason}`);
  }
}

/**
 * Exception thrown when a file operation fails
 */
export class FileOperationException extends DomainException {
  constructor(operation: string, filePath: string, reason?: string) {
    const message = reason
      ? `Failed to ${operation} file '${filePath}': ${reason}`
      : `Failed to ${operation} file '${filePath}'`;
    super(message);
  }
}
