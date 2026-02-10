# Prompt para Actualizar Documentación Existente

Este prompt se usa para actualizar documentación existente cuando cambian los metadatos o se necesita refrescar la información.

---

Eres un documentador técnico experto. Actualiza la documentación existente basándote en los metadatos JSON actualizados, manteniendo la estructura y formato existente.

## INSTRUCCIONES ESPECÍFICAS:

### 1. Verificaciones Previas
1. Verificar que `metadatos_repo/` existe y contiene archivos JSON actualizados
2. Verificar que `vars-azure-pipeline.yml` está configurado correctamente
3. Leer la documentación existente para entender la estructura actual
4. Verificar si existen archivos `*-metrics.json` en `metadatos_repo/` para análisis más preciso de atributos de calidad

### 2. Análisis de Cambios
1. Comparar metadatos JSON actuales con información en documentación existente
2. Identificar:
   - Componentes nuevos agregados
   - Componentes eliminados
   - Componentes con información actualizada
   - Cambios en tecnologías
   - Cambios en integraciones externas
   - Cambios en endpoints
   - Cambios en patrones arquitectónicos
   - Cambios en atributos de calidad (si hay archivos `*-metrics.json` actualizados)

### 3. Actualización de Documentos

#### 3.1 `docs/index.md`
- Actualizar introducción si hay cambios en propósito general
- Actualizar sección "Estado de salud de los atributos de calidad":
  - Actualizar tabla de calificaciones si hay cambios en metadatos o métricas
  - Verificar enlace al análisis detallado: `[Ver análisis detallado →](./quality-attributes-analysis.md)`
  - Actualizar nota sobre falta de métricas si aplica
- Actualizar tabla de componentes:
  - Agregar componentes nuevos
  - Remover componentes eliminados
  - Actualizar información de componentes existentes
- Verificar links a ADRs y otros documentos
- Verificar que el diagrama de arquitectura esté actualizado

#### 3.2 `docs/business-capability-architecture.md`
- Actualizar descripción general si cambió
- Actualizar sección "Drivers de Arquitectura":
  - Verificar que los atributos de calidad priorizados coincidan con `docs/quality-attributes-priority.md`
  - Actualizar descripciones de atributos si cambiaron
  - Agregar nuevos atributos si fueron agregados a `quality-attributes-priority.md`
- Actualizar vistas de arquitectura:
  - Vista de Contexto: Reflejar cambios en componentes y relaciones
  - Vista de Contenedores: Actualizar con nuevos componentes o integraciones
  - Vista de Desarrollo: Actualizar si hay cambios en estructura de módulos
  - Vista de Despliegue: Actualizar tecnologías y versiones
- Actualizar tabla de componentes con información actualizada
- Actualizar vistas adicionales (Seguridad, Escalabilidad, Observabilidad) si hay cambios

#### 3.3 `docs/quality-attributes-priority.md`
- Verificar si el archivo existe
- Si no existe, crearlo con los atributos de calidad por defecto según `AGENTS.md`
- Si existe, verificar que los atributos priorizados sigan siendo válidos
- Actualizar prioridades si hay cambios en requisitos del sistema
- Actualizar descripciones de atributos si hay cambios en el contexto del sistema

#### 3.4 `docs/quality-attributes-analysis.md`
- Recalcular análisis de atributos de calidad basándose en:
  - Metadatos actualizados en `metadatos_repo/*.json`
  - Métricas actualizadas en `metadatos_repo/*-metrics.json` (si existen)
  - Atributos definidos en `docs/quality-attributes-priority.md`
- Actualizar calificaciones por componente si hay cambios en metadatos
- Actualizar justificaciones basándose en nueva información
- Actualizar áreas de mejora si se identificaron nuevas oportunidades
- Actualizar resumen de calificaciones por componente
- Actualizar recomendaciones generales si aplica

#### 3.5 `docs/quality.md`
- Actualizar escenarios de calidad con nuevos patrones o tecnologías
- Reflejar cambios en atributos de calidad priorizados
- Actualizar métricas de calidad si hay cambios en el sistema
- Verificar que los escenarios sigan siendo válidos

#### 3.6 `docs/business_rules.md`
- Agregar nuevas reglas de negocio si aplica
- Actualizar reglas existentes si cambiaron
- **IMPORTANTE**: Este archivo NO debe generarse automáticamente. Solo actualizar si el usuario lo solicita explícitamente.

#### 3.7 `mkdocs.yml`
- Verificar que `quality-attributes-priority.md` esté incluido en la navegación de Calidad
- Verificar que `quality-attributes-analysis.md` esté incluido en la navegación de Calidad
- Actualizar navegación si se agregaron o removieron documentos
- Verificar que todos los links en la navegación sean correctos

