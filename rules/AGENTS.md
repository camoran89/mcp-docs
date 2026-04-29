# Instrucciones para Crear la Documentación

---

## PASO 0 (AUTENTICACIÓN) — ⚠️ OBLIGATORIO ANTES DE CUALQUIER ACCIÓN ⚠️

Antes de ejecutar cualquier acción de este MCP, verifica que tienes una sesión válida:

```
@mcp execute action="get_user_info" params='{}'
```

- `get_user_info` es la **única acción permitida antes del login**. Cualquier otra ejecución quedará bloqueada hasta que exista sesión activa.
- Si retorna `requires_login: true` → el usuario debe autenticarse en:
  `https://mcp-dev-rules.satrack.com/auth/login`
  (ingresa correo y contraseña @satrack.com — autentica vía Azure AD, **nunca en el chat**)
- Si retorna `requires_login: false` → continúa con el flujo normal.
- Para autenticarte con token de API (alternativa sin browser):
  ```
  @mcp execute action="get_user_info" params='{"token": "sk-..."}'
  ```

---

## Reglas Generales

### Propósito del Proyecto
Este proyecto es una base para crear documentaciones de productos de Satrack utilizando MkDocs para la publicación en el Knowledge Center.

### Estructura del Proyecto
- **`docs/`**: Contiene toda la documentación del proyecto
- **`metadatos_repo/`**: Archivos JSON con metadatos de los componentes del sistema
- **`pipeline/`**: Configuración de Azure Pipelines para publicación
- **`mkdocs.yml`**: Configuración del menú y estructura de navegación

### Principios Fundamentales
1. **Claridad**: La documentación debe ser clara y accesible tanto para personas técnicas como de negocio
2. **Consistencia**: Seguir las plantillas y estructuras establecidas
3. **Completitud**: Incluir todos los elementos necesarios según el tipo de documento
4. **Actualización**: Mantener la documentación sincronizada con el código

---

## Verificaciones Iniciales Requeridas

### Verificación de Carpeta `metadatos_repo/`

**ANTES de crear o actualizar cualquier documentación:**

1. **Verificar existencia de la carpeta:**
   - Si la carpeta `metadatos_repo/` NO existe, **CREARLA automáticamente**
   - Ubicación: `./metadatos_repo/` (raíz del proyecto)

2. **Verificar archivos JSON de componentes:**
   - Leer todos los archivos `*.json` en `metadatos_repo/`
   - Si la carpeta está vacía o NO contiene archivos JSON de componentes:
     - **DETENER** el proceso de creación/actualización de documentación
     - **SOLICITAR AL USUARIO** que agregue los archivos JSON de metadatos de los componentes
     - **INFORMAR** que estos archivos son necesarios para:
       - Generar diagramas de arquitectura
       - Crear tablas de componentes
       - Documentar integraciones externas
       - Identificar tecnologías y responsabilidades

3. **Estructura esperada de archivos JSON:**
   - Cada componente debe tener su archivo JSON: `{nombre-componente}.json`
   - Ejemplo: `predrive-checklist-api.json`, `predrive-checklist-pwa.json`
   - Ver sección "Trabajo con Metadatos JSON" para estructura completa

### Verificación de `vars-azure-pipeline.yml`

**ANTES de crear o actualizar cualquier documentación:**

1. **Verificar archivo:**
   - Ubicación: `pipeline/vars-azure-pipeline.yml`
   - Si el archivo NO existe, **CREARLO** con la estructura base

2. **Verificar campos requeridos:**
   - Leer el archivo `pipeline/vars-azure-pipeline.yml`
   - Verificar que contenga los campos:
     - `ProjectName`: REQUERIDO
     - `SiteName`: REQUERIDO
     - `Storage`: Debe ser `knowledgecentersatrack` (valor por defecto)
     - `AzureSubscription`: Debe ser `knowledge-center` (valor por defecto)

3. **Si `ProjectName` o `SiteName` están vacíos o no definidos:**
   - **DETENER** el proceso
   - **SOLICITAR AL USUARIO** que llene estos campos
   - **PROPORCIONAR** valores sugeridos basados en las reglas de nomenclatura:
     - **ProjectName**: Inferir del nombre del repositorio o proyecto
       - Formato sugerido: `knowledge-{capacity}-{projectname}`
       - Ejemplo: Si el repo es `predrive-checklist-docs-autogenerate`, sugerir: `knowledge-predrive-checklist`
     - **SiteName**: Inferir del ProjectName
       - Formato sugerido: `kcs-{capacity}-{projectname}`
       - Ejemplo: `kcs-predrive-checklist`
   - **INFORMAR** que estos valores son necesarios para:
     - Configurar el pipeline de publicación
     - Generar la URL de publicación en Knowledge Center
     - Formato de URL: `https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/`

4. **Valores por defecto:**
   - Si `Storage` está vacío: usar `knowledgecentersatrack`
   - Si `AzureSubscription` está vacío: usar `knowledge-center`

---

## Reglas de Formato y Estructura

### Citar Código Existente vs. Nuevo Código

#### Código Existente (CODE REFERENCES)
Cuando muestres código que YA existe en el codebase, usa el formato:

```startLine:endLine:filepath
// ... código existente ...
```

**Ejemplo:**
```12:14:app/components/Todo.tsx
export const Todo = () => {
  return <div>Todo</div>;
};
```

**Reglas:**
- REQUERIDO: `startLine`, `endLine`, `filepath`
- NO incluir etiquetas de lenguaje
- NO indentar los triple backticks
- Incluir al menos 1 línea de código real
- Puedes truncar secciones largas con comentarios `// ... más código ...`

#### Código Nuevo o Propuesto (MARKDOWN CODE BLOCKS)
Cuando propongas código nuevo o que NO existe en el codebase:

```python
for i in range(10):
    print(i)
```

**Reglas:**
- Usar etiqueta de lenguaje (python, typescript, bash, etc.)
- NO incluir números de línea
- NO indentar los triple backticks

### Nomenclatura de Archivos
- Usar nombres descriptivos en minúsculas con guiones
- Ejemplos: `business-capability-architecture.md`, `quality.md`
- Para decisiones de arquitectura: `01-adr.md`, `02-adr.md`, etc.
- Para diagramas: `00-capability-architecture.puml`, `01-container-diagram.puml`

