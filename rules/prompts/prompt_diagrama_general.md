# Prompt Optimizado para Crear Diagrama General de Interacción (GENÉRICO)

Este prompt es reutilizable para generar diagramas de arquitectura de alto nivel con excelente resolución y claridad visual para CUALQUIER sistema. Simplemente reemplaza la información específica del sistema:

---

Eres un arquitecto experto en diagramas de arquitectura. Analiza los archivos JSON de metadatos de los componentes del sistema y genera un diagrama de arquitectura en formato Mermaid usando la sintaxis `graph TB` (NO uses C4Context para mejor resolución).

## INSTRUCCIONES ESPECÍFICAS:

### 1. Formato del Diagrama
- Usa **`graph TB`** (top-bottom) en lugar de C4Context para mejor renderizado SVG y resolución
- Incluye la configuración de tema con: `%%{init: {'theme':'base', 'themeVariables': { 'primaryColor':'#7b4af1', 'primaryTextColor':'#fff', 'lineColor':'#F8B229', 'secondaryColor':'#006100', 'tertiaryColor':'#fff', 'primaryBorderColor':'#5d2fd8', 'fontSize': '16px'}}}%%`

### 2. Estructura del Diagrama
- Crea 3 subgraphs principales:
  - **Users**: Para el actor/usuario
  - **System**: Para los componentes internos de la solución
  - **External**: Para sistemas externos

### 3. Elementos a Incluir

#### Persona/Usuario (dentro del subgraph Users):
- Crea un nodo con icono 👤 y descripción breve del tipo de usuario
- Ejemplo: `U[👤 Usuario<br/>[Tipo de usuarios]<br/>[Descripción breve]]`
- Basado en: Quién usa el sistema (en los JSON busca "responsabilidad_primaria" o "usuarios")

#### Componentes del Sistema (dentro del subgraph System):
- Analiza los archivos JSON y extrae TODOS los componentes del sistema
- Para cada componente, identifica:
  - Nombre del componente (de "nombre_componente" en el JSON)
  - Tipo (de "tipo_componente" en el JSON: api, frontend, worker, etc.)
  - Tecnología principal (de "tecnologias_clave")
  - Responsabilidad breve (de "responsabilidad_primaria")
- Usa iconos apropiados:
  - 📱 Para PWAs/aplicaciones móviles
  - ⚙️ Para APIs/servicios backend
  - 🛠️ Para interfaces de administración
  - 📊 Para interfaces de reportes
  - 🌐 Para frontends web
  - 🔄 Para workers/servicios de proceso

#### Sistemas Externos (dentro del subgraph External):
- Basado en el campo "integraciones_externas" de los JSON:
  - **Bases de datos**: Identifica "bases_de_datos" → 💾 icono
  - **Almacenamiento**: Identifica "almacenamiento_azure" u otros → ☁️ icono
  - **APIs externas**: Identifica "apis_externas" → 🔗 icono
  - **Servicios de autenticación**: Identifica "servicios_identidad" → 🔐 icono
- Agrupa elementos similares cuando sea necesario

### 4. Relaciones
Analiza los JSONs para determinar las relaciones:
- Usuario → Componentes de Frontend/UI (componentes tipo "frontend")
- Componentes de Frontend → API/Backend (componentes tipo "api" o "backend")
- API/Backend → Sistemas Externos (según "integraciones_externas")
- Mantén labels cortas y descriptivas: "Usa", "Consume", "Lee/Escribe", "Valida", etc.

### 5. Estilos de Colores
```
- Usuario: fill:#9999ff,stroke:#000,stroke-width:2px,color:#000
- Componentes internos: fill:#7b4af1,stroke:#000,stroke-width:2px,color:#fff
- Sistemas externos: fill:#99ff99,stroke:#000,stroke-width:2px,color:#000
- Keycloak: fill:#ff9999,stroke:#000,stroke-width:2px,color:#000
```

### 6. Labels de Relaciones
- Mantén las etiquetas cortas y descriptivas
- Ejemplos: "Usa", "Configura", "Consulta", "Consume API", "Valida tokens", etc.

### 7. Formato del Archivo Markdown
- Crea el archivo en: `docs/diagrama_general_interaccion.md` o ubicación especificada
- Incluye:
  - Título: `# Diagrama General de Interacción - [Nombre del Sistema]`
  - Descripción breve (extrae del propósito general del sistema)
  - Bloque mermaid con el diagrama
  - Secciones de documentación con detalles de cada componente (extrae de "responsabilidad_primaria", "tecnologias_clave", etc.)

