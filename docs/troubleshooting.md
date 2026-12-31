# Troubleshooting

## El plugin no se carga

### Verificar instalación

```bash
ls -lh ~/.config/opencode/plugins/model-failover.js
```

Si no existe, reinstala:

```bash
cd /tmp/model-failover
bash install.sh
```

### Verificar permisos

```bash
chmod +x ~/.config/opencode/plugins/model-failover.js
chmod -R u+w ~/.config/opencode/
```

### Ver logs de OpenCode

```bash
# Logs en tiempo real
tail -f ~/.local/state/opencode/logs/*.log

# O desde OpenCode
opencode logs --follow
```

### Forzar recarga

```
/failover reload
```

## Los cooldowns no se limpian

### Limpiar manualmente

```
/failover clear-cooldowns
```

### Verificar estado

```
/failover status
```

Debería mostrar:

```
✓ Plugin activo
Modelo actual: opencode/big-pickle
Cooldowns: 0
```

Si sigue mostrando cooldowns, reinicia OpenCode.

## El failover no funciona

### Verificar configuración

```bash
cat ~/.config/opencode/model-failover.json | jq .
```

Asegúrate de que:
- `"enabled": true`
- `"chain"` tiene al menos 2 modelos
- Los modelos en `chain` existen en tu configuración de OpenCode

### Verificar que los modelos existen

```bash
opencode models list
```

Los modelos en `chain` deben existir en esta lista.

### Probar manualmente

1. Fuerza un error (espera un 429 natural o simula uno)
2. Revisa los logs:
   ```bash
   tail -f ~/.local/state/opencode/logs/*.log | grep failover
   ```

Deberías ver:
```
[failover] Error detectado: 429
[failover] Modelo en cooldown: big-pickle (2 min)
[failover] Cambiando a: nemotron-3.5-lightning-free
[failover] Switch exitoso
```

## Errores comunes

### "Model not found"

El modelo en `chain` no existe. Verifica con:

```bash
opencode models list
```

Y ajusta `model-failover.json`.

### "Provider not configured"

El proveedor no está configurado en OpenCode. Verifica:

```bash
opencode providers list
```

### "Cooldown no expira"

Puede ser un bug de persistencia. Limpia:

```bash
rm ~/.local/state/opencode/model-failover-status.json
/failover reload
```

### "OpenCode se cuelga tras cambio de modelo"

Este es el caso que la red de seguridad anti-cuelgues soluciona. Verifica que:

- `maxResumesPerWindow` > 0
- `resumeWindowMs` > 0

## Performance

### El plugin consume mucha RAM

Verifica:

```bash
ps aux | grep opencode
```

Debería ser ~390-420 MB RSS. Si es mucho más:

1. Limpia cooldowns antiguos:
   ```
   /failover clear-cooldowns
   ```

2. Reinicia OpenCode

### El failover es lento

Ajusta `retryDelayMs` en la configuración:

```json
{
  "retryDelayMs": 500  // En vez de 1200
}
```

## Obtener ayuda

1. **Busca issues existentes**: [GitHub Issues](https://github.com/TU_USUARIO/model-failover/issues)
2. **Pregunta en Discussions**: [GitHub Discussions](https://github.com/TU_USUARIO/model-failover/discussions)
3. **Únete al Discord**: [OpenCode Discord](https://discord.gg/opencode) — Canal #plugins

## Reportar un bug

Incluye:

1. Versión de OpenCode: `opencode --version`
2. Sistema operativo
3. Logs relevantes
4. Configuración (`model-failover.json`)
5. Pasos para reproducir

Abre un issue: [Report Bug](https://github.com/TU_USUARIO/model-failover/issues/new?template=bug_report.md)
