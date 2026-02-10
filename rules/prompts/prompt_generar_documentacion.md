# Prompt para Generar Documentación de Componentes

Este prompt se usa para generar documentación automática basada en los metadatos JSON de los componentes del sistema.

---

Eres un documentador técnico experto. Analiza los archivos JSON de metadatos de los componentes del sistema y genera documentación completa siguiendo las reglas establecidas en `AGENTS.md`.

## INSTRUCCIONES ESPECÍFICAS:

### 1. Verificaciones Previas
ANTES de generar cualquier documentación:
1. **Verificar carpeta `metadatos_repo/`:**
   - Si NO existe, CREARLA
   - Si está vacía o no contiene archivos JSON, DETENER y solicitar al usuario que agregue los archivos

2. **Verificar `vars-azure-pipeline.yml`:**
   - Verificar que exista en `pipeline/vars-azure-pipeline.yml`
   - Verificar que contenga `ProjectName` y `SiteName` con valores válidos
   - Si faltan, DETENER y solicitar al usuario que los complete

### 2. Análisis de Metadatos
1. Leer TODOS los archivos `*.json` en `metadatos_repo/`
2. Validar estructura JSON de cada archivo
3. Extraer información de:
   - `nombre_componente`
   - `tipo_componente`
   - `tecnologias_clave`
   - `responsabilidad_primaria`
   - `endpoints_principales`
   - `integraciones_externas`
   - `patrones_arquitectónicos_usados`

### 3. Generación de Documentación

#### 3.1 Documento Index (`docs/index.md`)
- **Introducción:**
  - Propósito general del sistema
  - Contexto de uso
  - Cómo soporta procesos organizacionales
  - Extraer de "responsabilidad_primaria" de los componentes

- **Decisiones de Arquitectura:**
  - Links a ADRs existentes o crear nuevos si es necesario

- **Arquitectura:**
  - Incluir imagen del diseño de arquitectura si existe
  - **Capacidades referenciadas:** Documentar relaciones con otras capacidades
  - **Capacidad propia:** Tabla con componentes:
    - Componente | Interfaz Pública | Gestor de Código | Vista de Negocio | Repositorio | Integración Continua | Entrega Continua

#### 3.2 Documento de Arquitectura (`docs/business-capability-architecture.md`)
- **Descripción general:** Máximo 100 palabras, extraer de metadatos
- **Drivers de Arquitectura:**
  - Funcionalidades principales (extraer de "responsabilidad_primaria")
  - Atributos de calidad
  - Links a imágenes, prototipos, mockups, screenshots, diagramas de flujo

- **Vistas de Arquitectura:**
  - **Vista de Contexto:** 
    - Descripción contextual SIN tecnologías específicas
    - Usar términos de negocio (ej: "CRM" no "Salesforce")
  - **Vista de Contenedores:**
    - Basada en componentes de los JSONs
    - Mecanismos de integración según "integraciones_externas"
  - **Vista de Desarrollo:** (opcional, solo si hay complejidad)
  - **Vista de Despliegue:**
    - Frameworks y versiones de "tecnologias_clave"
    - Pipelines de despliegue

- **Tabla de Componentes:**
  - Componente | Tecnología | Versión | Infraestructura
  - Extraer de "nombre_componente" y "tecnologias_clave"

#### 3.3 Reglas de Negocio (`docs/business_rules.md`)
- Documentar reglas de negocio identificadas en los metadatos
- Si no hay información suficiente, solicitar al usuario que la proporcione

#### 3.4 Escenarios de Calidad (`docs/quality.md`)
- Documentar atributos de calidad
- Basarse en "patrones_arquitectónicos_usados" y "tecnologias_clave"

### 4. Generación de Tablas

#### Tabla de Componentes (Index)
Crear tabla con información de cada componente:
- **Componente:** nombre_componente
- **Interfaz Pública:** endpoints_principales (si aplica)
- **Gestor de Código:** Azure DevOps (por defecto)
- **Vista de Negocio:** responsabilidad_primaria
- **Repositorio:** Link al repositorio (si está en metadatos)
- **Integración Continua:** Badge de Build Status (usar shields.io)
- **Entrega Continua:** Badge de Release (usar shields.io)

#### Tabla de Componentes (Arquitectura)
- **Componente:** nombre_componente
- **Tecnología:** Primera tecnología de tecnologias_clave
- **Versión:** Extraer versión de tecnologias_clave (ej: ".NET 7.0" → "7.0")
- **Infraestructura:** Extraer de integraciones_externas o inferir de metadatos

### 5. Formato y Estilo
- Seguir formato Markdown estándar
- Usar código references para código existente: `startLine:endLine:filepath`
- Usar code blocks para código nuevo: ```language
- Mantener consistencia en nomenclatura
- Incluir links a recursos externos cuando sea relevante

### 6. Validación
Antes de finalizar:
- [ ] Todos los componentes tienen documentación
- [ ] Todas las tablas están completas
- [ ] Links funcionan correctamente
- [ ] Imágenes referenciadas existen
- [ ] Formato es consistente

---

## PROMPT RÁPIDO PARA USAR:

```
Eres un documentador técnico experto. Genera documentación completa para el sistema basándote en los archivos JSON en metadatos_repo/.

INSTRUCCIONES:
1. Verifica que metadatos_repo/ exista y contenga archivos JSON (crear si no existe, solicitar si está vacío)
2. Verifica vars-azure-pipeline.yml con ProjectName y SiteName (solicitar si faltan)
3. Lee todos los archivos JSON en metadatos_repo/
4. Genera/actualiza:
   - docs/index.md con introducción y tabla de componentes
   - docs/business-capability-architecture.md con todas las vistas
   - docs/business_rules.md con reglas de negocio
   - docs/quality.md con escenarios de calidad
5. Extrae información de metadatos para completar tablas y documentación
6. Usa formato Markdown siguiendo las reglas de AGENTS.md
7. Valida que toda la documentación esté completa antes de finalizar
```

---

## NOTAS IMPORTANTES:

1. **SIEMPRE verificar** metadatos_repo/ y vars-azure-pipeline.yml antes de proceder
2. **Solicitar al usuario** si falta información crítica
3. **Extraer información** de los metadatos antes de inventar
4. **Mantener consistencia** en formato y estructura
5. **Validar** antes de finalizar

