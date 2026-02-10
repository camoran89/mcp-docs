# Esquema de Metadatos Estándar para Componentes

Este documento describe el esquema unificado de metadatos para componentes de software (APIs, UI, Workers, Jobs, etc.) que permite autogenerar documentación técnica completa.

## Propósito

El esquema de metadatos estándar tiene como objetivo:

1. **Unificar la estructura** de metadatos para todos los tipos de componentes
2. **Facilitar la extracción automática** de información relevante del código fuente
3. **Autogenerar documentación** técnica completa y consistente
4. **Soportar análisis de atributos de calidad** mediante información estructurada
5. **Mantener trazabilidad** entre código, metadatos y documentación

## Estructura General

El esquema está organizado en secciones principales:

- **Información Básica**: Identificación y descripción del componente
- **Tecnologías y Patrones**: Stack tecnológico y patrones arquitectónicos
- **Funcionalidad**: Endpoints, componentes, servicios, jobs según el tipo
- **Integraciones**: Sistemas externos, bases de datos, APIs, colas, etc.
- **Configuración**: Build, despliegue, testing, monitoreo
- **Calidad**: Seguridad, resiliencia, performance, observabilidad
- **Infraestructura**: Plataforma, escalabilidad, alta disponibilidad

## Campos Requeridos

Los siguientes campos son **obligatorios** en todos los componentes:

- `nombre_componente`: Identificador único del componente
- `tipo_componente`: Tipo de componente según su función
- `responsabilidad_primaria`: Descripción de la responsabilidad principal
- `tecnologias_clave`: Lista de tecnologías principales utilizadas
- `version`: Versión actual del componente

## Campos por Tipo de Componente

### Campos Específicos por Tipo

#### API / Servicios Backend

**Campos requeridos adicionales:**
- `endpoints_principales`: Lista de endpoints expuestos
- `versionado_api`: Información de versionado de API
- `integraciones_externas.bases_de_datos`: Bases de datos utilizadas

**Campos recomendados:**
- `integraciones_externas.apis_externas`: APIs externas consumidas
- `integraciones_externas.servicios_identidad`: Servicios de autenticación
- `documentacion.swagger_openapi`: Documentación de API
- `resiliencia`: Patrones de resiliencia implementados
- `observabilidad`: Configuración de logging, métricas y tracing

#### Frontend / UI / PWA

**Campos requeridos adicionales:**
- `componentes_principales`: Componentes principales de la UI
- `servicios_principales`: Servicios de negocio utilizados

**Campos recomendados:**
- `caracteristicas_pwa`: Si es PWA, características específicas
- `internacionalizacion`: Configuración de i18n
- `validaciones_personalizadas`: Validaciones implementadas
- `build_deployment.optimizaciones`: Optimizaciones de build
- `usuarios`: Tipos de usuarios que interactúan con la UI

#### Workers / Jobs / Schedulers

**Campos requeridos adicionales:**
- `jobs_tareas`: Lista de jobs o tareas programadas
- `integraciones_externas.colas_mensajeria`: Colas de mensajería utilizadas

**Campos recomendados:**
- `resiliencia.retry`: Política de reintentos
- `observabilidad`: Configuración de logging y métricas
- `infraestructura.escalabilidad`: Configuración de escalabilidad

#### Microfrontends

**Campos requeridos adicionales:**
- `integraciones_externas.single_spa_integration`: Configuración de Single-SPA
- `componentes_principales`: Componentes principales

**Campos recomendados:**
- `build_deployment.ci_cd`: Configuración de CI/CD
- `internacionalizacion`: Configuración de i18n

## Descripción Detallada de Campos

### Información Básica

#### `nombre_componente` (requerido)
- **Tipo**: String
- **Formato**: `[a-z0-9-]+` (minúsculas, números y guiones)
- **Descripción**: Identificador único del componente usado para tracing y documentación
- **Ejemplo**: `"predrive-checklist-api"`, `"notification-worker"`

#### `tipo_componente` (requerido)
- **Tipo**: String (enum)
- **Valores permitidos**: 
  - `api`: API REST o servicio backend
  - `frontend`: Aplicación frontend web
  - `pwa`: Progressive Web App
  - `mobile`: Aplicación móvil nativa
  - `worker`: Worker o procesador de tareas
  - `job`: Job programado o batch
  - `service`: Servicio backend genérico
  - `library`: Biblioteca o paquete reutilizable
  - `microfrontend`: Microfrontend (Single-SPA, etc.)
  - `batch`: Proceso batch
  - `scheduler`: Scheduler o planificador
  - `event-processor`: Procesador de eventos
  - `gateway`: API Gateway
  - `database`: Base de datos
  - `cache`: Sistema de caché
  - `queue`: Cola de mensajería
  - `storage`: Sistema de almacenamiento

