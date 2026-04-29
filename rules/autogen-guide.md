# Guía para generar la base de la documentación usando un agente.

> ⚠️ **ADVERTENCIA IMPORTANTE - LEE ANTES DE COMENZAR**
> 
> Esta herramienta es **EXPERIMENTAL** y genera una **documentación inicial** para facilitar el trabajo del equipo. 
> 
> **REQUISITOS OBLIGATORIOS:**
> - ✅ **Toda la documentación generada DEBE ser revisada y validada** por el arquitecto o líder técnico del proyecto
> - ✅ **La responsabilidad de la veracidad de la información es del equipo**, no del agente
> - ✅ **Se deben completar manualmente** los aspectos no técnicos que el agente no puede generar:
>   - El **"por qué"** de las decisiones de arquitectura y diseño
>   - Las **reglas de negocio** específicas del dominio
>   - El contexto y justificación de las decisiones técnicas
> 
> Esta herramienta **NO reemplaza** el análisis, validación y completitud que debe realizar el equipo técnico. Su propósito es **acelerar** la creación de documentación inicial, pero la **calidad y precisión final es responsabilidad del equipo**.

---

Esta guía describe el proceso paso a paso para generar la documentación completa de una solución o capacidad de negocio utilizando agentes de IA. El proceso incluye la generación de documentación técnica para cada componente individual y la compilación de toda la documentación en un sitio unificado.

**Flujo general:**
1. Preparar el entorno de trabajo
2. Generar documentación en cada componente
3. Consolidar archivos de metadata
4. Generar documentación completa de la solución
5. Probar localmente
6. Publicar en Knowledge Center

---

## 1. Preparar el workspace
1. Descargar los repositorios de los componentes que hacen parte del producto o capacidad a documentar.
2. Realizar un fork de este proyecto de documentación como lo muestra el archivo [`README.md`](/README.md)
3. Crear un workspace en vscode o cursor con todos los componentes de la solución incluída la documentación. Esto es para mayor facilidad de trabajo.

## 2. Generación documentación en cada componente

En cada componente se debe ejecutar **manualmente** el prompt que está en el archivo [`promtp-generación-doc-componente.md`](/doc-autogen-resources/referencia-metadata/promtp-generación-doc-componente.md). Este proceso debe repetirse para cada componente de la solución.

En la línea 52 del archivo `promtp-generación-doc-componente.md` se hace referencia a cuál es la guía para generar la metadata. Es importante que especifiques el nombre del proyecto de documentación para que el prompt sepa de dónde tomar la guía.

El prompt `promtp-generación-doc-componente.md` guía al agente para generar automáticamente la documentación técnica de un componente de software. Además de obtener información estructurada como descripción, tecnologías y dependencias, también se generan los docstrings en el código fuente, por lo que se modifican todos los archivos del proyecto durante la ejecución.


A continuación se muestra un ejemplo de la estructura típica de una carpeta `docs` generada automáticamente para la documentación de un componente. Este esquema es una guía general para organizar y entender el contenido de cada carpeta y archivo:

```
docs/
├── metadata/
│   └── nombre-componente.json
├── diagrams/
│   ├── diagramas.md
├── guides/
│   ├── installation.md
│   └── recetas.md
├── api/
│   ├── openapi.yaml
└── README.md
```

**Descripción breve de la estructura:**

