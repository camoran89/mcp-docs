# Prompt para Análisis de Atributos de Calidad

Este prompt se usa para generar el análisis y calificación de atributos de calidad basado en los metadatos de los componentes del sistema.

---

Eres un arquitecto de software experto en calidad. Analiza los archivos JSON de metadatos de los componentes del sistema y genera un análisis completo del estado de salud de los atributos de calidad.

## INSTRUCCIONES ESPECÍFICAS:

### 1. Verificaciones Previas
1. Verificar que `metadatos_repo/` existe y contiene archivos JSON
2. Leer TODOS los archivos `*.json` en `metadatos_repo/`
3. Validar estructura JSON de cada archivo

### 2. Atributos de Calidad a Evaluar

Evaluar los siguientes atributos para cada componente basándose en metadatos y métricas de código fuente:

1. **Experiencia de usuario** (Usability) - Solo para componentes de UI/Frontend
2. **Resiliencia** (Resilience/Fault tolerance)
3. **Desempeño** (Performance)
4. **Consistencia** (Consistency)
5. **Interoperabilidad** (Interoperability/Compatibility)
6. **Modificabilidad** (Modifiability/Maintainability) - Incluye Flexibilidad
7. **Seguridad** (Security)
8. **Disponibilidad** (Availability)
9. **Escalabilidad** (Scalability)
10. **Portabilidad** (Portability)

**Nota sobre Flexibilidad y Modificabilidad:**
- **Flexibilidad**: Facilidad para cambiar comportamiento sin modificar código (configuración, plugins)
- **Modificabilidad**: Facilidad para modificar el código existente
- **Recomendación**: Combinar en "Modificabilidad" para simplificar, pero evaluar ambos aspectos

### 3. Análisis de Metadatos y Métricas

**Archivos a leer:**
- `metadatos_repo/{componente}.json`: Metadatos básicos del componente
- `metadatos_repo/{componente}-metrics.json`: Métricas de calidad del código fuente (si existe)

**Metadatos básicos (`{componente}.json`):**
- `tecnologias_clave`: Buscar tecnologías relacionadas con cada atributo
- `patrones_arquitectónicos_usados`: Identificar patrones que soportan cada atributo
- `integraciones_externas`: Analizar integraciones que afectan calidad
- `endpoints_principales`: Para APIs, evaluar diseño de endpoints
- `responsabilidad_primaria`: Entender el contexto del componente
- `tipo_componente`: Determinar si es API, frontend, worker, etc.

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
- `metricas_portabilidad`: Containerización, cloud-agnostic, configuración externalizada

**Si el archivo de métricas NO existe:**
- Basarse solo en metadatos básicos
- Calificar con menor precisión (mencionar que faltan métricas)
- Sugerir al usuario generar el archivo de métricas

### 4. Criterios de Calificación

#### Desempeño (Performance) (1-5)
**Indicadores a buscar:**
- Patrones: CQRS, Caching, Connection Pooling, Lazy Loading
- Tecnologías: Redis, CDN, Load Balancers, Database Indexing
- Endpoints: Paginación, filtros eficientes, compresión

**Calificación:**
- 5: CQRS, caching avanzado, CDN, optimizaciones múltiples
- 4: Algunas optimizaciones (caching básico, buenas prácticas)
- 3: Performance estándar sin optimizaciones especiales
- 2: Posibles cuellos de botella, falta de optimizaciones básicas
- 1: Sin consideraciones de performance

#### Seguridad (1-5)
**Indicadores a buscar:**
- Integraciones: `servicios_identidad` (Keycloak, Auth0, OAuth2)
- Patrones: Security Headers, Rate Limiting, Input Validation
- Tecnologías: JWT, OAuth2, HTTPS, Encriptación

**Calificación:**
- 5: OAuth2/OIDC completo, autorización granular, rate limiting, validación robusta
- 4: Autenticación robusta (OAuth2), validación básica, HTTPS
- 3: Autenticación básica implementada, seguridad estándar
- 2: Autenticación débil o incompleta, falta de validación
- 1: Sin autenticación o autorización

#### Escalabilidad (1-5)
**Indicadores a buscar:**
- Patrones: Microservicios, Load Balancing, Auto-scaling, Message Queues
- Tecnologías: Kubernetes, Docker, Cloud Services, Distributed Systems
- Integraciones: Bases de datos distribuidas, Message Queues

**Calificación:**
- 5: Arquitectura horizontal, auto-scaling, microservicios bien definidos
- 4: Arquitectura preparada para escalar, algunos mecanismos implementados
- 3: Escalabilidad vertical posible, arquitectura básica escalable
- 2: Limitaciones de escalabilidad, arquitectura monolítica
- 1: No escalable, monolito acoplado

#### Resiliencia (Resilience/Fault tolerance) (1-5)
**Indicadores a buscar:**
- Patrones: Circuit Breaker, Retry Pattern, Bulkhead, Timeout Configuration
- Tecnologías: Polly, Resilience Patterns, Health Checks
- Integraciones: Circuit breakers, retry policies, fallback mechanisms