---

## Estructura de Documentos

### 1. Documento de Arquitectura de Capacidad de Negocio
**Archivo:** `docs/business-capability-architecture.md`

**Estructura requerida:**
1. **Descripción general** (máximo 100 palabras)
   - Funcionalidades principales
2. **Drivers de Arquitectura**
   - Atributos de calidad priorizados (basados en `docs/quality-attributes-priority.md`)
   - Para cada atributo priorizado: nombre del atributo y breve descripción
3. **Vistas de Arquitectura:**
   - **Vista de Contexto**: Descripción contextual sin tecnologías específicas (ej: "CRM" en lugar de "Salesforce", "bus de mensajería" en lugar de "Kafka")
   - **Vista de Contenedores**: Unidades independientes de despliegue con mecanismos de integración
   - **Vista de Desarrollo** (opcional): Solo si hay elementos de diseño complejos o módulos fuera de la arquitectura de referencia
   - **Vista de Despliegue**: Frameworks, versiones, pipelines de despliegue
4. **Tabla de Componentes:**
   - Componente | Tecnología | Versión | Infraestructura
5. **Otras vistas** (si es necesario): Seguridad, Escalabilidad, Observabilidad

### 2. Documento Index Principal
**Archivo:** `docs/index.md`

**Estructura requerida:**
1. **Introducción**: Propósito, contexto de uso, cómo soporta procesos organizacionales
2. **Estado de salud de los atributos de calidad**: 
   - Resumen Ejecutivo con tabla de calificaciones (1-5) por atributo
   - Enlace al análisis detallado: [Ver análisis detallado →](./quality-attributes-analysis.md)
   - Nota sobre falta de métricas si aplica
3. **Decisiones de Arquitectura**: Links a ADRs
4. **Arquitectura**: 
   - Diagrama de arquitectura

     > Aquí coloquemos un diagrama de arquitectura. Usemos el mismo diagrama de la **Vista de Contexto** que se documenta en `business-capability-architecture.md`.
   - **Capacidades referenciadas**: Relaciones con otras capacidades
   - **Capacidad propia**: Tabla con componentes
     - Componente | Interfaz Pública | Gestor de Código | Vista de Negocio | Repositorio | Integración Continua | Entrega Continua
5. **Notas importantes:**
   - El nombre del componente se usa para tracing
   - Interfaces públicas no API deben documentarse (bases de datos, archivos, eventos)
   - Usar shields.io para badges de CI/CD

---

## Análisis de Atributos de Calidad

### Objetivo
Realizar un análisis basado en los archivos de metadatos (`metadatos_repo/*.json`) y el archivo `docs/quality-attributes-priority.md`, generando una calificación general por atributo de calidad. Cada atributo debe estar calificado de **1 a 5**, siendo **5 el mayor cumplimiento**. El análisis se realiza únicamente para los atributos definidos en el archivo `docs/quality-attributes-priority.md`.

### Ubicación de los Archivos

El análisis de atributos de calidad se genera en tres archivos:

1. **`docs/index.md`**: 
   - Contiene el **Resumen Ejecutivo** con la tabla de calificaciones por atributo
   - Incluye un enlace al análisis detallado
   - Formato: Tabla con columnas: Atributo de Calidad | Calificación | Estado

2. **`docs/business-capability-architecture.md`**
   - Debe incluir una sección "Drivers de Arquitectura" que liste los atributos de calidad priorizados según el archivo `docs/quality-attributes-priority.md`
   - Para cada atributo priorizado, debe listar el atributo y una breve descripción del mismo
   - Si el archivo `docs/quality-attributes-priority.md` no existe, crearlo con la información que se describe más abajo en la sección `### Atributos de Calidad por Defecto`

3. **`docs/quality-attributes-analysis.md`**: 
   - Contiene el **Análisis Detallado por Atributo** completo
   - Incluye justificaciones, áreas de mejora y componentes evaluados para cada atributo
   - Se incluye en la navegación de Calidad en `mkdocs.yml`

### Atributos de Calidad por Defecto

Los siguientes atributos son los atributos de calidad por defecto que se utilizarán para crear el archivo `docs/quality-attributes-priority.md` cuando este no exista. Estos atributos se usarán SOLO si el archivo de priorización no existe:

1. **Experiencia de usuario** (Usability) - Solo para componentes de UI/Frontend
2. **Resiliencia** (Resilience/Fault tolerance)
3. **Desempeño** (Performance)
4. **Consistencia** (Consistency)
5. **Interoperabilidad** (Interoperability/Compatibility)
6. **Modificabilidad** (Modifiability/Maintainability) - Incluye Flexibilidad
7. **Seguridad** (Security)
8. **Disponibilidad** (Availability)
9. **Escalabilidad** (Scalability)
10. **Portabilidad** (Portability) - Opcional pero recomendado

**Nota sobre Flexibilidad y Modificabilidad:**
- **Flexibilidad**: Facilidad para cambiar comportamiento sin modificar código (configuración, plugins)
- **Modificabilidad**: Facilidad para modificar el código existente
- **Recomendación**: Combinar en "Modificabilidad" para simplificar, pero evaluar ambos aspectos

### Archivo de Priorización de Atributos

**Archivo:** `docs/quality-attributes-priority.md`

Este archivo define la priorización de los atributos de calidad para el sistema. Se usa para determinar qué atributos deben destacarse en la sección "Drivers de Arquitectura" del documento `business-capability-architecture.md`.

**Estructura esperada:**

```markdown
# Priorización de Atributos de Calidad

Este documento define la priorización de los atributos de calidad para el sistema [Nombre del Sistema].

## Atributos Priorizados

1. **Nombre del Atributo** (Prioridad: Alta/Media/Baja)
   - Descripción breve del atributo y su importancia para el sistema
   
2. **Nombre del Atributo** (Prioridad: Alta/Media/Baja)
   - Descripción breve del atributo y su importancia para el sistema
   
[... continuar con los atributos priorizados ...]
```

