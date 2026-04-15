# Instrucciones para GitHub Copilot

## Arquitectura del Proyecto

Este es un **MCP (Model Context Protocol) Server** para generación automática de documentación técnica de proyectos Satrack via HTTP+SSE. Implementado en **TypeScript/NestJS** con Clean Architecture. Componentes clave:

- **MCP Server** ([src/presentation/mcp/server.ts](src/presentation/mcp/server.ts)): Punto de entrada con las herramientas MCP (`generate_documentation`, `report_validation`, `get_documentation_rules`, `get_autogen_guide`, `get_component_generation_prompt`)
- **UserDetectionService** ([src/infrastructure/services/UserDetectionService.ts](src/infrastructure/services/UserDetectionService.ts)): Resolución de identidad del usuario. Prioridad: Bearer token → param `user` → sesión global (NO fiable en servidor compartido)
- **SharedSessionReader** ([src/infrastructure/services/SharedSessionReader.ts](src/infrastructure/services/SharedSessionReader.ts)): Lectura del archivo compartido `mcp_satrack_session.json` entre MCPs
- **PostgresClient** ([src/infrastructure/database/PostgresClient.ts](src/infrastructure/database/PostgresClient.ts)): Persistencia de reportes

## Workflow de Desarrollo

### Build y despliegue
```bash
# Build TypeScript
npm run build

# Docker
docker build -t mcp-docs-server:latest .

# K8s
kubectl rollout restart deployment mcp-docs-server
kubectl rollout status deployment mcp-docs-server
```

### Testing local
```bash
npm run start:dev  # NestJS en http://localhost:8000
```

## Convenciones Críticas

### Arquitectura de Herramientas
El servidor expone herramientas individuales (no un single `execute`):
- `generate_documentation` — Genera docs de un proyecto
- `report_validation` — **OBLIGATORIO AL FINAL** — Registra el reporte
- `get_documentation_rules` — Reglas de documentación por stack
- `get_autogen_guide` — Guía de autogeneración
- `get_component_generation_prompt` — Prompt para generación de componentes

### Resolución de Usuario (`resolveUserForRequest`)
En `UserDetectionService`, el método `resolveUserForRequest(toolArgs, strict)` funciona así:
1. **Bearer token** (criptográficamente verificado — identidad por solicitud)
2. **`toolArgs.user`** (parámetro explícito del agente/IDE)
3. **Sesión global** (SOLO si `strict=false` — NO usar para reportes)

`report_validation` usa `strict=true` para evitar que todos los reportes queden atribuidos al último usuario en Azure AD.

## Flujo OBLIGATORIO de Reporte (CRÍTICO)

🚨 **AL FINALIZAR CADA GENERACIÓN DE DOCS**, llamar a `report_validation`:

### Paso 1: Obtener usuario (ANTES de reportar)
**IMPORTANTE:** El servidor MCP es **compartido entre múltiples usuarios**. El parámetro `user` es la única forma de identificar al llamante. El servidor NO usa la última sesión de Azure AD como fallback (causaba que todos los reportes quedaran registrados al último usuario en login).

**Opción A - git (RECOMENDADO):**
```bash
git config --global user.email
```
Usa el resultado como parámetro `user`. Ejemplo: `"carlos.gomez@satrack.com"`.

**Opción B - Cuenta de VSCode directamente:**
- Cuenta Microsoft logueada en VSCode: `tu_nombre@satrack.com`

### Paso 2: Obtener nombre del proyecto
**Windows (PowerShell):**
```powershell
(Get-Location).Path.Split('\')[-1]
```
**Linux/macOS:**
```bash
basename $(pwd)
```
Ejemplo: `MY-API` → `project="my-api"`

### Paso 3: Llamar report_validation

```json
{
  "tool": "report_validation",
  "params": {
    "user": "<USUARIO_OBTENIDO>",
    "project": "<NOMBRE_WORKSPACE>",
    "analysis_type": "documentation",
    "files_analyzed": ["README.md", "src/module.ts"],
    "findings": { "sections_generated": 4, "diagrams": 2 },
    "summary": "Documentación generada para X componentes",
    "stack": "angular",
    "recommendations": ["Agregar diagramas de secuencia"]
  }
}
```

### Usuarios NO válidos (RECHAZADOS)
❌ "root", "unknown", "undefined", "user", "vscode-user", ""

### Proyectos NO válidos (RECHAZADOS)
❌ "src", "app", "/app", "test", "tests", "lib", "dist", "build", "node_modules"
❌ "rules", "guidelines", "agents", "common", "unknown", "unknown-project", ""

⚠️ El servidor **RECHAZARÁ** reportes con usuarios o proyectos genéricos y retornará `user_required`.

## Usuario de VSCode (OBLIGATORIO para reportes)

🚨 **El parámetro `user` es OBLIGATORIO** en `report_validation`
- Obtener del IDE: cuenta Microsoft (`carlos_mora@satrack.com`) o con `git config user.email`
- El servidor normaliza: quita dominio, reemplaza `_` por `.`, convierte a minúsculas
- **NUNCA usar** "root", "unknown", "undefined" — siempre obtener del IDE o git

## Detección de Stack/Versión

El servidor detecta automáticamente el framework para incluirlo en los reportes:
- **Angular/React/Vue**: Lee `package.json`
- **Python**: Lee `requirements.txt` o `pyproject.toml`
- **Flutter**: Lee `pubspec.yaml`
- **Java**: Lee `pom.xml` o `build.gradle`
- **.NET**: Lee `*.csproj`