**Calificación:**
- 5: Circuit breaker, retry patterns, fallback mechanisms, health checks, timeout configurado
- 4: Algunos patrones de resiliencia implementados (retry básico, health checks)
- 3: Health checks básicos, manejo de errores básico
- 2: Manejo de errores limitado, sin patrones de resiliencia
- 1: Sin consideraciones de resiliencia, manejo de errores pobre

#### Disponibilidad (Availability) (1-5)
**Indicadores a buscar:**
- Patrones: High Availability, Redundancy, Failover, Load Balancing
- Tecnologías: Application Insights, Monitoring Tools, Alerting
- Integraciones: HA setups, failover mechanisms, monitoring

**Calificación:**
- 5: Alta disponibilidad, redundancia, failover automático, monitoreo proactivo
- 4: Buenas prácticas de disponibilidad, algunos mecanismos de recuperación
- 3: Disponibilidad estándar, health checks básicos
- 2: Sin mecanismos de recuperación, disponibilidad limitada
- 1: Sin consideraciones de disponibilidad, punto único de falla

#### Modificabilidad (Modifiability/Maintainability) (1-5) - Incluye Flexibilidad
**Indicadores a buscar:**
- Patrones: Clean Architecture, Repository Pattern, Dependency Injection, SOLID, Configuration Externalization
- Tecnologías: Frameworks modernos, herramientas de análisis estático, configuración externalizada
- Integraciones: CI/CD pipelines, versionado
- Métricas: Cobertura de pruebas, complejidad ciclomática, deuda técnica, duplicación de código

**Calificación (evaluar tanto flexibilidad como modificabilidad del código):**
- 5: Clean Architecture, SOLID, código bien documentado, CI/CD automatizado, configuración externalizada, alta cobertura de pruebas (>80%), bajo acoplamiento
- 4: Buenas prácticas, documentación adecuada, algunos patrones, buena cobertura de pruebas, configuración flexible
- 3: Estructura básica organizada, documentación mínima, cobertura básica de pruebas, configuración básica
- 2: Código difícil de mantener, falta de documentación, baja cobertura de pruebas, configuración acoplada
- 1: Código desorganizado, sin documentación, sin pruebas automatizadas, configuración hardcodeada

#### Observabilidad (1-5)
**Indicadores a buscar:**
- Tecnologías: Application Insights, Logging frameworks, Distributed Tracing
- Patrones: Distributed Tracing, Structured Logging, Metrics Collection
- Integraciones: Monitoring tools, Alerting systems

**Calificación:**
- 5: Logging estructurado, métricas, distributed tracing, alertas configuradas
- 4: Logging y métricas implementados, monitoreo básico
- 3: Logging básico, monitoreo mínimo
- 2: Logging insuficiente, sin métricas
- 1: Sin logging estructurado, no observable

#### Portabilidad (1-5)
**Indicadores a buscar:**
- Tecnologías: Docker, Kubernetes, Cloud Services, Cloud-agnostic
- Patrones: Configuration Externalization, Environment-based Config
- Integraciones: Cloud-agnostic services

**Calificación:**
- 5: Contenedores Docker, cloud-agnostic, configuración externalizada, multi-cloud
- 4: Buenas prácticas de portabilidad, configuración flexible
- 3: Portabilidad básica, algunas dependencias de infraestructura
- 2: Dependencias fuertes de infraestructura, difícil migrar
- 1: Altamente acoplado a infraestructura específica

#### Consistencia (Consistency) (1-5)
**Indicadores a buscar:**
- Patrones: Transacciones, Eventual Consistency, ACID, Naming Conventions
- Tecnologías: Transaction managers, consistent data patterns
- Integraciones: Transacciones, convenciones de código, patrones consistentes

**Calificación:**
- 5: Transacciones ACID, convenciones consistentes, patrones arquitectónicos consistentes, manejo de errores consistente
- 4: Buenas prácticas de consistencia, algunas transacciones, convenciones básicas
- 3: Consistencia básica, algunas convenciones
- 2: Inconsistencias en patrones, falta de convenciones
- 1: Patrones inconsistentes, sin convenciones, manejo de errores inconsistente

#### Interoperabilidad (Interoperability/Compatibility) (1-5)
**Indicadores a buscar:**
- Patrones: API Standards, Versioning, Integration Patterns
- Tecnologías: REST, GraphQL, gRPC, OpenAPI/Swagger
- Integraciones: APIs estándar, versionado, documentación

**Calificación:**
- 5: API estándar (REST/GraphQL), versionado completo, documentación OpenAPI/Swagger, integraciones bien definidas
- 4: API estándar implementada, versionado básico, documentación adecuada
- 3: API básica, algunos estándares, documentación mínima
- 2: API no estándar, falta de versionado, documentación incompleta
- 1: API no documentada, sin versionado, sin estándares

#### Experiencia de usuario (Usability) (1-5) - Solo para componentes de UI/Frontend
**Indicadores a buscar:**
- Tecnologías: PWA, Responsive frameworks, Accessibility frameworks
- Patrones: Offline-first, Accessibility (WCAG), Progressive Enhancement
- Responsabilidad: Componentes de UI/Frontend

