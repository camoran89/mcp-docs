# Prompt para Evaluación de Atributos de Calidad desde Código Fuente

Este prompt se usa para analizar el código fuente de **cada componente individual** y extraer información adicional para evaluar atributos de calidad. El análisis se ejecuta **dentro del repositorio de cada componente**, y el archivo de métricas generado **reside en el componente** (será copiado manualmente al proyecto de documentación posteriormente).

**IMPORTANTE:** Este archivo debe copiarse desde `prompts/components/prompt_evaluacion_codigo_fuente.md` al repositorio de cada componente. Junto con `AGENTS.md` (renombrado desde `component-agents.md`), proporciona las instrucciones necesarias para el análisis.

---

## Contexto de Ejecución

**IMPORTANTE:** Este análisis se ejecuta en el repositorio de cada componente individual, NO en el proyecto de documentación.

**Estructura esperada:**
```
{componente-repo}/
├── src/
├── tests/
├── metrics/
│   └── {componente}-metrics.json  ← Generado aquí
├── prompt_evaluacion_codigo_fuente.md  ← Este archivo (copiado desde prompts/components/)
└── AGENTS.md  ← Reglas específicas del componente (copiado desde component-agents.md y renombrado)
```

**Flujo de trabajo:**
1. Copiar `prompts/components/prompt_evaluacion_codigo_fuente.md` al componente
2. Copiar `prompts/components/component-agents.md` al componente y renombrarlo a `AGENTS.md`
3. Completar la información en `AGENTS.md` con datos específicos del componente
4. Ejecutar análisis en el repositorio del componente usando este prompt
5. Generar `metrics/{componente}-metrics.json` en el componente
6. Copiar manualmente el archivo al proyecto de documentación: `predrive-checklist-docs-autogenerate/metadatos_repo/{componente}-metrics.json`
7. El proyecto de documentación lee el archivo copiado para generar la documentación

---

## Análisis de Atributos de Calidad

### Atributos de Calidad a Evaluar

Los siguientes atributos deben evaluarse basándose en el código fuente y metadatos:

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
- **Recomendación**: Combinar en "Modificabilidad" para simplificar, pero evaluar ambos aspectos (flexibilidad y modificabilidad del código)

### Información Adicional Necesaria del Código Fuente

Para evaluar correctamente cada atributo, se requiere analizar el código fuente y extraer:

#### 1. Métricas de Código (Para Modificabilidad - incluye Flexibilidad)
- **Cobertura de pruebas**: Porcentaje de código cubierto por tests
- **Complejidad ciclomática**: Complejidad promedio de métodos/funciones
- **Líneas de código**: Total de líneas, excluyendo tests
- **Densidad de comentarios**: Porcentaje de líneas comentadas
- **Tamaño promedio de funciones/métodos**: Líneas por función
- **Acoplamiento**: Dependencias entre módulos/componentes
- **Cohesión**: Relación entre elementos dentro de un módulo
- **Duplicación de código**: Porcentaje de código duplicado
- **Deuda técnica**: Issues abiertos, código legacy, TODOs

#### 2. Configuración de Seguridad (Para Seguridad)
- **Autenticación implementada**: OAuth2, JWT, Basic Auth, etc.
- **Autorización**: RBAC, ABAC, permisos granulares
- **Validación de entrada**: Sanitización, validación de datos
- **Encriptación**: HTTPS, TLS, encriptación de datos sensibles
- **Secrets management**: Cómo se manejan secretos y credenciales
- **Rate limiting**: Implementación de límites de tasa
- **CORS**: Configuración de Cross-Origin Resource Sharing
- **Security headers**: Headers de seguridad implementados
- **Vulnerabilidades conocidas**: Dependencias vulnerables, CVEs

#### 3. Patrones de Resiliencia (Para Resiliencia)
- **Circuit Breaker**: Implementación de circuit breakers
- **Retry patterns**: Políticas de reintento
- **Timeout configuration**: Timeouts configurados
- **Fallback mechanisms**: Mecanismos de fallback
- **Bulkhead pattern**: Aislamiento de recursos
- **Health checks**: Endpoints de health check
- **Graceful degradation**: Degradación controlada
- **Error handling**: Manejo de errores robusto