#### `version` (requerido)
- **Tipo**: String
- **Formato**: Semver recomendado (ej: `1.0.0`, `2.3.1`)
- **Descripción**: Versión actual del componente

#### `responsabilidad_primaria` (requerido)
- **Tipo**: String
- **Longitud**: 20-500 caracteres
- **Descripción**: Descripción clara y concisa de la responsabilidad principal
- **Ejemplo**: `"Gestión de chequeos preoperativos de vehículos para conductores"`

### Tecnologías y Patrones

#### `tecnologias_clave` (requerido)
- **Tipo**: Array de strings
- **Descripción**: Lista de tecnologías principales con versiones cuando aplique
- **Ejemplo**: `[".NET 7.0", "ASP.NET Core Web API", "Entity Framework Core 7.0"]`

#### `patrones_arquitectonicos_usados`
- **Tipo**: Array de strings
- **Descripción**: Patrones arquitectónicos y de diseño implementados
- **Ejemplo**: `["Clean Architecture", "Repository Pattern", "Dependency Injection", "CQRS"]`

### Funcionalidad

#### `endpoints_principales` (para APIs)
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "metodo": "GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD",
    "ruta": "/api/endpoint/{param}",
    "descripcion": "Descripción del endpoint",
    "version": "v1",
    "autenticacion_requerida": true,
    "autorizacion": ["role1", "role2"]
  }
  ```

#### `componentes_principales` (para UI)
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "HomeComponent",
    "descripcion": "Dashboard principal",
    "ruta": "/home"
  }
  ```

#### `servicios_principales` (para todos los tipos)
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "LoginService",
    "descripcion": "Autenticación y gestión de sesiones",
    "tipo": "business|data|integration|utility|infrastructure"
  }
  ```

#### `jobs_tareas` (para Workers/Jobs)
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "ProcessNotifications",
    "descripcion": "Procesa notificaciones pendientes",
    "frecuencia": "0 */5 * * * *",
    "timeout": "30s",
    "retry_policy": {
      "max_attempts": 3,
      "backoff_strategy": "exponential",
      "initial_delay": "1s"
    }
  }
  ```

### Integraciones Externas

#### `integraciones_externas.bases_de_datos`
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "TestVehicleenlistmentDB",
    "servidor": "svrelasticpooltestgi.database.windows.net",
    "tipo": "SQL Server|PostgreSQL|MySQL|MongoDB|Cosmos DB|Redis|Elasticsearch|SQL Server Azure|Azure SQL Database",
    "ambiente": "Development|Test|Staging|Production|Development/Test",
    "uso": "Almacenamiento principal de chequeos"
  }
  ```

#### `integraciones_externas.almacenamiento`
- **Tipo**: Array de objetos
- **Descripción**: Recursos de almacenamiento (cloud o on-premise)
- **Estructura**:
  ```json
  {
    "nombre": "stotestvehicleenlistment",
    "tipo": "Blob Storage|S3|Cloud Storage|Table Storage|File Storage|Queue Storage|Local",
    "ambiente": "Development|Test|Staging|Production",
    "uso": "Almacenamiento de imágenes y documentos"
  }
  ```

#### `integraciones_externas.apis_externas`
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "Delivery Management Vehicle API",
    "url_test": "https://testapi.satrack.com",
    "url_prod": "https://api.satrack.com",
    "endpoints": ["/api/Clients/", "/api/vehicles/"],
    "version": "v1",
    "autenticacion": "OAuth2|API Key|Bearer Token|Basic Auth"
  }
  ```

#### `integraciones_externas.servicios_identidad`
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "Keycloak|Azure AD|Auth0|Okta",
    "url_test": "https://testkeycloak.satrack.com:8443",
    "url_prod": "https://keycloak.satrack.com:8080/auth/",
    "realm": "satrack-base",
    "client_id": "deliverymgmt-web",
    "grant_type": "password|client_credentials|authorization_code|implicit"
  }
  ```

#### `integraciones_externas.colas_mensajeria` (para Workers/Event Processors)
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "notification-queue",
    "tipo": "Azure Service Bus|Azure Event Hub|RabbitMQ|Kafka|Azure Queue Storage|Redis Pub/Sub",
    "topics": ["notifications", "alerts"],
    "ambiente": "Development|Test|Staging|Production",
    "uso": "Cola de notificaciones pendientes"
  }
  ```

#### `integraciones_externas.cache`
- **Tipo**: Array de objetos
- **Estructura**:
  ```json
  {
    "nombre": "redis-cache",
    "tipo": "Redis|In-Memory|Distributed Cache|Azure Cache for Redis",
    "ambiente": "Development|Test|Staging|Production",
    "uso": "Caché de plantillas de checklist"
  }
  ```

### Configuración de API

