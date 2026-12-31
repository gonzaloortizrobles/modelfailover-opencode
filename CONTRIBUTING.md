# Contribuir a Model Failover

¡Gracias por tu interés en contribuir! Este proyecto existe gracias a personas como tú.

## Cómo contribuir

### Reportar bugs

Antes de abrir un issue:

1. **Busca issues existentes** — puede que ya esté reportado
2. **Verifica la versión** — asegúrate de usar la última versión
3. **Reproduce el bug** — confirma que es reproducible
4. **Incluye detalles**:
   - Versión de OpenCode (`opencode --version`)
   - Sistema operativo
   - Logs relevantes
   - Pasos para reproducir

### Sugerir features

1. **Busca issues/discussions existentes**
2. **Explica el caso de uso** — ¿qué problema resuelve?
3. **Propón una solución** — cómo lo implementarías
4. **Considera alternativas** — ¿hay otras formas de resolverlo?

### Enviar pull requests

1. **Fork el repositorio**
2. **Crea una rama** para tu feature:
   ```bash
   git checkout -b feature/mi-feature
   ```
3. **Haz tus cambios**:
   - Sigue el estilo de código existente
   - Añade tests si es posible
   - Actualiza documentación si es necesario
4. **Commit con mensajes claros**:
   ```bash
   git commit -m "Add: soporte para métricas de uso"
   ```
5. **Push y abre un PR**:
   ```bash
   git push origin feature/mi-feature
   ```

## Estándares de código

### JavaScript/TypeScript

- Usa `const`/`let`, nunca `var`
- Nombres descriptivos en inglés
- Comenta solo lo complejo
- Maneja errores explícitamente

### Bash

- Usa `set -euo pipefail` al inicio
- Comenta secciones complejas
- Valida inputs del usuario
- Usa funciones para lógica reutilizable

### JSON

- Validación con `jq` antes de commitear
- Formato indentado con 2 espacios
- Claves en inglés

## Tests

Si añades una feature, incluye tests:

```bash
# Ejecutar tests
bash tests/run-tests.sh

# Tests específicos
bash tests/test-install.sh
bash tests/test-config.sh
```

## Documentación

- Actualiza README.md si cambias funcionalidad
- Añade ejemplos en `examples/`
- Mantén docs/ actualizado

## Código de conducta

- Sé respetuoso y constructivo
- Asume buena intención
- Acepta críticas constructivas
- Enfócate en lo mejor para la comunidad

## Questions?

Abre una [Discussion](https://github.com/TU_USUARIO/model-failover/discussions) o únete al [Discord de OpenCode](https://discord.gg/opencode).

¡Gracias por contribuir! 🎉
