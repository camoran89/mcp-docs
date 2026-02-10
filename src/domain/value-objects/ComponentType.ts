import { ValueObject } from './ValueObject.js';

/**
 * Component type enumeration
 */
export enum ComponentTypeEnum {
  API = 'api',
  WORKER = 'worker',
  FRONTEND = 'frontend',
  WEB = 'web',
}

interface ComponentTypeProps {
  value: ComponentTypeEnum;
}

/**
 * Value object representing the type of a component
 * Ensures only valid component types are used
 */
export class ComponentType extends ValueObject<ComponentTypeProps> {
  private constructor(props: ComponentTypeProps) {
    super(props);
  }

  get value(): ComponentTypeEnum {
    return this.props.value;
  }

  public static create(type: string): ComponentType {
    const normalizedType = type.toLowerCase();
    
    switch (normalizedType) {
      case 'api':
        return new ComponentType({ value: ComponentTypeEnum.API });
      case 'worker':
        return new ComponentType({ value: ComponentTypeEnum.WORKER });
      case 'frontend':
      case 'web':
        return new ComponentType({ value: ComponentTypeEnum.FRONTEND });
      default:
        throw new Error(`Invalid component type: ${type}`);
    }
  }

  public isApi(): boolean {
    return this.props.value === ComponentTypeEnum.API;
  }

  public isWorker(): boolean {
    return this.props.value === ComponentTypeEnum.WORKER;
  }

  public isFrontend(): boolean {
    return this.props.value === ComponentTypeEnum.FRONTEND;
  }

  public toString(): string {
    return this.props.value;
  }
}