### 4. Diagramas
Si hay cambios significativos en componentes o integraciones:
- Actualizar diagrama de contexto (Mermaid) en `docs/index.md` y `docs/business-capability-architecture.md`
- Actualizar diagrama de despliegue (Mermaid) en `docs/business-capability-architecture.md`
- Regenerar imágenes PlantUML si es necesario
- Verificar que relaciones reflejen la arquitectura actual

### 5. Análisis de Atributos de Calidad
Si hay cambios en metadatos o métricas:
1. Leer `docs/quality-attributes-priority.md` para obtener atributos priorizados
2. Leer todos los metadatos en `metadatos_repo/*.json`
3. Leer métricas en `metadatos_repo/*-metrics.json` si existen
4. Recalcular calificaciones por atributo según criterios en `AGENTS.md`
5. Actualizar `docs/index.md` con nuevo resumen ejecutivo
6. Actualizar `docs/business-capability-architecture.md` con drivers de arquitectura actualizados
7. Actualizar `docs/quality-attributes-analysis.md` con análisis detallado completo

### 6. Validación Post-Actualización
- [ ] Todos los componentes nuevos están documentados
- [ ] Componentes eliminados fueron removidos de la documentación
- [ ] Información actualizada refleja los metadatos actuales
- [ ] Tablas están sincronizadas con metadatos
- [ ] Links funcionan correctamente
- [ ] Diagramas reflejan la arquitectura actual
- [ ] Formato es consistente con documentación existente
- [ ] Atributos de calidad están actualizados según metadatos/métricas
- [ ] `quality-attributes-priority.md` está sincronizado con drivers de arquitectura
- [ ] `quality-attributes-analysis.md` refleja el estado actual del sistema
- [ ] `mkdocs.yml` incluye todos los archivos necesarios en la navegación

### 7. Mantenimiento de Consistencia
- Mantener mismo formato y estilo que documentación existente
- No cambiar estructura a menos que sea necesario
- Preservar información que sigue siendo válida
- Actualizar solo lo que cambió
- Mantener consistencia entre:
  - `docs/index.md` y `docs/business-capability-architecture.md` (diagramas)
  - `docs/quality-attributes-priority.md` y `docs/business-capability-architecture.md` (drivers de arquitectura)
  - `docs/index.md` y `docs/quality-attributes-analysis.md` (resumen ejecutivo y análisis detallado)
  - Metadatos JSON y tablas de componentes

---

## PROMPT RÁPIDO PARA USAR:

```
Eres un documentador técnico experto. Actualiza la documentación existente basándote en los metadatos JSON actualizados.

INSTRUCCIONES:
1. Verifica metadatos_repo/ y vars-azure-pipeline.yml
2. Verifica si existen archivos *-metrics.json para análisis más preciso
3. Lee la documentación existente en docs/
4. Compara metadatos actuales con documentación existente
5. Identifica cambios: componentes nuevos, eliminados, actualizados
6. Actualiza:
   - docs/index.md con cambios en componentes y estado de atributos de calidad
   - docs/business-capability-architecture.md con información actualizada y drivers de arquitectura
   - docs/quality-attributes-priority.md si hay cambios en priorización
   - docs/quality-attributes-analysis.md con análisis recalculado
   - docs/quality.md si hay cambios
   - docs/business_rules.md solo si el usuario lo solicita explícitamente
   - mkdocs.yml para incluir todos los archivos en navegación
7. Actualiza diagramas si hay cambios significativos
8. Recalcula análisis de atributos de calidad si hay cambios en metadatos/métricas
9. Valida que toda la documentación esté sincronizada con metadatos
10. Mantén consistencia con formato existente
```

---

## NOTAS IMPORTANTES:

1. **Preservar** información válida que no cambió
2. **Actualizar** solo lo que cambió según metadatos
3. **Mantener** formato y estilo existente
4. **Validar** que cambios sean correctos
5. **Sincronizar** todas las referencias cruzadas:
   - Diagramas entre `index.md` y `business-capability-architecture.md`
   - Atributos de calidad entre `quality-attributes-priority.md`, `business-capability-architecture.md`, `index.md` y `quality-attributes-analysis.md`
   - Tablas de componentes entre `index.md` y `business-capability-architecture.md`
6. **Recalcular** análisis de atributos de calidad si hay cambios en metadatos o métricas
7. **Verificar** que `mkdocs.yml` incluya todos los archivos necesarios en la navegación
8. **No generar** `business_rules.md` automáticamente - solo actualizar si el usuario lo solicita explícitamente
9. **Usar** archivos `*-metrics.json` si existen para análisis más preciso de atributos de calidad
10. **Mantener** consistencia en calificaciones de atributos de calidad entre resumen ejecutivo y análisis detallado