#### `versionado_api` (para APIs)
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "version_actual": "v1.0, v2.0",
    "metodo_versionado": "URL Segment|Query String|Header|URL Segment, Query String",
    "deprecacion_politica": "Versiones deprecadas después de 6 meses"
  }
  ```

### Características PWA

#### `caracteristicas_pwa` (solo para PWAs)
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "service_worker": {
      "habilitado": true,
      "configuracion": "ngsw-config.json",
      "cache_strategy": "freshness|performance|network-first|cache-first|network-only|cache-only",
      "cache_max_age": "2d",
      "cache_max_size": 40,
      "timeout": "5s"
    },
    "offline_support": {
      "base_datos_local": "PouchDB|IndexedDB|localStorage",
      "sincronizacion_automatica": true,
      "almacenamiento_local": "localStorage|sessionStorage|IndexedDB",
      "capacidad_offline": "Completa para enlistamientos"
    },
    "manifest": {
      "archivo": "manifest.webmanifest",
      "instalable": true,
      "modo_standalone": true
    }
  }
  ```

### Internacionalización

#### `internacionalizacion` (principalmente para UI)
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "idiomas_soportados": ["es", "en"],
    "archivos_traduccion": ["assets/i18n/es.json", "assets/i18n/en.json"],
    "libreria": "ngx-translate|i18next|react-i18next",
    "idioma_por_defecto": "es"
  }
  ```

### Seguridad

#### `seguridad`
- **Tipo**: Array de strings
- **Descripción**: Medidas de seguridad implementadas
- **Ejemplo**: `["Keycloak OAuth2", "Bearer Token Authentication", "CORS Policy", "HTTPS Redirection"]`

#### `validaciones_personalizadas` (principalmente para UI)
- **Tipo**: Array de strings
- **Descripción**: Validaciones personalizadas implementadas
- **Ejemplo**: `["serviceCodesValidator - Validación de códigos de servicio"]`

### Build y Despliegue

#### `build_deployment`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "docker": {
      "base_image": "node:10.13.0-slim|mcr.microsoft.com/dotnet/aspnet:7.0",
      "web_server": "nginx:1.15.0-alpine|IIS",
      "multi_stage_build": true
    },
    "build_configurations": ["development", "staging", "test", "production"],
    "optimizaciones": ["AOT Compilation", "Tree Shaking", "Code Splitting", "Bundle Optimization"],
    "ci_cd": {
      "plataforma": "Azure DevOps|GitHub Actions|Jenkins|GitLab CI|CircleCI",
      "pipeline_url": "https://dev.azure.com/...",
      "build_definition_id": "123"
    }
  }
  ```

### Testing

#### `testing`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "unit_testing": "Jasmine + Karma|Jest|xUnit|NUnit",
    "integration_testing": "Protractor|Cypress|Selenium|Postman",
    "e2e_testing": "Protractor|Cypress|Playwright",
    "coverage": "Istanbul|Coverlet|JaCoCo",
    "coverage_porcentaje": 75,
    "linting": "TSLint + Codelyzer|ESLint|StyleCop"
  }
  ```

### Monitoreo y Observabilidad

#### `monitoreo_logging`
- **Tipo**: Array de strings
- **Descripción**: Herramientas y configuraciones de monitoreo y logging
- **Ejemplo**: `["Application Insights", "Health Checks", "Structured Logging", "Performance Monitoring"]`

#### `observabilidad`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "logging": {
      "framework": "Serilog|NLog|Log4Net|Winston",
      "nivel": "Trace|Debug|Information|Warning|Error|Critical",
      "estructurado": true
    },
    "metrics": {
      "herramienta": "Application Insights|Prometheus|Datadog|New Relic",
      "custom_metrics": ["request_count", "response_time", "error_rate"]
    },
    "tracing": {
      "habilitado": true,
      "herramienta": "Application Insights|Jaeger|Zipkin|OpenTelemetry",
      "distributed_tracing": true
    },
    "alerting": {
      "herramienta": "Application Insights|Azure Monitor|PagerDuty|OpsGenie",
      "alertas_configuradas": ["error_rate > 5%", "response_time > 2s"]
    }
  }
  ```

### Infraestructura

#### `infraestructura`
- **Tipo**: Objeto
- **Descripción**: Información de infraestructura y despliegue (cloud-agnostic)
- **Estructura**:
  ```json
  {
    "plataforma": "Azure|AWS|GCP|On-Premise|Hybrid",
    "servicios": [
      {
        "nombre": "App Service|AWS Lambda|GCP Cloud Functions",
        "tipo": "Compute|Storage|Database|Messaging|Monitoring|Networking|Security",
        "ambiente": "Development|Test|Staging|Production"
      }
    ],
    "escalabilidad": {
      "auto_scaling": true,
      "min_instances": 1,
      "max_instances": 10,
      "escalabilidad_tipo": "horizontal|vertical|ambos"
    },
    "alta_disponibilidad": {
      "habilitada": true,
      "redundancia": "zonal|regional|geografica",
      "sla": "99.9%"
    }
  }
  ```