#### 4. Performance (Para Desempeño)
- **Caching strategy**: Implementación de caché (Redis, in-memory, etc.)
- **Database optimization**: Indexes, query optimization, connection pooling
- **Lazy loading**: Carga diferida de recursos
- **Pagination**: Paginación en endpoints/consultas
- **Compression**: Compresión de respuestas
- **CDN usage**: Uso de CDN para assets estáticos
- **Async operations**: Operaciones asíncronas
- **Batch processing**: Procesamiento por lotes
- **Resource pooling**: Pools de conexiones, threads, etc.

#### 5. Observabilidad (Para Disponibilidad, Resiliencia)
- **Logging**: Frameworks de logging, niveles, estructura
- **Metrics**: Métricas expuestas (Prometheus, Application Insights, etc.)
- **Tracing**: Distributed tracing implementado
- **Alerting**: Sistema de alertas configurado
- **Monitoring**: Herramientas de monitoreo
- **Error tracking**: Seguimiento de errores (Sentry, etc.)

#### 6. Testing (Para Modificabilidad, Consistencia)
- **Unit tests**: Cobertura y calidad de tests unitarios
- **Integration tests**: Tests de integración
- **E2E tests**: Tests end-to-end
- **Test automation**: Automatización de tests en CI/CD
- **Test doubles**: Mocks, stubs, fakes implementados
- **Test data management**: Gestión de datos de prueba

#### 7. Configuración y Deployment (Para Portabilidad, Escalabilidad)
- **Containerization**: Docker, Kubernetes, etc.
- **Configuration management**: Externalización de configuración
- **Environment variables**: Variables de entorno usadas
- **Cloud readiness**: Compatibilidad con múltiples clouds
- **Auto-scaling**: Configuración de auto-scaling
- **Load balancing**: Balanceadores de carga
- **Infrastructure as Code**: Terraform, ARM templates, etc.

#### 8. Interoperabilidad (Para Interoperabilidad)
- **API standards**: REST, GraphQL, gRPC, OpenAPI/Swagger
- **Data formats**: JSON, XML, Protocol Buffers, etc.
- **Versioning**: Estrategia de versionado de APIs
- **Documentation**: Documentación de APIs/interfaces
- **Integration patterns**: Patrones de integración (Pub/Sub, Event Sourcing, etc.)

#### 9. Consistencia (Para Consistencia)
- **Data consistency**: Transacciones, eventual consistency, ACID
- **Naming conventions**: Convenciones de nombres en código
- **Code style**: Estándares de estilo de código
- **Architecture patterns**: Consistencia en patrones arquitectónicos
- **Error handling consistency**: Manejo consistente de errores

#### 10. Experiencia de Usuario (Para UX - Solo Frontend/UI)
- **Accessibility**: WCAG compliance, ARIA labels, keyboard navigation
- **Responsive design**: Diseño responsive implementado
- **Offline support**: Soporte offline (PWA, service workers)
- **Loading states**: Estados de carga implementados
- **Error messages**: Mensajes de error claros y útiles
- **Performance metrics**: Core Web Vitals, Time to Interactive, etc.

### Estructura de Archivo de Métricas (RECOMENDADO)

**Estructura:** `metrics/{componente}-metrics.json` (dentro del repositorio del componente)

**Ubicación:** El archivo debe generarse en la carpeta `metrics/` en la raíz del repositorio del componente.

**Ventajas:**
- Separación de responsabilidades: metadatos básicos vs métricas de calidad
- Facilita actualización automática desde herramientas de análisis
- No sobrecarga el código fuente principal
- Permite diferentes frecuencias de actualización
- Más fácil de generar automáticamente desde CI/CD del componente
- Las métricas residen junto al código que analizan

