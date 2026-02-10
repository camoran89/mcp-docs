# Instrucciones para generar la documentación del código y metadata.

## Instrucciones para Análisis de Métricas de Calidad
* Cuando se quiera realizar la evaluación delos atributos de calidad usa el prompt que hay en el archivo prompt_evaluacion_codigo_fuente.md
---
## Instrucciones para el uso de AGENTS en la generación de métricas de calidad

- Utiliza siempre el archivo `prompt_evaluacion_codigo_fuente.md` para analizar los atributos de calidad de este componente.
- Este archivo AGENTS.md debe completar y detallar la información específica del componente, siguiendo la plantilla sugerida. 
- Asegúrate de mantener los siguientes datos actualizados:
    - Nombre del componente, tipo, tecnología, versión
    - Rutas relevantes (código fuente, tests, configuración)
    - Herramientas y configuraciones de análisis estático, seguridad, dependencias y CI/CD
    - Información específica por atributo de calidad: experiencia de usuario (si aplica), resiliencia, desempeño, seguridad, observabilidad, testing, deployment
    - Archivos de configuración y convenciones principales del componente
    - Notas especiales, integraciones externas, dependencias críticas o configuraciones particulares

- Cada vez que cambies algo relevante en el componente, actualiza también este archivo antes de volver a ejecutar el análisis de atributos de calidad.

- Cuando copies este archivo/plandilla al componente, renómbralo a `AGENTS.md` y complétalo antes de lanzar el análisis.
- No dejes valores en blanco: todo campo sin información afecta la calidad del análisis generado.

- Si el componente es de tipo UI/Frontend, llena también la información de experiencia de usuario (framework UI, PWA, accesibilidad, responsive).

- Usa los mismos nombres y convenciones que vienen en la plantilla para asegurar el reconocimiento automático de metadatos y resultados por parte del pipeline de documentación.

- No modifiques la estructura principal de la plantilla a menos que el equipo de arquitectura lo indique.

---