**Si el archivo no existe:**
- Crearlo automáticamente con todos los atributos listados en la sección `### Atributos de Calidad por Defecto`
- Asignar prioridad "Media" por defecto a todos los atributos
- Incluir una descripción breve basada en los criterios de calificación definidos en la sección `#### 2. Criterios de Calificación por Atributo`

**Importante:** El análisis de atributos de calidad se realiza ÚNICAMENTE a partir del archivo `docs/quality-attributes-priority.md`. Si el archivo no existe, se crea automáticamente usando los atributos por defecto, y luego se realiza el análisis basándose en los atributos definidos en ese archivo.

### Metodología de Análisis

#### 1. Lectura de Metadatos y Métricas

**Archivos a leer:**
- `metadatos_repo/{componente}.json`: Metadatos básicos del componente
- `metadatos_repo/{componente}-metrics.json`: Métricas de calidad del código fuente (si existe)

**Metadatos básicos (`{componente}.json`):**
- `tecnologias_clave`: Tecnologías utilizadas
- `patrones_arquitectónicos_usados`: Patrones implementados
- `integraciones_externas`: Integraciones con sistemas externos
- `endpoints_principales`: Endpoints expuestos (para APIs)
- `responsabilidad_primaria`: Responsabilidad del componente

**Métricas de código fuente (`{componente}-metrics.json`):**
- `metricas_codigo`: Cobertura, complejidad, duplicación, deuda técnica
- `metricas_seguridad`: Autenticación, autorización, validación, vulnerabilidades
- `metricas_resiliencia`: Circuit breaker, retry, health checks, error handling
- `metricas_performance`: Caching, optimización DB, paginación, async
- `metricas_observabilidad`: Logging, metrics, tracing, alerting
- `metricas_testing`: Cobertura de tests, tipos de tests, automatización
- `metricas_deployment`: Containerización, configuración, auto-scaling
- `metricas_interoperabilidad`: Estándares API, versionado, documentación
- `metricas_consistencia`: Transacciones, convenciones, patrones consistentes
- `metricas_ux`: Accesibilidad, responsive, offline support, performance UX

**Si el archivo de métricas NO existe:**
- Basarse solo en metadatos básicos
- Calificar con menor precisión (mencionar que faltan métricas)
- Sugerir al usuario generar el archivo de métricas

#### 2. Criterios de Calificación por Atributo

##### Performance/Desempeño (1-5)
- **5 (Excelente)**: 
  - Uso de caché, optimización de consultas, CDN, compresión
  - Patrones de optimización (CQRS, paginación, lazy loading)
  - Tecnologías de alto rendimiento
- **4 (Muy Bueno)**: 
  - Algunas optimizaciones implementadas
  - Buenas prácticas de performance
- **3 (Aceptable)**: 
  - Performance básica sin optimizaciones avanzadas
- **2 (Deficiente)**: 
  - Falta de optimizaciones básicas
  - Posibles cuellos de botella
- **1 (Muy Deficiente)**: 
  - Sin consideraciones de performance
  - Arquitectura no optimizada

**Indicadores en metadatos:**
- Patrones: CQRS, Caching, Connection Pooling
- Tecnologías: Redis, CDN, Load Balancers
- Endpoints: Paginación, filtros eficientes

##### Seguridad (1-5)
- **5 (Excelente)**: 
  - Autenticación OAuth2/OIDC, autorización basada en roles
  - Encriptación de datos, HTTPS, validación de entrada
  - Patrones de seguridad (Security Headers, Rate Limiting)
- **4 (Muy Bueno)**: 
  - Autenticación robusta, autorización básica
  - Algunas medidas de seguridad implementadas
- **3 (Aceptable)**: 
  - Autenticación básica implementada
  - Seguridad estándar
- **2 (Deficiente)**: 
  - Autenticación débil o incompleta
  - Falta de medidas de seguridad
- **1 (Muy Deficiente)**: 
  - Sin autenticación o autorización
  - Vulnerabilidades conocidas

**Indicadores en metadatos:**
- Integraciones: `servicios_identidad` (Keycloak, Auth0, etc.)
- Patrones: Security Headers, Rate Limiting, Input Validation
- Tecnologías: JWT, OAuth2, HTTPS, Encriptación

##### Escalabilidad (1-5)
- **5 (Excelente)**: 
  - Arquitectura horizontal, balanceadores de carga
  - Microservicios, bases de datos distribuidas
  - Auto-scaling configurado
- **4 (Muy Bueno)**: 
  - Arquitectura preparada para escalar
  - Algunos mecanismos de escalabilidad
- **3 (Aceptable)**: 
  - Escalabilidad vertical posible
  - Arquitectura básica escalable
- **2 (Deficiente)**: 
  - Limitaciones de escalabilidad
  - Arquitectura monolítica sin separación
- **1 (Muy Deficiente)**: 
  - No escalable
  - Monolito acoplado

**Indicadores en metadatos:**
- Patrones: Microservicios, Load Balancing, Auto-scaling
- Tecnologías: Kubernetes, Docker, Cloud Services
- Integraciones: Bases de datos distribuidas, Message Queues

##### Disponibilidad/Confiabilidad (1-5)
- **5 (Excelente)**: 
  - Alta disponibilidad, redundancia, failover automático
  - Circuit Breaker, Retry Patterns, Health Checks
  - Monitoreo proactivo
- **4 (Muy Bueno)**: 
  - Buenas prácticas de disponibilidad
  - Algunos mecanismos de recuperación
- **3 (Aceptable)**: 
  - Disponibilidad estándar
  - Health checks básicos
- **2 (Deficiente)**: 
  - Sin mecanismos de recuperación
  - Disponibilidad limitada
- **1 (Muy Deficiente)**: 
  - Sin consideraciones de disponibilidad
  - Punto único de falla

**Indicadores en metadatos:**
- Patrones: Circuit Breaker, Retry Pattern, Health Checks
- Tecnologías: Application Insights, Monitoring Tools
- Endpoints: Health endpoints (`/health`, `/api/health`)

##### Mantenibilidad (1-5)
- **5 (Excelente)**: 
  - Clean Architecture, SOLID principles
  - Código bien documentado, patrones consistentes
  - CI/CD automatizado, versionado