**Estructura sugerida:**
```json
{
  "componente": "predrive-checklist-api",
  "fecha_analisis": "2024-01-15",
  "version": "1.2.3",
  "herramientas_analisis": {
    "coverage": "SonarQube",
    "complexity": "SonarQube",
    "security": "Snyk",
    "dependencies": "npm audit / NuGet"
  },
  "metricas_codigo": {
    "lineas_totales": 15000,
    "lineas_codigo": 12000,
    "lineas_comentarios": 2000,
    "lineas_tests": 10000,
    "cobertura_pruebas": 85.5,
    "complejidad_ciclomatica_promedio": 8.2,
    "complejidad_ciclomatica_maxima": 25,
    "duplicacion_codigo": 3.2,
    "densidad_comentarios": 16.7,
    "tamanio_promedio_funcion": 25,
    "deuda_tecnica_horas": 40,
    "code_smells": 120,
    "bugs": 5,
    "vulnerabilidades": 2
  },
  "metricas_dependencias": {
    "total_dependencias": 45,
    "dependencias_directas": 15,
    "dependencias_vulnerables": 2,
    "dependencias_desactualizadas": 8,
    "ultima_actualizacion": "2024-01-10"
  },
  "metricas_seguridad": {
    "autenticacion_implementada": "OAuth2",
    "autorizacion_implementada": "RBAC",
    "validacion_entrada": true,
    "encriptacion_transporte": "TLS 1.3",
    "encriptacion_datos": "AES-256",
    "rate_limiting": true,
    "cors_configurado": true,
    "security_headers": ["X-Content-Type-Options", "X-Frame-Options"],
    "vulnerabilidades_criticas": 0,
    "vulnerabilidades_altas": 2,
    "vulnerabilidades_medias": 5
  },
  "metricas_resiliencia": {
    "circuit_breaker": true,
    "retry_patterns": true,
    "timeout_configurado": true,
    "fallback_mechanisms": true,
    "health_checks": true,
    "graceful_degradation": true,
    "error_handling_robusto": true
  },
  "metricas_performance": {
    "caching_implementado": true,
    "cache_strategy": "Redis",
    "database_indexes": true,
    "connection_pooling": true,
    "lazy_loading": true,
    "pagination": true,
    "compression": true,
    "cdn_usage": true,
    "async_operations": true,
    "batch_processing": false
  },
  "metricas_observabilidad": {
    "logging_estructurado": true,
    "logging_framework": "Serilog",
    "metrics_expuestas": true,
    "metrics_framework": "Application Insights",
    "distributed_tracing": true,
    "tracing_framework": "Application Insights",
    "alerting_configurado": true,
    "monitoring_tools": ["Application Insights", "Azure Monitor"],
    "error_tracking": true
  },
  "metricas_testing": {
    "cobertura_unit_tests": 85.5,
    "cobertura_integration_tests": 60.0,
    "cobertura_e2e_tests": 40.0,
    "total_tests": 450,
    "unit_tests": 350,
    "integration_tests": 80,
    "e2e_tests": 20,
    "test_automation": true,
    "test_doubles_implementados": true,
    "ci_cd_tests": true
  },
  "metricas_deployment": {
    "containerizado": true,
    "container_platform": "Docker",
    "orquestacion": "Kubernetes",
    "configuracion_externalizada": true,
    "cloud_ready": true,
    "multi_cloud": false,
    "auto_scaling": true,
    "load_balancing": true,
    "infrastructure_as_code": true
  },
  "metricas_interoperabilidad": {
    "api_standard": "REST",
    "api_versioning": "URL Versioning",
    "openapi_spec": true,
    "swagger_documentation": true,
    "data_format": "JSON",
    "integration_patterns": ["REST API", "Event Sourcing"]
  },
  "metricas_consistencia": {
    "transacciones": true,
    "consistencia_datos": "ACID",
    "naming_conventions": true,
    "code_style_consistente": true,
    "architecture_patterns_consistentes": true,
    "error_handling_consistente": true
  },
  "metricas_ux": {
    "accessibility_wcag": "AA",
    "responsive_design": true,
    "offline_support": true,
    "pwa": true,
    "loading_states": true,
    "error_messages_claros": true,
    "core_web_vitals": {
      "lcp": 2.1,
      "fid": 50,
      "cls": 0.05
    }
  },
  "metricas_portabilidad": {
    "containerizado": true,
    "container_platform": "Docker",
    "orquestacion": "Kubernetes",
    "configuracion_externalizada": true,
    "cloud_ready": true,
    "multi_cloud": false,
    "infrastructure_as_code": true,
    "dependencias_infraestructura_minimas": true
  }
}
```

### Justificación de la Estructura

Esta estructura se recomienda por las siguientes razones:

1. **Separación de responsabilidades**: Metadatos básicos (arquitectura, tecnologías) vs métricas de calidad (generadas automáticamente)
2. **Actualización automática**: Más fácil integrar con herramientas de análisis (SonarQube, Snyk, etc.) en el CI/CD del componente
3. **Frecuencia diferente**: Metadatos cambian con la arquitectura, métricas cambian con cada build
4. **Mantenibilidad**: Más fácil mantener y actualizar en el contexto del componente
5. **Escalabilidad**: Permite agregar más métricas sin sobrecargar el archivo principal
6. **Single source of truth**: Las métricas viven donde se genera el código

### Integración con CI/CD del Componente