### Resiliencia

#### `resiliencia`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "circuit_breaker": {
      "habilitado": true,
      "herramienta": "Polly|Hystrix|Resilience4j",
      "threshold": 5,
      "timeout": "30s"
    },
    "retry": {
      "habilitado": true,
      "max_attempts": 3,
      "backoff_strategy": "exponential|linear|fixed"
    },
    "health_checks": {
      "habilitados": true,
      "endpoint": "/health|/api/health|/healthz",
      "dependencias": ["database", "external-api"]
    }
  }
  ```

### Performance

#### `performance`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "caching": {
      "habilitado": true,
      "tipo": ["in-memory", "distributed", "http", "browser"],
      "ttl_default": "5m|1h|24h"
    },
    "paginacion": {
      "habilitada": true,
      "tamaño_default": 20,
      "tamaño_maximo": 100
    },
    "compresion": true,
    "cdn": true
  }
  ```

### Repositorio

#### `repositorio`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "url": "https://dev.azure.com/...",
    "plataforma": "Azure DevOps|GitHub|GitLab|Bitbucket",
    "rama_principal": "main|master|develop"
  }
  ```

### Documentación

#### `documentacion`
- **Tipo**: Objeto
- **Estructura**:
  ```json
  {
    "swagger_openapi": {
      "habilitado": true,
      "url": "/swagger|/api/swagger|/swagger/index.html",
      "version": "3.0|2.0"
    },
    "readme": "README.md|docs/README.md",
    "documentacion_adicional": ["docs/arquitectura.md", "docs/guia-desarrollo.md"]
  }
  ```

## Ejemplos por Tipo de Componente

### Ejemplo: API REST

```json
{
  "nombre_componente": "predrive-checklist-api",
  "tipo_componente": "api",
  "version": "1.0.0",
  "responsabilidad_primaria": "Gestión de chequeos preoperativos de vehículos",
  "tecnologias_clave": [".NET 7.0", "ASP.NET Core Web API", "Entity Framework Core"],
  "endpoints_principales": [
    {
      "metodo": "POST",
      "ruta": "/api/enlisment",
      "descripcion": "Registro de chequeos preoperativos",
      "autenticacion_requerida": true
    }
  ],
  "integraciones_externas": {
    "bases_de_datos": [...],
    "apis_externas": [...]
  }
}
```

### Ejemplo: PWA

```json
{
  "nombre_componente": "predrive-checklist-pwa",
  "tipo_componente": "pwa",
  "version": "0.7.0",
  "responsabilidad_primaria": "Interfaz de usuario para gestión de chequeos preoperativos",
  "tecnologias_clave": ["Angular 8.2.7", "TypeScript 3.5.3", "PouchDB 7.1.1"],
  "componentes_principales": [...],
  "caracteristicas_pwa": {
    "service_worker": {...},
    "offline_support": {...}
  }
}
```

### Ejemplo: Worker

```json
{
  "nombre_componente": "notification-worker",
  "tipo_componente": "worker",
  "version": "1.2.0",
  "responsabilidad_primaria": "Procesamiento de notificaciones pendientes",
  "tecnologias_clave": [".NET 7.0", "Azure Functions"],
  "jobs_tareas": [
    {
      "nombre": "ProcessNotifications",
      "descripcion": "Procesa notificaciones pendientes",
      "frecuencia": "0 */5 * * * *",
      "timeout": "30s"
    }
  ],
  "integraciones_externas": {
    "colas_mensajeria": [...]
  }
}
```

## Validación del Esquema

El esquema JSON Schema puede ser validado usando herramientas como:

- **ajv**: Validador JSON Schema para Node.js
- **jsonschema**: Validador para Python
- **json-schema-validator**: Validador para Java
- **Online validators**: https://www.jsonschemavalidator.net/

## Uso para Autogeneración de Documentación

Este esquema permite:

1. **Extraer información automáticamente** del código fuente
2. **Generar documentación técnica** completa y consistente
3. **Analizar atributos de calidad** mediante información estructurada
4. **Mantener sincronización** entre código y documentación
5. **Facilitar onboarding** de nuevos desarrolladores

## Mantenimiento

- **Actualizar metadatos** cuando cambie el código
- **Validar esquema** antes de generar documentación
- **Mantener consistencia** entre componentes similares
- **Revisar periódicamente** para incluir nuevas tecnologías o patrones

## Referencias

- [JSON Schema Specification](https://json-schema.org/)
- [Semantic Versioning](https://semver.org/)
- [OpenAPI Specification](https://swagger.io/specification/)