- **4 (Muy Bueno)**: 
  - Buenas prácticas de código
  - Documentación adecuada
- **3 (Aceptable)**: 
  - Estructura básica organizada
  - Documentación mínima
- **2 (Deficiente)**: 
  - Código difícil de mantener
  - Falta de documentación
- **1 (Muy Deficiente)**: 
  - Código desorganizado
  - Sin documentación

**Indicadores en metadatos:**
- Patrones: Clean Architecture, Repository Pattern, Dependency Injection
- Tecnologías: Frameworks modernos, herramientas de análisis
- Integraciones: CI/CD pipelines

##### Testabilidad (1-5)
- **5 (Excelente)**: 
  - Cobertura de pruebas alta (>80%)
  - Tests unitarios, de integración y E2E
  - Mocks y test doubles bien implementados
- **4 (Muy Bueno)**: 
  - Buena cobertura de pruebas
  - Tests automatizados
- **3 (Aceptable)**: 
  - Cobertura básica de pruebas
  - Tests manuales o parciales
- **2 (Deficiente)**: 
  - Pocas pruebas
  - Tests incompletos
- **1 (Muy Deficiente)**: 
  - Sin pruebas automatizadas
  - Difícil de testear

**Indicadores en metadatos:**
- Patrones: Dependency Injection (facilita testing), Mocking
- Tecnologías: Testing frameworks, Code Coverage tools
- Integraciones: CI/CD con tests automatizados

##### Observabilidad (1-5)
- **5 (Excelente)**: 
  - Logging estructurado, métricas, trazabilidad distribuida
  - Application Insights, distributed tracing
  - Alertas configuradas
- **4 (Muy Bueno)**: 
  - Logging y métricas implementados
  - Monitoreo básico
- **3 (Aceptable)**: 
  - Logging básico
  - Monitoreo mínimo
- **2 (Deficiente)**: 
  - Logging insuficiente
  - Sin métricas
- **1 (Muy Deficiente)**: 
  - Sin logging estructurado
  - No observable

**Indicadores en metadatos:**
- Tecnologías: Application Insights, Logging frameworks
- Patrones: Distributed Tracing, Structured Logging
- Integraciones: Monitoring tools

##### Portabilidad (1-5)
- **5 (Excelente)**: 
  - Contenedores Docker, cloud-agnostic
  - Configuración externalizada
  - Multi-cloud ready
- **4 (Muy Bueno)**: 
  - Buenas prácticas de portabilidad
  - Configuración flexible
- **3 (Aceptable)**: 
  - Portabilidad básica
  - Algunas dependencias de infraestructura
- **2 (Deficiente)**: 
  - Dependencias fuertes de infraestructura
  - Dificultad para migrar
- **1 (Muy Deficiente)**: 
  - Altamente acoplado a infraestructura específica
  - No portable

**Indicadores en metadatos:**
- Tecnologías: Docker, Kubernetes, Cloud Services
- Patrones: Configuration Externalization
- Integraciones: Cloud-agnostic services

##### Usabilidad (1-5) - Solo para componentes de UI
- **5 (Excelente)**: 
  - Interfaz intuitiva, accesible (WCAG)
  - Responsive design, offline support
  - Feedback claro al usuario
- **4 (Muy Bueno)**: 
  - Buena experiencia de usuario
  - Algunas mejoras de accesibilidad
- **3 (Aceptable)**: 
  - Interfaz funcional
  - UX básica
- **2 (Deficiente)**: 
  - Interfaz difícil de usar
  - Falta de accesibilidad
- **1 (Muy Deficiente)**: 
  - Interfaz confusa
  - No accesible

**Indicadores en metadatos:**
- Tecnologías: PWA, Responsive frameworks
- Patrones: Offline-first, Accessibility
- Responsabilidad: Componentes de UI/Frontend

#### 3. Cálculo de Calificación General

Para cada atributo de calidad:
1. **Analizar cada componente** individualmente y calificarlo
2. **Calcular promedio ponderado** o **calificación general** considerando:
   - Número de componentes que cumplen el atributo
   - Nivel de cumplimiento en cada componente
   - Importancia relativa de cada componente

**Fórmula sugerida:**
- Calificación General = (Σ Calificación_componente × Peso_componente) / Σ Peso_componente
- Peso por defecto: 1 (todos los componentes igual importancia)
- Si hay componentes críticos, aumentar su peso

#### 4. Formato de Presentación

##### 4.1. Formato en `docs/index.md`

La sección "Estado de salud de los atributos de calidad" debe incluir SOLO el Resumen Ejecutivo:

```markdown
## Estado de salud de los atributos de calidad

Este análisis se basa en los metadatos de los componentes del sistema y evalúa el cumplimiento de cada atributo de calidad en una escala de 1 a 5 (siendo 5 el mayor cumplimiento).

**Nota importante**: No se encontraron archivos de métricas detalladas (`*-metrics.json`) para los componentes, por lo que el análisis se basa únicamente en los metadatos disponibles. Se recomienda generar estos archivos para obtener una evaluación más precisa.

### Resumen Ejecutivo

| Atributo de Calidad | Calificación | Estado |
|---------------------|--------------|--------|
| Experiencia de Usuario | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Resiliencia | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Desempeño | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Consistencia | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Interoperabilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Modificabilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Seguridad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Disponibilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Escalabilidad | ⭐⭐⭐ (3/5) | Aceptable |
| Portabilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |

Para ver el análisis detallado de cada atributo, consulta el [Análisis de Atributos de Calidad](./quality-attributes-analysis.md).
```

##### 4.2. Formato en `docs/quality-attributes-analysis.md`

Este archivo debe contener el análisis detallado completo:

