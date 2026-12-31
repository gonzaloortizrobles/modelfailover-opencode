# Preguntas Frecuentes

## General

### ¿Qué es Model Failover?

Un plugin para OpenCode que cambia automáticamente de modelo cuando se acaba el límite de uso, cuota, o hay rate limit (429). Evita que las tareas fallen tras 10 reintentos.

### ¿Necesito reiniciar OpenCode?

No. El plugin se carga en caliente (hot reload). Tu servicio y sesiones siguen abiertos.

### ¿Funciona con OpenCode 2.6.0?

No. Requiere OpenCode 2.7.0 o superior por cambios en la API de plugins.

### ¿Es seguro?

Sí. El plugin:
- No modifica tus credenciales
- No envía datos a terceros
- Solo lectura/escritura en `~/.config/opencode/`
- Crea backups automáticos antes de instalar

## Configuración

### ¿Puedo usar solo modelos de OpenCode?

Sí. Edita `chain` en `model-failover.json` y deja solo modelos de `"providerID": "opencode"`.

### ¿Puedo mezclar OpenCode y NVIDIA?

Sí. La cadena puede incluir cualquier combinación de proveedores configurados en OpenCode.

### ¿Cómo sé qué modelos tengo disponibles?

```bash
opencode models list
```

### ¿Puedo cambiar los tiempos de cooldown?

Sí. Edita `model-failover.json`:

```json
{
  "rateLimitCooldownMs": 30000,  // 30 segundos en vez de 2 minutos
  "quotaCooldownMs": 300000      // 5 minutos en vez de 15
}
```

### ¿Qué pasa si todos los modelos están en cooldown?

El plugin pausa el proveedor completo (20 minutos por defecto) y salta al siguiente proveedor en la cadena.

## Uso

### ¿Cómo sé si el plugin está activo?

```
/failover status
```

### ¿Cómo desactivarlo temporalmente?

```
/failover disable
```

Para reactivar:

```
/failover enable
```

### ¿Puedo limpiar los cooldowns manualmente?

```
/failover clear-cooldowns
```

### ¿Cómo veo la configuración actual?

```
/failover config
```

## Troubleshooting

### El plugin no se carga

1. Verifica instalación: `ls ~/.config/opencode/plugins/model-failover.js`
2. Reinicia OpenCode
3. Ejecuta `/failover reload`

### Los cooldowns no se limpian

```
/failover clear-cooldowns
```

Si persiste, reinicia OpenCode.

### El failover no funciona

1. Verifica configuración: `cat ~/.config/opencode/model-failover.json | jq .`
2. Verifica que los modelos existen: `opencode models list`
3. Revisa logs: `tail -f ~/.local/state/opencode/logs/*.log | grep failover`

## Rendimiento

### ¿Cuánta RAM consume?

~5MB RSS adicional. Despreciable.

### ¿Afecta la velocidad?

No. El overhead es ~1-2ms por request.

### ¿Puede procesar múltiples requests en paralelo?

Sí. El plugin es thread-safe y maneja concurrencia correctamente.

## Comunidad

### ¿Cómo reporto un bug?

Abre un issue: [GitHub Issues](https://github.com/TU_USUARIO/model-failover/issues)

### ¿Cómo sugiero una feature?

Abre una discussion: [GitHub Discussions](https://github.com/TU_USUARIO/model-failover/discussions)

### ¿Dónde pido ayuda?

- [GitHub Discussions](https://github.com/TU_USUARIO/model-failover/discussions)
- [OpenCode Discord](https://discord.gg/opencode) — Canal #plugins

### ¿Cómo contribuyo?

Lee [CONTRIBUTING.md](../CONTRIBUTING.md) y envía un PR.

## Licencia

### ¿Puedo usar esto en proyectos comerciales?

Sí. Licencia MIT — úsalo como quieras.

### ¿Debo atribuir el código?

No es obligatorio, pero se agradece. Incluye el LICENSE original.

### ¿Puedo vender este plugin?

No directamente (viola la licencia MIT del proyecto original), pero puedes usarlo como parte de un proyecto más grande.

## Roadmap

### ¿Habrá soporte para OpenCode 3.x?

Sí, está en el roadmap. Se adaptará cuando salga la versión estable.

### ¿Habrá métricas y estadísticas?

Sí, en la v1.1.0. Incluirá:
- Total de switches
- Tiempo medio de failover
- Modelos más usados como respaldo

### ¿Habrá integración con Prometheus/Grafana?

Sí, está en el roadmap. Exportará métricas en formato Prometheus.

## Más preguntas

¿No encuentras tu pregunta? Abre una [Discussion](https://github.com/TU_USUARIO/model-failover/discussions) o únete al [Discord](https://discord.gg/opencode).
