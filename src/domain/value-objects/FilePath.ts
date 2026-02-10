import { ValueObject } from './ValueObject.js';
import * as path from 'path';

interface FilePathProps {
  value: string;
}

/**
 * Value object representing a file path
 * Ensures path validity and provides path manipulation methods
 */
export class FilePath extends ValueObject<FilePathProps> {
  private constructor(props: FilePathProps) {
    super(props);
  }

  get value(): string {
    return this.props.value;
  }

  public static create(filePath: string): FilePath {
    if (!filePath || filePath.trim() === '') {
      throw new Error('File path cannot be empty');
    }

    const normalizedPath = path.normalize(filePath);
    return new FilePath({ value: normalizedPath });
  }

  public join(...paths: string[]): FilePath {
    const joinedPath = path.join(this.props.value, ...paths);
    return FilePath.create(joinedPath);
  }

  public getDirectory(): FilePath {
    const dir = path.dirname(this.props.value);
    return FilePath.create(dir);
  }

  public getFileName(): string {
    return path.basename(this.props.value);
  }

  public getExtension(): string {
    return path.extname(this.props.value);
  }

  public toString(): string {
    return this.props.value;
  }
}