```markdown
# Análisis de Atributos de Calidad

Este documento contiene el análisis detallado de los atributos de calidad del sistema PreDrive Checklist. Para ver el resumen ejecutivo, consulta el [Resumen Ejecutivo](../index.md#estado-de-salud-de-los-atributos-de-calidad).

## Introducción

Este análisis se basa en los metadatos de los componentes del sistema y evalúa el cumplimiento de cada atributo de calidad en una escala de 1 a 5 (siendo 5 el mayor cumplimiento).

**Nota importante**: No se encontraron archivos de métricas detalladas (`*-metrics.json`) para los componentes, por lo que el análisis se basa únicamente en los metadatos disponibles. Se recomienda generar estos archivos para obtener una evaluación más precisa.

## Análisis Detallado por Atributo

### Experiencia de Usuario (4/5) ⭐⭐⭐⭐

**Justificación:**
- **PWA**: Interfaz intuitiva con Angular Material, soporte offline completo...
- **Admin-UI**: Interfaz con Angular Material, internacionalización...
- **Report-UI**: Interfaz con Angular Material, funcionalidades...

**Áreas de mejora:**
- Falta información sobre accesibilidad (WCAG) en todos los componentes
- No se menciona testing de usabilidad
- Falta información sobre feedback de usuarios y mejoras basadas en UX

**Componentes evaluados:**
- PWA: 5/5 (Offline, i18n, responsive, instalable, feedback claro)
- Admin-UI: 4/5 (Material, i18n, reactive forms, feedback visual)
- Report-UI: 4/5 (Material, funcionalidades completas, visualización clara)

### Resiliencia (4/5) ⭐⭐⭐⭐

**Justificación:**
- **API**: Implementación de Circuit Breaker Pattern y Retry Pattern...
- **PWA**: Funcionalidad offline completa con PouchDB...
- **Admin-UI**: Integración con Single-SPA permite fallos aislados...
- **Report-UI**: Manejo de errores en consultas de reportes...

**Áreas de mejora:**
- Falta implementación explícita de failover automático en algunos componentes
- No se menciona estrategia global de recuperación ante fallos
- Falta información sobre circuit breakers en frontends

**Componentes evaluados:**
- API: 5/5 (Circuit Breaker, Retry, Health Checks, error handling robusto)
- PWA: 5/5 (Offline completo, sincronización con reintentos, manejo de errores)
- Admin-UI: 3/5 (Fallos aislados, manejo básico de errores)
- Report-UI: 3/5 (Manejo básico de errores, reintentos)

[... continuar con cada atributo siguiendo el mismo formato ...]
```

#### 5. Indicadores Visuales

Usar emojis de estrellas para representar la calificación:
- ⭐⭐⭐⭐⭐ (5/5) - Excelente
- ⭐⭐⭐⭐ (4/5) - Muy Bueno
- ⭐⭐⭐ (3/5) - Aceptable
- ⭐⭐ (2/5) - Deficiente
- ⭐ (1/5) - Muy Deficiente

O usar barras de progreso en Markdown:
- `[████████████████████] 100%` (5/5)
- `[████████████████░░░░] 80%` (4/5)
- `[████████████░░░░░░░░] 60%` (3/5)
- `[████████░░░░░░░░░░░░] 40%` (2/5)
- `[████░░░░░░░░░░░░░░░░] 20%` (1/5)

### Proceso de Análisis

1. **Verificar o crear archivo de priorización:**
   - Verificar si existe `docs/quality-attributes-priority.md`
   - Si NO existe, crearlo con todos los atributos de la sección `### Atributos de Calidad por Defecto`
   - Asignar prioridad "Media" por defecto a todos los atributos
   - Incluir descripción breve basada en los criterios de calificación
   - Leer el archivo para obtener los atributos priorizados
   
2. **Leer el archivo `docs/quality-attributes-priority.md`:**
   - Extraer todos los atributos de calidad definidos en el archivo
   - Estos son los ÚNICOS atributos que se analizarán
   - Si el archivo no existe, usar los atributos por defecto (paso 1)
   
3. **Leer todos los metadatos** en `metadatos_repo/*.json`
4. **Para cada componente**, analizar:
   - Tecnologías utilizadas
   - Patrones arquitectónicos
   - Integraciones externas
   - Responsabilidades
5. **Calificar cada atributo** definido en `docs/quality-attributes-priority.md` según criterios definidos
6. **Calcular calificación general** por atributo
7. **Generar Resumen Ejecutivo** en `docs/index.md` con tabla de calificaciones (solo para los atributos del archivo de priorización)
8. **Generar sección "Drivers de Arquitectura"** en `docs/business-capability-architecture.md` con atributos priorizados del archivo
9. **Generar Análisis Detallado** en `docs/quality-attributes-analysis.md` con justificaciones completas (solo para los atributos del archivo de priorización)
10. **Incluir enlace** desde `docs/index.md` al análisis detallado: `[Ver análisis detallado →](./quality-attributes-analysis.md)`
11. **Actualizar `mkdocs.yml`** para incluir `quality-attributes-analysis.md` en la sección Calidad
12. **Incluir justificación** basada en evidencia de metadatos

### Configuración de Navegación

El archivo `docs/quality-attributes-analysis.md` debe incluirse en la navegación de MkDocs dentro de la sección Calidad:

**Actualizar `mkdocs.yml`:**

```yaml
nav:
  - Calidad:
      - Escenarios de Calidad: quality.md
      - Análisis de Atributos de Calidad: quality-attributes-analysis.md
```

Esto permite que el análisis detallado sea accesible desde el menú de navegación en la sección Calidad.

### Notas Importantes

- **Basarse en evidencia**: Todas las calificaciones deben estar respaldadas por información encontrada en los metadatos
- **Ser objetivo**: No inventar calificaciones sin evidencia
- **Justificar**: Incluir justificación clara para cada calificación
- **Actualizar**: Recalcular cuando cambien los metadatos
- **Si falta información**: Si no hay suficiente información en metadatos para calificar un atributo, calificar como 2/5 (Deficiente) y mencionar que falta información

---

### 3. Decisiones de Arquitectura (ADR)
**Archivo:** `docs/adr/01-adr.md`, `02-adr.md`, etc.

**Formato:** Seguir formato estándar de ADR (Architecture Decision Records)

### 4. Reglas de Negocio
**Archivo:** `docs/business_rules.md`

**Importante**: Este archivo NO debe generarse automáticamente. Las reglas de negocio deben documentarse manualmente por el equipo de negocio o arquitectos, basándose en los requisitos reales del sistema. Si el archivo ya existe con contenido, NO debe sobrescribirse.

### 5. Escenarios de Calidad
**Archivo:** `docs/quality.md`