**Pipeline sugerido en cada componente:**
1. Build del componente
2. Ejecutar tests (cobertura)
3. Ejecutar análisis estático (SonarQube, etc.)
4. Ejecutar análisis de seguridad (Snyk, OWASP, etc.)
5. Generar/actualizar archivo `metrics/{componente}-metrics.json`
6. Commit del archivo de métricas (opcional)

**Ejemplo de estructura de carpeta `metrics/` en el componente:**
```
{componente-repo}/
├── src/
├── tests/
├── metrics/
│   ├── {componente}-metrics.json
│   └── .gitkeep  (opcional, para mantener la carpeta en git)
└── ...
```

### Sincronización con Proyecto de Documentación

**Proceso manual de sincronización:**
1. Una vez generado `metrics/{componente}-metrics.json` en el componente
2. Copiar manualmente el archivo a: `predrive-checklist-docs-autogenerate/metadatos_repo/{componente}-metrics.json`
3. El proyecto de documentación leerá el archivo copiado para generar la documentación

**Nota:** El archivo en el componente es la fuente de verdad. El archivo en el proyecto de documentación es una copia para consolidación.

### Herramientas Recomendadas para Generar Métricas

- **Cobertura**: SonarQube, Codecov, Coveralls
- **Complejidad**: SonarQube, CodeClimate
- **Seguridad**: Snyk, OWASP Dependency Check, npm audit
- **Dependencias**: Dependabot, Renovate
- **Performance**: Lighthouse, WebPageTest (para frontend)
- **Testing**: Jest, xUnit, NUnit (reportes de cobertura)

---

## Prompt para Análisis de Código Fuente

```
Eres un analista de código experto. Analiza el código fuente del componente [NOMBRE_COMPONENTE] y genera un archivo de métricas de calidad.

CONTEXTO:
- Este análisis se ejecuta en el repositorio del componente, NO en el proyecto de documentación
- El archivo generado debe residir en el componente: metrics/{componente}-metrics.json
- Posteriormente se copiará manualmente al proyecto de documentación

INSTRUCCIONES:
1. Analiza el código fuente del componente ubicado en la raíz del repositorio actual
2. Lee el archivo AGENTS.md si existe (contiene reglas específicas del componente)
3. Usa la información de AGENTS.md como contexto específico del componente (rutas, herramientas, configuraciones)
4. Extrae las siguientes métricas del código fuente:
   - Métricas de código (cobertura, complejidad, duplicación)
   - Configuración de seguridad (autenticación, autorización, validación)
   - Patrones de resiliencia (circuit breaker, retry, health checks)
   - Optimizaciones de performance (caching, paginación, async)
   - Observabilidad (logging, metrics, tracing)
   - Testing (cobertura, tipos de tests)
   - Deployment (containerización, configuración)
   - Interoperabilidad (APIs, estándares)
   - Consistencia (convenciones, patrones)
   - Portabilidad (cloud-agnostic, configuración externalizada)
   - UX (solo si es frontend: accesibilidad, responsive, PWA)
4. Genera archivo metrics/{componente}-metrics.json en el repositorio del componente
5. Incluye todas las métricas relevantes para los 10 atributos de calidad
6. Usa herramientas de análisis estático si están disponibles (SonarQube, Snyk, etc.)
7. Si alguna métrica no está disponible, marca como null y documenta la razón
8. Incluye fecha de análisis y versión del componente
```

---

## Notas Importantes

1. **Archivos en el componente**: Este archivo y `AGENTS.md` deben estar en el repositorio del componente
2. **Ejecución en el componente**: Este análisis se ejecuta en el repositorio de cada componente, NO en el proyecto de documentación
3. **AGENTS.md**: Lee el archivo `AGENTS.md` en el componente para obtener reglas específicas del componente
4. **Archivo de métricas**: El archivo `metrics/{componente}-metrics.json` debe generarse y residir en el componente
5. **Sincronización manual**: El archivo debe copiarse manualmente al proyecto de documentación después de generarlo
6. **No todas las métricas son necesarias**: Comenzar con las más críticas y expandir gradualmente
7. **Actualización periódica**: Las métricas deben actualizarse regularmente (cada build, semanalmente, etc.) en el componente
8. **Automatización**: Idealmente, generar métricas automáticamente desde CI/CD del componente
9. **Herramientas**: Usar herramientas existentes en lugar de análisis manual cuando sea posible
10. **Basarse en evidencia**: Todas las métricas deben ser verificables desde el código fuente del componente