**Calificación:**
- 5: Interfaz intuitiva, accesible (WCAG), responsive, offline support
- 4: Buena UX, algunas mejoras de accesibilidad
- 3: Interfaz funcional, UX básica
- 2: Interfaz difícil de usar, falta de accesibilidad
- 1: Interfaz confusa, no accesible

### 5. Proceso de Análisis

1. **Leer todos los metadatos** en `metadatos_repo/*.json`
2. **Para cada componente:**
   - Analizar tecnologías, patrones, integraciones
   - Calificar cada atributo de 1-5 según criterios
   - Documentar evidencia encontrada
3. **Calcular calificación general** por atributo:
   - Promedio ponderado de todos los componentes
   - Peso por defecto: 1 (todos igual importancia)
   - Ajustar pesos si hay componentes críticos
4. **Generar sección** en `docs/index.md` con formato especificado

### 6. Formato de Salida

Generar la sección "Estado de salud de los atributos de calidad" en `docs/index.md` con:

```markdown
## Estado de salud de los atributos de calidad

Este análisis se basa en los metadatos de los componentes del sistema y evalúa el cumplimiento de cada atributo de calidad en una escala de 1 a 5 (siendo 5 el mayor cumplimiento).

### Resumen Ejecutivo

| Atributo de Calidad | Calificación | Estado |
|---------------------|--------------|--------|
| Experiencia de usuario | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Resiliencia | ⭐⭐⭐⭐⭐ (5/5) | Excelente |
| Desempeño | ⭐⭐⭐⭐⭐ (5/5) | Excelente |
| Consistencia | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Interoperabilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Modificabilidad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Seguridad | ⭐⭐⭐⭐ (4/5) | Muy Bueno |
| Disponibilidad | ⭐⭐⭐⭐⭐ (5/5) | Excelente |
| Escalabilidad | ⭐⭐⭐ (3/5) | Aceptable |
| Portabilidad | ⭐⭐⭐⭐⭐ (5/5) | Excelente |

### Análisis Detallado por Atributo

#### Desempeño (5/5) ⭐⭐⭐⭐⭐
**Justificación:** 
- Implementación de CQRS para separación de lecturas/escrituras
- Uso de caché Redis para optimización de consultas
- Paginación en endpoints principales
- CDN configurado para assets estáticos

**Componentes evaluados:**
- predrive-checklist-api: 5/5 (CQRS, Connection Pooling)
- predrive-checklist-pwa: 4/5 (Lazy loading, Service Workers)

**Evidencia encontrada:**
- Patrones: CQRS, Repository Pattern
- Tecnologías: Redis, CDN
- Endpoints: Paginación implementada

[... continuar con cada atributo ...]
```

### 7. Reglas Importantes

- **Basarse en evidencia**: Todas las calificaciones deben estar respaldadas por información encontrada en los metadatos
- **Ser objetivo**: No inventar calificaciones sin evidencia
- **Justificar claramente**: Incluir justificación detallada para cada calificación
- **Documentar evidencia**: Listar específicamente qué patrones, tecnologías o integraciones soportan cada calificación
- **Si falta información**: Si no hay suficiente información en metadatos para calificar un atributo, calificar como 2/5 (Deficiente) y mencionar explícitamente que falta información

### 8. Indicadores Visuales

Usar emojis de estrellas:
- ⭐⭐⭐⭐⭐ (5/5) - Excelente
- ⭐⭐⭐⭐ (4/5) - Muy Bueno
- ⭐⭐⭐ (3/5) - Aceptable
- ⭐⭐ (2/5) - Deficiente
- ⭐ (1/5) - Muy Deficiente

---

## PROMPT RÁPIDO PARA USAR:

```
Eres un arquitecto de software experto. Analiza los archivos JSON de metadatos en metadatos_repo/ y genera un análisis completo del estado de salud de los atributos de calidad.

INSTRUCCIONES:
1. Lee TODOS los archivos JSON en metadatos_repo/
2. Para cada componente, analiza tecnologías, patrones e integraciones
3. Califica cada atributo de calidad (Experiencia de usuario, Resiliencia, Desempeño, Consistencia, Interoperabilidad, Modificabilidad, Seguridad, Disponibilidad, Escalabilidad, Portabilidad) de 1-5
4. Calcula calificación general por atributo (promedio ponderado)
5. Genera sección "Estado de salud de los atributos de calidad" en docs/index.md
6. Incluye justificación detallada con evidencia de metadatos
7. Usa formato de tabla con estrellas para visualización
8. Documenta evidencia encontrada para cada calificación
```

---

## NOTAS IMPORTANTES:

1. **TODAS las calificaciones deben basarse en evidencia** de los metadatos
2. **No inventar** información que no esté en los metadatos
3. **Si falta información**, calificar como 2/5 y mencionarlo explícitamente
4. **Justificar cada calificación** con evidencia específica
5. **Documentar componentes evaluados** individualmente antes de calcular el promedio