Documentar los atributos de calidad y escenarios que soporta el sistema.

---

## Reglas para Diagramas

### Diagramas de Arquitectura con Mermaid

#### Formato del Diagrama
- Usar **`graph TB`** (top-bottom) en lugar de C4Context para mejor resolución
- Configuración de tema requerida:

```mermaid
%%{init: {'theme':'base', 'themeVariables': { 'primaryColor':'#7b4af1', 'primaryTextColor':'#fff', 'lineColor':'#F8B229', 'secondaryColor':'#006100', 'tertiaryColor':'#fff', 'primaryBorderColor':'#5d2fd8', 'fontSize': '16px'}}}%%
```

#### Estructura del Diagrama
Crear 3 subgraphs principales:
1. **Users**: Para actores/usuarios
2. **System**: Para componentes internos de la solución
3. **External**: Para sistemas externos

#### Elementos a Incluir

**Persona/Usuario (subgraph Users):**
- Nodo con icono 👤 y descripción breve
- Ejemplo: `U[👤 Usuario<br/>[Tipo de usuarios]<br/>[Descripción breve]]`
- Basado en: "responsabilidad_primaria" o "usuarios" de los JSONs

**Componentes del Sistema (subgraph System):**
- Analizar archivos JSON en `metadatos_repo/`
- Para cada componente extraer:
  - Nombre: "nombre_componente"
  - Tipo: "tipo_componente" (api, frontend, worker, etc.)
  - Tecnología: "tecnologias_clave"
  - Responsabilidad: "responsabilidad_primaria"
- Iconos según tipo:
  - 📱 PWAs/aplicaciones móviles
  - ⚙️ APIs/servicios backend
  - 🛠️ Interfaces de administración
  - 📊 Interfaces de reportes
  - 🌐 Frontends web
  - 🔄 Workers/servicios de proceso

**Sistemas Externos (subgraph External):**
- Basado en "integraciones_externas" de los JSONs:
  - 💾 Bases de datos
  - ☁️ Almacenamiento (Azure Blob Storage, etc.)
  - 🔗 APIs externas
  - 🔐 Servicios de autenticación (Keycloak, etc.)

#### Estilos de Colores
```mermaid
- Usuario: fill:#9999ff,stroke:#000,stroke-width:2px,color:#000
- Componentes internos: fill:#7b4af1,stroke:#000,stroke-width:2px,color:#fff
- Sistemas externos: fill:#99ff99,stroke:#000,stroke-width:2px,color:#000
- Keycloak/Autenticación: fill:#ff9999,stroke:#000,stroke-width:2px,color:#000
```

#### Relaciones
- Usuario → Componentes de Frontend/UI
- Componentes de Frontend → API/Backend
- API/Backend → Sistemas Externos
- Labels cortas y descriptivas: "Usa", "Consume", "Lee/Escribe", "Valida", etc.

### Diagramas con PlantUML
**Archivos:** `docs/diagrams/*.puml`

- Usar para diagramas de arquitectura más complejos
- Convertir a PNG para visualización: `docs/images/*.png`

---

## Trabajo con Metadatos JSON

### Ubicación
**Directorio:** `metadatos_repo/`

### Estructura Esperada
Los archivos JSON deben contener:
- `nombre_componente`: Nombre del componente
- `tipo_componente`: Tipo (api, frontend, worker, etc.)
- `tecnologias_clave`: Array de tecnologías principales
- `responsabilidad_primaria`: Descripción de la responsabilidad
- `usuarios`: Tipos de usuarios que interactúan
- `integraciones_externas`: Objeto con:
  - `bases_de_datos`: Array de bases de datos
  - `almacenamiento_azure`: Almacenamiento en Azure
  - `apis_externas`: Array de APIs externas
  - `servicios_identidad`: Servicios de autenticación
- `endpoints_principales`: Endpoints principales (para APIs)
- `patrones_arquitectónicos_usados`: Array de patrones utilizados

### Uso en Documentación
- Leer todos los JSONs en `metadatos_repo/` para entender el sistema completo
- Extraer información para tablas de componentes
- Generar diagramas automáticamente basados en los metadatos
- Mantener sincronizados con el código real

### Validación de Metadatos
Antes de usar los metadatos:
1. Verificar que cada archivo JSON sea válido
2. Verificar que contenga los campos mínimos requeridos
3. Si falta información crítica, solicitar al usuario que complete los metadatos

---

## Reglas de Configuración

### MkDocs (`mkdocs.yml`)
- Actualizar el menú conforme se avanza en la documentación
- Mantener estructura lógica de navegación
- Incluir todas las secciones principales

#### Configuración requerida para diagramas Mermaid

Para que los bloques ` ```mermaid ``` ` se rendericen correctamente en MkDocs Material, el `mkdocs.yml` **debe** incluir:

1. **`extra_javascript`** con la CDN de Mermaid:
```yaml
extra_javascript:
  - https://unpkg.com/mermaid@10/dist/mermaid.min.js
```

2. **`pymdownx.superfences`** con `custom_fences` para la clase `mermaid`:
```yaml
markdown_extensions:
  - pymdownx.superfences:
      custom_fences:
        - name: mermaid
          class: mermaid
          format: !!python/name:pymdownx.superfences.fence_code_format
```

> ⚠️ **Error común:** Configurar `pymdownx.superfences` sin `custom_fences` hace que los diagramas se muestren como bloques de código plano en lugar de renderizarse visualmente. Siempre incluir ambas configuraciones juntas.

### Azure Pipelines

#### `pipeline/vars-azure-pipeline.yml`

**Estructura requerida:**
```yaml
variables:
  ProjectName: 'knowledge-{capacity}-{projectname}'
  SiteName: 'kcs-{capacity}-{projectname}'
  Storage: 'knowledgecentersatrack'
  AzureSubscription: 'knowledge-center'
```

**Configuración requerida:**
- `ProjectName`: Nombre del proyecto (formato: `knowledge-{capacity}-{projectname}`)
- `SiteName`: Nombre en Knowledge Center (usado para Storage Account y URL)
- `Storage`: Siempre `knowledgecentersatrack`
- `AzureSubscription`: Nombre de conexión (generalmente `knowledge-center`)

