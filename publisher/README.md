# Publisher Local BIM (`publisher/`)

> **Estado:** Marcador reservado — Se implementará en los **Lotes 3 y 4** conforme al contrato maestro definido en [`../SPEC.md`](../SPEC.md).

## Alcance Reservado (Lotes 3 y 4)

Este directorio alojará la herramienta local en **Node.js 20+** encargada de convertir modelos BIM de Autodesk Revit (`.rvt` separados por vínculo/especialidad) en activos estáticos listos para `../viewer/`:

1. **Integración Autodesk Platform Services (APS):** Autenticación OAuth 2-legged, subida temporal a OSS y traducción mediante Model Derivative API.
2. **Optimización Móvil GLB + Draco:** Limpieza de escena y compresión de mallas con `@gltf-transform` para carga instantánea en celulares.
3. **Actualización Automática de Contratos:** Generación de `viewer/models/<id>/manifest.json`, registro en `viewer/models/catalog.json` y exportación del código QR en PNG de alta resolución para láminas arquitectónicas.

En los **Lotes 0 y 1**, toda la aplicación pública opera de forma 100% estática y autónoma desde `../viewer/`.