### 8. Características Importantes
- Usa iconos emoji para mejor visualización (👤, 📱, ⚙️, 🛠️, 📊, 🔐, 💾, ☁️, 🔗)
- Mantén texto en bloques con `<br/>` para saltos de línea
- Usa nombres cortos de nodos (U, API, PWA, ADMIN, REPORT, KEYCLOAK, SQL, BLOB, SATRACK)
- El diagrama debe ser compacto pero legible

---

## PROMPT RÁPIDO PARA USAR (GENÉRICO):

Copia y pega este prompt en tu próxima solicitud, reemplazando [CAMPOS_CAMBIABLES]:

```
Eres un arquitecto experto. Analiza los archivos JSON de metadatos de los componentes del sistema [NOMBRE_SISTEMA] y genera un diagrama de arquitectura en formato Mermaid usando graph TB (NO uses C4Context para mejor resolución).

REQUISITOS:
1. LEE los archivos JSON de metadatos ubicados en metadatos_repo/*.json para entender los componentes del sistema
2. Usa formato graph TB con 3 subgraphs: Users, System, External
3. Extrae y visualiza:
   - Usuario(s) con 👤 basado en quién usa el sistema
   - TODOS los componentes internos del sistema con iconos apropiados (📱🌐⚙️🛠️📊🔄)
   - Sistemas externos basados en "integraciones_externas" en los JSONs (🔐💾☁️🔗)
4. Usa estilos de color:
   - Usuario: #9999ff
   - Componentes internos: #7b4af1
   - Sistemas externos: #99ff99
   - Autenticación: #ff9999
5. Configuración Mermaid: %%{init: {'theme':'base', 'themeVariables': { 'primaryColor':'#7b4af1', 'primaryTextColor':'#fff', 'lineColor':'#F8B229', 'secondaryColor':'#006100', 'tertiaryColor':'#fff', 'primaryBorderColor':'#5d2fd8', 'fontSize': '16px'}}}%%
6. Relaciones lógicas: Usuario→Frontend→API→Sistemas Externos
7. Guardar en: docs/diagrama_general_interaccion.md
8. Incluye documentación técnica de cada componente basada en los campos "responsabilidad_primaria", "tecnologias_clave", "endpoints_principales" de los JSONs
```

---

## TEMPLATE FINAL - LISTO PARA COPIAR Y USAR:

```
Eres un arquitecto experto en diagramas de arquitectura. Analiza los archivos JSON de metadatos de los componentes del sistema y genera un diagrama de arquitectura de alto nivel en formato Mermaid.

INSTRUCCIONES:
1. Lee los archivos JSON de metadatos ubicados en metadatos_repo/ o la carpeta proporcionada
2. Usa formato graph TB (NO C4Context) con 3 subgraphs: Users, System, External
3. Extrae automáticamente:
   - Usuario(s) del sistema (icono 👤) basado en "responsabilidad_primaria" de los JSONs
   - Componentes internos del sistema (extrae "nombre_componente", "tipo_componente", "tecnologias_clave")
   - Sistemas externos del campo "integraciones_externas"
4. Asigna iconos según el tipo: 📱 PWAs, ⚙️ APIs, 🛠️ Admin UI, 📊 Reportes, 🌐 Frontends, 🔄 Workers
5. Usa estos estilos de color:
   - Usuario: fill:#9999ff,stroke:#000,stroke-width:2px,color:#000
   - Componentes: fill:#7b4af1,stroke:#000,stroke-width:2px,color:#fff
   - Externos: fill:#99ff99,stroke:#000,stroke-width:2px,color:#000
   - Auth: fill:#ff9999,stroke:#000,stroke-width:2px,color:#000
6. Configuración Mermaid: %%{init: {'theme':'base', 'themeVariables': { 'primaryColor':'#7b4af1', 'primaryTextColor':'#fff', 'lineColor':'#F8B229', 'secondaryColor':'#006100', 'tertiaryColor':'#fff', 'primaryBorderColor':'#5d2fd8', 'fontSize': '16px'}}}%%
7. Define relaciones lógicas entre Usuario→Frontend/UI→API→Sistemas Externos
8. Guarda en: docs/diagrama_general_interaccion.md
9. Incluye documentación detallada de cada componente usando "responsabilidad_primaria", "tecnologias_clave", "endpoints_principales" de los JSONs

IMPORTANTE: El diagrama debe ser genérico, basado solo en los JSONs proporcionados, y renderizar perfectamente a alta resolución.
```