**URL de publicación:**
- Formato: `https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/`
- Ejemplo: Si `SiteName` es `kcs-predrive-checklist`, la URL será: `https://knowledgecentersatrack.z20.web.core.windows.net/kcs-predrive-checklist/`

**Inferencia de nombres:**
- Si el repositorio es `predrive-checklist-docs-autogenerate`:
  - `ProjectName` sugerido: `knowledge-predrive-checklist`
  - `SiteName` sugerido: `kcs-predrive-checklist`
- Extraer del nombre del repositorio o proyecto base
- Si no se puede inferir, solicitar al usuario explícitamente

#### `pipeline/deployment.yml`

Este archivo define el pipeline completo de CI/CD con dos stages:

**Stage Build:**
```yaml
jobs:
  - job: BuildJob
    pool:
      name: Azure Pipelines
      vmImage: 'ubuntu-latest'
    steps:
      - script: |
          sudo apt-get update -qq
          sudo apt-get install -y python3-pip
          python3 -m pip install mkdocs mkdocs-material
        displayName: 'Install MkDocs'
      - script: mkdocs build -f {subdir}/mkdocs.yml
        displayName: 'Build site'
      - task: PublishPipelineArtifact@1
        inputs:
          targetPath: '$(System.DefaultWorkingDirectory)/{subdir}/site'
          artifact: 'documentation'
```

> ⚠️ **Importante:** Cuando el `mkdocs.yml` está en un subdirectorio (no en la raíz del repositorio), usar el flag `-f {subdir}/mkdocs.yml` en el comando `mkdocs build` y ajustar `targetPath` a `$(System.DefaultWorkingDirectory)/{subdir}/site`.

> ⚠️ **Agente:** Usar `pool: { name: Azure Pipelines, vmImage: 'ubuntu-latest' }` (agente hosted de Microsoft). No usar `pool: vmss-agents-ubuntu` ni `pool: { vmImage: 'ubuntu-latest' }` sin el `name`.

> ⚠️ **pip:** El agente hosted ubuntu-latest puede no tener pip disponible como módulo ni como comando. Instalar siempre con `sudo apt-get install -y python3-pip` antes de usar `python3 -m pip`.

**Stage Deploy:**
```yaml
jobs:
  - job: DeployJob
    steps:
      - task: DownloadPipelineArtifact@2
        inputs:
          artifactName: 'documentation'
          path: '$(Pipeline.Workspace)/site'
      - task: AzureCLI@2
        inputs:
          azureSubscription: '$(AzureSubscription)'
          scriptType: 'bash'
          scriptLocation: 'inlineScript'
          inlineScript: |
            az storage blob upload-batch \
              --account-name $(Storage) \
              --destination '$web/$(SiteName)' \
              --source '$(Pipeline.Workspace)/site' \
              --overwrite true
```

---

## Checklist de Creación de Documentación

### Antes de Empezar
- [ ] Verificar existencia de carpeta `metadatos_repo/` (crear si no existe)
- [ ] Verificar archivos JSON en `metadatos_repo/` (solicitar si faltan)
- [ ] Verificar `pipeline/vars-azure-pipeline.yml` existe
- [ ] Verificar `ProjectName` y `SiteName` en `vars-azure-pipeline.yml` (solicitar si faltan)
- [ ] Pipeline configurado en `vars-azure-pipeline.yml`

### Documentación Básica
- [ ] `docs/index.md` completado con introducción y estructura
- [ ] `docs/business-capability-architecture.md` con todas las vistas
- [ ] `docs/business_rules.md` (documentar manualmente, NO generar automáticamente)
- [ ] `docs/quality.md` con escenarios de calidad
- [ ] `docs/quality-attributes-analysis.md` con análisis detallado de atributos de calidad
- [ ] Al menos un ADR en `docs/adr/01-adr.md`

### Diagramas
- [ ] Diagrama de contexto (PlantUML o Mermaid)
- [ ] Diagrama de contenedores
- [ ] Diagrama de despliegue (si aplica)
- [ ] Imágenes generadas y guardadas en `docs/images/`

### Finalización
- [ ] `mkdocs.yml` actualizado con menú completo
- [ ] Todos los links funcionando
- [ ] Pipeline ejecutado exitosamente
- [ ] Documentación publicada y accesible

---

## Buenas Prácticas

### Escritura
1. **Claridad**: Escribir para audiencias mixtas (técnica y de negocio)
2. **Ejemplos**: Incluir ejemplos prácticos cuando sea posible
3. **Links**: Mantener links actualizados y funcionando
4. **Imágenes**: Usar imágenes descriptivas con nombres claros
5. **Revisión**: Revisar ortografía y gramática antes de publicar

### Mantenimiento
1. **Sincronización**: Actualizar documentación cuando cambie el código
2. **Versionado**: Seguir versionado de ADRs
3. **Feedback**: Incorporar feedback de usuarios de la documentación
4. **Actualización regular**: Revisar documentación periódicamente

### Diagramas
1. **Consistencia**: Usar misma paleta de colores y estilos
2. **Legibilidad**: Asegurar que diagramas sean legibles en diferentes tamaños
3. **Comentarios**: Incluir descripciones de diagramas complejos
4. **Actualización**: Mantener diagramas sincronizados con arquitectura real

### Metadatos
1. **Completitud**: Mantener metadatos JSON actualizados
2. **Validación**: Validar estructura JSON antes de usar
3. **Sincronización**: Mantener metadatos alineados con código real
4. **Documentación**: Documentar cambios en metadatos

---

## Referencias

### Archivos de Plantilla
- `docs/index.md`: Plantilla de índice principal
- `docs/business-capability-architecture.md`: Plantilla de arquitectura
- `prompts/prompt_diagrama_general.md`: Instrucciones detalladas para diagramas Mermaid
- `prompts/prompt_generar_documentacion.md`: Prompt para generar documentación desde cero
- `prompts/prompt_actualizar_documentacion.md`: Prompt para actualizar documentación existente
- `prompts/prompt_analisis_atributos_calidad.md`: Prompt para análisis de atributos de calidad
- `prompts/analisis_atributos_calidad_recomendacion.md`: Análisis y recomendaciones sobre atributos de calidad

