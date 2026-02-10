# Component Agents - Instrucciones para Análisis de Métricas de Calidad

Este archivo contiene las instrucciones específicas para generar el análisis de métricas de calidad de este componente.

**IMPORTANTE:** 
- Este archivo debe copiarse a cada componente y renombrarse según el componente (ej: `predrive-checklist-api-agents.md`)
- Se usa como referencia durante el análisis de código fuente del componente
- Proporciona información específica del componente que ayuda al análisis

---

## Información del Componente

**Nombre del componente:** `{nombre-componente}`

**Tipo de componente:** `{tipo}` (api, frontend, worker, pwa, etc.)

**Tecnología principal:** `{tecnología-principal}`

**Versión actual:** `{version}`

---

## Configuración Específica del Componente

### Rutas de Código Fuente
- **Código fuente:** `{ruta/src}`
- **Tests:** `{ruta/tests}`
- **Configuración:** `{ruta/config}`
- **Documentación:** `{ruta/docs}`

### Herramientas de Análisis Configuradas
- **Cobertura de pruebas:** `{herramienta}` (ej: SonarQube, Codecov)
- **Análisis estático:** `{herramienta}` (ej: SonarQube, ESLint)
- **Análisis de seguridad:** `{herramienta}` (ej: Snyk, OWASP Dependency Check)
- **Análisis de dependencias:** `{herramienta}` (ej: npm audit, NuGet)

### Configuración de CI/CD
- **Pipeline de CI/CD:** `{nombre-pipeline}` (ej: Azure DevOps, GitHub Actions)
- **Ubicación de reportes:** `{ruta-reportes}` (ej: SonarQube dashboard URL)
- **Frecuencia de análisis:** `{frecuencia}` (ej: cada build, diario, semanal)

---

## Información Específica para Atributos de Calidad

### Experiencia de Usuario (Solo si aplica)
- **Framework UI:** `{framework}` (ej: Angular, React, Vue)
- **PWA habilitado:** `{si/no}`
- **Accesibilidad:** `{WCAG nivel}` (ej: AA, AAA)
- **Responsive design:** `{si/no}`

### Resiliencia
- **Circuit Breaker implementado:** `{si/no}` (ej: Polly, Resilience4j)
- **Retry patterns:** `{si/no}` (ej: Polly, Resilience4j)
- **Health checks:** `{endpoint}` (ej: `/health`, `/api/health`)
- **Timeout configuration:** `{ubicación-config}`

### Desempeño
- **Caching strategy:** `{estrategia}` (ej: Redis, in-memory, CDN)
- **Database optimization:** `{optimizaciones}` (ej: indexes, query optimization)
- **Pagination:** `{implementado en}` (ej: endpoints principales)
- **Async operations:** `{si/no}`

### Seguridad
- **Autenticación:** `{tipo}` (ej: OAuth2, JWT, Keycloak)
- **Autorización:** `{tipo}` (ej: RBAC, ABAC)
- **Rate limiting:** `{si/no}` (ej: middleware, API Gateway)
- **Security headers:** `{headers implementados}`

### Observabilidad
- **Logging framework:** `{framework}` (ej: Serilog, NLog, Winston)
- **Metrics framework:** `{framework}` (ej: Application Insights, Prometheus)
- **Tracing:** `{framework}` (ej: Application Insights, Jaeger)
- **Alerting:** `{sistema}` (ej: Azure Monitor, PagerDuty)

### Testing
- **Testing framework:** `{framework}` (ej: Jest, xUnit, NUnit, JUnit)
- **Cobertura mínima esperada:** `{porcentaje}%` (ej: 80%)
- **Tipos de tests:** `{tipos}` (ej: unit, integration, e2e)
- **Test automation en CI/CD:** `{si/no}`

### Deployment
- **Containerización:** `{si/no}` (ej: Docker, Podman)
- **Orquestación:** `{orquestador}` (ej: Kubernetes, Docker Swarm)
- **Cloud provider:** `{provider}` (ej: Azure, AWS, GCP)
- **Infrastructure as Code:** `{herramienta}` (ej: Terraform, ARM templates)

---

## Archivos de Configuración Relevantes

Lista los archivos de configuración relevantes para el análisis:

- **Archivo de configuración principal:** `{ruta/archivo}`
- **Archivo de dependencias:** `{ruta/archivo}` (ej: package.json, .csproj)
- **Archivo de CI/CD:** `{ruta/archivo}` (ej: azure-pipelines.yml, .github/workflows)
- **Archivo de configuración de seguridad:** `{ruta/archivo}`
- **Archivo de configuración de logging:** `{ruta/archivo}`

---

## Convenciones y Estándares del Componente

### Convenciones de Código
- **Naming conventions:** `{convenciones}` (ej: PascalCase para clases, camelCase para métodos)
- **Code style:** `{estándar}` (ej: ESLint, StyleCop, Prettier)
- **Architecture patterns:** `{patrones}` (ej: Clean Architecture, MVC, MVVM)

### Patrones Arquitectónicos
- **Patrones principales:** `{patrones}` (ej: Repository Pattern, Dependency Injection, CQRS)
- **Patrones de integración:** `{patrones}` (ej: REST API, Event Sourcing, Pub/Sub)

---

## Notas Específicas del Componente

Agregar aquí cualquier información adicional relevante para el análisis:

- **Dependencias críticas:** `{dependencias}`
- **Integraciones externas:** `{integraciones}`
- **Configuraciones especiales:** `{configuraciones}`
- **Limitaciones conocidas:** `{limitaciones}`
- **Mejoras planificadas:** `{mejoras}`

---

## Instrucciones de Uso

1. **Copiar este archivo** al repositorio del componente
2. **Renombrar** según el componente: `{nombre-componente}-agents.md` (ej: `predrive-checklist-api-agents.md`)
3. **Completar** toda la información específica del componente
4. **Usar** como referencia durante el análisis de métricas de calidad
5. **Actualizar** cuando cambien las configuraciones o tecnologías del componente

---

## Ejemplo de Estructura en el Componente

```
{componente-repo}/
├── src/
├── tests/
├── metrics/
│   └── {componente}-metrics.json  ← Generado por el análisis
├── {componente}-agents.md  ← Este archivo (renombrado)
└── ...
```

---

## Referencias

- **Prompt de análisis:** Ver `prompts/prompt_evaluacion_codigo_fuente.md` en el proyecto de documentación
- **Proyecto de documentación:** `predrive-checklist-docs-autogenerate`
- **Metadatos del componente:** `metadatos_repo/{componente}.json` en el proyecto de documentación