- **metadata/**: Carpeta que contiene archivos de metadata en formato JSON, como `metadata.json`, el cual almacena información esencial sobre el componente (nombre, descripción, tecnologías, dependencias, etc.) y sirve como base para la documentación técnica.
- **diagrams/**: Incluye representaciones visuales relevantes del componente, por ejemplo diagramas de arquitectura o de flujo de datos que ayudan a comprender el diseño y las relaciones internas y externas.
- **guides/**: Aquí se encuentran guías prácticas como instrucciones de instalación (`installation.md`) y uso (`usage.md`) para usuarios y desarrolladores.
- **api/**: Contiene la documentación de referencia de APIs del componente, detallando los endpoints, métodos, parámetros y ejemplos para facilitar la integración y el consumo de servicios.


Esta organización ayuda a estructurar y mantener la documentación técnica de cualquier componente para que luego pueda ser compilada en el sitio de documentación.

---

## 3. Copiar archivos de metadata

Una vez que hayas generado la documentación de todos los componentes (paso 2), debes copiar los archivos de metadata generados en cada componente.

### Pasos a seguir:

1. **Localizar los archivos de metadata:**
   - En cada componente, los archivos de metadata se encuentran en: `docs/metadata/{nombre-componente}.json`
   - Ejemplo: `docs/metadata/predrive-checklist-api.json`

2. **Copiar a `metadatos_repo/`:**
   - Copia cada archivo `{nombre-componente}.json` desde `docs/metadata/` de cada componente
   - Pégalos en la carpeta `metadatos_repo/` en la raíz del proyecto de documentación
   - Asegúrate de que cada archivo tenga un nombre único y descriptivo

3. **Validar estructura de los archivos JSON:**
   - Verifica que cada archivo JSON sea válido (puedes usar un validador JSON)
   - Confirma que contengan los campos mínimos requeridos:
     - `nombre_componente`
     - `tipo_componente`
     - `responsabilidad_primaria`
     - `tecnologias_clave`
     - `patrones_arquitectonicos_usados`
     - `configuraciones_externas`

4. **Verificar completitud:**
   - Asegúrate de haber copiado los archivos de metadata de **todos** los componentes de la solución
   - Estos archivos son esenciales para que el agente pueda generar la documentación completa de la solución

**Importante:** Sin los archivos de metadata en `metadatos_repo/`, el agente no podrá generar la documentación completa de la solución.

---

## 4. Generar documentación

**ANTES de solicitar al agente que genere la documentación**, verifica lo siguiente:

### Verificación de archivos de metadata

1. **Verificar existencia de la carpeta `metadatos_repo/`:**
   - La carpeta `metadatos_repo/` debe existir en la raíz del proyecto de documentación
   - Si no existe, créala manualmente o el agente la creará automáticamente cuando sea necesario
   - Ubicación: `./metadatos_repo/` (raíz del proyecto)

2. **Verificar que existan archivos JSON de metadata:**
   - Debe haber al menos un archivo JSON en `metadatos_repo/` por cada componente de la solución
   - Formato esperado: `{nombre-componente}.json`
   - Ejemplo: `predrive-checklist-api.json`, `predrive-checklist-pwa.json`
   - Si la carpeta está vacía o no contiene archivos JSON, **NO** procedas con la generación de documentación
   - Vuelve al paso 3 para copiar los archivos de metadata de cada componente

3. **Importancia de esta verificación:**
   - Los archivos de metadata son esenciales para generar diagramas de arquitectura
   - Permiten crear tablas de componentes
   - Documentan integraciones externas
   - Identifican tecnologías y responsabilidades

**Nota:** Si no se cumplen estos requisitos, el agente te solicitará que completes el paso 3 antes de continuar.

### Generar la documentación

El archivo de directivas [`AGENTS.md`](/AGENTS.md) contiene los prompts necesarios para que el agente genere la documentación completa de la solución, compilándola de acuerdo a la guía establecida.

Para usarlo, simplemente ubícate en el proyecto de documentación y pide al agente que genere la documentación de la solución. El agente seguirá únicamente las reglas y guías definidas en el archivo `AGENTS.md`.

Si tienes definida la priorización de los atributos de calidad del proyecto, es recomendable que los registres en el archivo [`quality-attributes-priority.md`](/docs/quality-attributes-priority.md). 

**⚠️ Importante:** Esta funcionalidad es **experimental** y busca calificar los atributos de calidad en base a la información generada por cada componente. **NO reemplaza** el análisis detallado que debe realizar el arquitecto. Las calificaciones generadas deben ser **revisadas y validadas** por el equipo técnico.

---

## 5. Probar la documentación generada

Una vez que toda la documentación haya sido generada según los pasos anteriores, es recomendable validar que el sitio de documentación funcione correctamente y que los diagramas y enlaces estén operativos.

Para ello, pídele a la IA que genere el sitio final a partir de la documentación creada usando mkdocs.

Solicita explícitamente que se construya y despliegue el sitio **localmente** (o en un entorno de previsualización) y revisa lo siguiente:

- Que todos los archivos importantes aparecen (README, metadata, guías, diagramas y API docs).
- Que los diagramas se muestran adecuadamente y no presentan errores de renderizado.
- Que los enlaces internos entre páginas y secciones funcionan correctamente.
- Que cualquier contenido estructurado (tablas, listas, bloques de código) está bien formateado.

Este paso te permitirá comprobar visualmente la calidad y completitud de la documentación antes de publicarla oficialmente.

**Nota:** Esta prueba se realiza localmente y no requiere configuración del pipeline de publicación.

---

## 6. Publicar la documentación

**ANTES de publicar la documentación**, verifica la configuración del pipeline de publicación:

### Verificación de `pipeline/vars-azure-pipeline.yml`

1. **Verificar existencia del archivo:**
   - El archivo debe existir en `pipeline/vars-azure-pipeline.yml`
   - Si no existe, créalo con la estructura base según el [`README.md`](/README.md)

2. **Verificar campos requeridos:**
   - `ProjectName`: REQUERIDO - Formato sugerido: `knowledge-{capacity}-{projectname}`
   - `SiteName`: REQUERIDO - Formato sugerido: `kcs-{capacity}-{projectname}`
   - `Storage`: Debe ser `knowledgecentersatrack` (valor por defecto)
   - `AzureSubscription`: Debe ser `knowledge-center` (valor por defecto)

3. **Importancia de estos campos:**
   - Son necesarios para configurar el pipeline de publicación
   - Generan la URL de publicación en Knowledge Center
   - Formato de URL: `https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/`

**Nota:** Si alguno de estos requisitos no se cumple, el agente te solicitará la información faltante antes de continuar con la publicación.

4. **Verificar `pipeline/deployment.yml`:**
   - El archivo debe existir en `pipeline/deployment.yml`
   - El stage Build debe usar `pool: { name: Azure Pipelines, vmImage: 'ubuntu-latest' }`
   - Si el `mkdocs.yml` está en un subdirectorio, usar `mkdocs build -f {subdir}/mkdocs.yml`
   - Instalar pip con `sudo apt-get install -y python3-pip` antes de usarlo (el agente ubuntu-latest no lo tiene disponible como módulo)
   - El `targetPath` del artefacto debe apuntar a `$(System.DefaultWorkingDirectory)/{subdir}/site`

### Publicar el sitio

Una vez verificada la configuración del pipeline, tienes **dos opciones** para publicar la documentación:

#### Opción 1: Publicación Directa (Recomendada para pruebas rápidas)

El agente te preguntará automáticamente si deseas publicar después de generar la documentación:

```
¿Deseas publicar la documentación al Knowledge Center ahora? (sí/no)
```

**Requisitos:**
- Variable de entorno `AZURE_STORAGE_CONNECTION_STRING` configurada
- Acceso a la cuenta de almacenamiento `knowledgecentersatrack`

**Ventajas:**
- Publicación inmediata (segundos)
- No requiere configurar Azure DevOps
- Ideal para revisiones rápidas

**Limitaciones:**
- Requiere credenciales de Azure localmente
- No hay historial de deployment en Azure DevOps

#### Opción 2: Pipeline de Azure DevOps (Recomendada para producción)

1. **Ejecutar el pipeline de publicación:**
   - El pipeline se ejecutará automáticamente cuando hagas push a la rama principal (o según la configuración de tu pipeline)
   - O ejecuta el pipeline manualmente desde Azure DevOps

2. **Verificar la publicación:**
   - Una vez completado el pipeline, verifica que el sitio esté disponible en la URL generada
   - Formato de URL: `https://knowledgecentersatrack.z20.web.core.windows.net/{SiteName}/`

3. **Validar el sitio publicado:**
   - Revisa que todos los enlaces funcionen correctamente
   - Verifica que los diagramas se rendericen adecuadamente
   - Confirma que el contenido se muestre correctamente

**Ventajas:**
- Control de versiones
- Historial de deployments
- No requiere credenciales locales
- Integración con proceso CI/CD

---

## Resumen y checklist

### Checklist de verificación

Antes de considerar completado el proceso, verifica que se hayan cumplido todos los pasos:

- [ ] **Paso 1:** Workspace preparado con todos los componentes y el proyecto de documentación
- [ ] **Paso 2:** Documentación generada para cada componente individual
- [ ] **Paso 3:** Archivos de metadata copiados a `metadatos_repo/` y validados
- [ ] **Paso 4:** Documentación completa de la solución generada
- [ ] **Paso 5:** Sitio probado localmente y sin errores
- [ ] **Paso 6:** Pipeline configurado y sitio publicado (si aplica)

### Archivos y carpetas importantes

- `metadatos_repo/`: Contiene los archivos JSON de metadata de cada componente
- `docs/`: Contiene toda la documentación generada de la solución
- `pipeline/vars-azure-pipeline.yml`: Configuración del pipeline de publicación
- `AGENTS.md`: Directivas para el agente de generación de documentación
- `docs/quality-attributes-priority.md`: Priorización de atributos de calidad (opcional)

### Recursos adicionales

- [`README.md`](/README.md): Instrucciones generales del proyecto
- [`AGENTS.md`](/AGENTS.md): Directivas completas para el agente
- [`promtp-generación-doc-componente.md`](/doc-autogen-resources/referencia-metadata/promtp-generación-doc-componente.md): Prompt para documentar componentes individuales

---

## ⚠️ Responsabilidades y limitaciones

### Responsabilidades del equipo

1. **Validación técnica:**
   - Revisar y validar toda la documentación generada
   - Verificar que la información técnica sea precisa y actualizada
   - Confirmar que los diagramas y arquitectura reflejen la realidad del sistema

2. **Completar información faltante:**
   - **Reglas de negocio:** Documentar manualmente las reglas de negocio específicas del dominio
   - **Justificaciones:** Agregar el "por qué" de las decisiones de arquitectura y diseño
   - **Contexto:** Incluir el contexto organizacional y de negocio que justifica las decisiones técnicas
   - **Decisiones de arquitectura:** Completar los ADRs (Architecture Decision Records) con las razones de negocio

3. **Mantenimiento:**
   - Mantener la documentación actualizada cuando cambie el código
   - Revisar periódicamente la precisión de la información
   - Actualizar diagramas cuando cambie la arquitectura

### Limitaciones de la herramienta

- **No genera reglas de negocio:** El agente no puede inferir reglas de negocio desde el código
- **No explica el "por qué":** Solo documenta el "qué" y el "cómo", no las razones de negocio
- **Requiere validación humana:** Toda la información generada debe ser revisada por expertos
- **Puede tener imprecisiones:** La información generada puede contener errores o información desactualizada

### Aspectos que DEBEN completarse manualmente

1. **Archivo `docs/business_rules.md`:**
   - Este archivo **NO se genera automáticamente**
   - Debe ser completado por el equipo de negocio o arquitectos
   - Debe contener las reglas de negocio específicas del dominio

2. **Decisiones de Arquitectura (ADRs):**
   - Completar los ADRs con las razones de negocio y contexto
   - Explicar el "por qué" de cada decisión técnica
   - Incluir alternativas consideradas y razones de rechazo

3. **Contexto de negocio:**
   - Agregar información sobre cómo la solución soporta procesos organizacionales
   - Documentar drivers de negocio que influyen en las decisiones técnicas
   - Incluir métricas de negocio y objetivos

---

**Nota final:** Si encuentras problemas durante el proceso, verifica que hayas completado todos los pasos anteriores antes de continuar. El agente te guiará si falta información o configuración necesaria. **Recuerda: esta es una herramienta de apoyo, no un reemplazo del análisis y validación humana.**