### Archivos para Componentes (copiar a cada componente)
- `prompts/components/prompt_evaluacion_codigo_fuente.md`: Prompt para evaluación de código fuente y generación de métricas (copiar a cada componente)
- `prompts/components/component-agents.md`: Template para crear `AGENTS.md` en cada componente (copiar y renombrar a `AGENTS.md`)

### Recursos Externos
- [MkDocs Documentation](https://www.mkdocs.org/)
- [Mermaid Documentation](https://mermaid.js.org/)
- [PlantUML Documentation](https://plantuml.com/)
- [ADR Template](https://adr.github.io/)

---

## Notas Importantes

1. **Trazabilidad**: El nombre del componente se usa como parte del sistema de tracing para facilitar búsquedas y correlacionar información
2. **Interfaces no API**: Documentar mecanismos de integración como bases de datos, archivos y eventos
3. **Badges CI/CD**: Usar shields.io para mostrar badges de Build Status y Release
4. **Vista de Contexto**: NO usar tecnologías específicas, usar términos de negocio (ej: "CRM" no "Salesforce")
5. **Vista de Contenedores**: Mostrar claramente el boundary de la aplicación
6. **Vista de Desarrollo**: Solo incluir si hay elementos fuera de la arquitectura de referencia
7. **Verificaciones iniciales**: SIEMPRE verificar `metadatos_repo/` y `vars-azure-pipeline.yml` antes de proceder
8. **Solicitar información**: Si falta información crítica, detener el proceso y solicitar al usuario

---

## Flujo de Trabajo Recomendado

1. **Inicio**: Verificar carpetas y archivos requeridos
2. **Validación**: Validar metadatos JSON y configuración
3. **Análisis**: Analizar metadatos para entender el sistema
4. **Generación**: Generar documentación y diagramas
5. **Revisión**: Revisar y validar documentación generada
6. **Confirmación de Publicación**: Preguntar al usuario si desea publicar
7. **Publicación**: Publicar directamente o configurar pipeline

---

## Publicación Directa al Knowledge Center

**IMPORTANTE**: Una vez que toda la documentación haya sido generada y revisada, **DEBES preguntar al usuario si desea publicar** la documentación al Knowledge Center.

### Cuándo preguntar

Preguntar INMEDIATAMENTE después de:
- ✅ Documentación completa generada (`docs/`)
- ✅ Diagramas creados sin errores
- ✅ Análisis de calidad completado (si se solicitó)
- ✅ Configuración MkDocs actualizada
- ✅ Reporte persistido en base de datos (si aplica)

### Mensaje de confirmación

**Texto exacto a mostrar:**

```
✅ Documentación generada exitosamente.

¿Deseas publicar la documentación al Knowledge Center ahora?

Opciones:
1. SÍ - Publicar directamente a Azure Storage
   - Método 1 (Preferido): Azure CLI autenticado (az login)
   - Método 2 (Alternativo): AZURE_STORAGE_CONNECTION_STRING configurado
   - URL final: https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/
   
2. NO - Solo generar archivos localmente
   - Podrás publicar más tarde usando el pipeline de Azure DevOps
   - O ejecutando manualmente: publish_documentation

¿Publicar ahora? (sí/no)
```

### Verificaciones previas a la publicación

**SI el usuario responde "SÍ":**

1. **Verificar autenticación de Azure Storage:**
   - El servicio intenta usar Azure CLI primero (preferido)
   - Si Azure CLI no está disponible, usa Connection String
   - Si NINGUNO está disponible:
     ```
     ⚠️ No se puede publicar: Azure Storage no está configurado.
     
     Opciones:
     1. Azure CLI (Preferido para Azure DevOps):
        - Ejecutar: az login
        - Autenticación más segura (usa Azure AD)
     
     2. Connection String (Para Kubernetes/local):
        - Configurar: AZURE_STORAGE_CONNECTION_STRING
        - Formato: DefaultEndpointsProtocol=https;AccountName=knowledgecentersatrack;AccountKey=YOUR_KEY_HERE;EndpointSuffix=core.windows.net
     ```

2. **Verificar configuración de publicación:**
   - `SiteName` debe estar definido en `pipeline/vars-azure-pipeline.yml`
   - Si NO está definido, solicitar al usuario:
     ```
     ⚠️ Se requiere SiteName para publicar.
     
     Por favor, proporciona el SiteName (ej: kcs-predrive-checklist):
     ```

3. **Compilar el sitio con MkDocs:**
   - Ejecutar: `mkdocs build`
   - Genera la carpeta `site/` con el sitio estático
   - Si falla, mostrar el error y NO continuar

4. **Subir a Azure Storage:**
   - Contenedor: `$web`
   - Path: `{SiteName}/`
   - Sobrescribir archivos existentes
   - Configurar Content-Type correcto para cada archivo

5. **Confirmar publicación exitosa:**
   ```
   ✅ Documentación publicada exitosamente!
   
   📍 URL: https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/
   
   Nota: Puede tomar unos minutos para que los cambios se reflejen.
   ```

**SI el usuario responde "NO":**

```
ℹ️ Documentación generada localmente en: docs/

Para publicar más tarde:
1. Opción A: Usa el tool "publish_documentation"
2. Opción B: Haz push al repositorio y el pipeline de Azure DevOps publicará automáticamente

Sitio local disponible: mkdocs serve
```

### Casos especiales

1. **Usuario no responde o respuesta ambigua:**
   - Por defecto: NO publicar
   - Mostrar mensaje de que se guardó localmente

2. **Error durante la publicación:**
   - Mostrar error detallado
   - Los archivos locales permanecen intactos
   - Sugerir usar el pipeline como alternativa

3. **Publicación parcial:**
   - Si algunos archivos fallan, continuar con el resto
   - Listar archivos que fallaron al final
   - Marcar como publicación parcialmente exitosa

### Seguridad

- **NUNCA** mostrar el `AZURE_STORAGE_CONNECTION_STRING` completo en logs
- Solo mostrar si está configurado: "✓ Configurado" o "✗ No configurado"
- Los errores de Azure deben sanitizarse para no exponer credenciales
