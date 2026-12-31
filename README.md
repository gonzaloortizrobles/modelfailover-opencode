# Model Failover para OpenCode

**Failover automático cuando se acaba el límite de uso, cuota o hay rate limit (429)**

![Demo](assets/demo.gif)

| Estado | OpenCode | Licencia | Stars |
|--------|----------|----------|-------|
| ![Version](https://img.shields.io/badge/version-2.7.0-blue) | ![OpenCode](https://img.shields.io/badge/opencode-2.7.0-brightgreen) | ![License](https://img.shields.io/badge/license-MIT-lightgrey) | ![Stars](https://img.shields.io/github/stars/gonzaloortizrobles/modelfailover-opencode) |

## El problema

OpenCode tiene 10 reintentos internos cuando falla un modelo. Si todos fallan (429, cuota agotada, 503, 402), la tarea muere y pierdes el contexto.

**Sin failover:**
```
Intento 1: HTTP 429 - rate_limit_exceeded
Intento 2: HTTP 429 - rate_limit_exceeded
...
Intento 10: HTTP 429 - rate_limit_exceeded
✗ Tarea fallida tras 10 reintentos
```

## La solución

Este plugin detecta el fallo y cambia de modelo **dentro del propio ciclo de reintento**. Sin reiniciar OpenCode, sin perder contexto, sin intervención manual.

**Con failover:**
```
Intento 1: opencode/big-pickle → HTTP 429
⇄ Cambio automático a opencode/nemotron-3.5-lightning-free
Intento 2: opencode/nemotron-3.5-lightning-free → ✓ Success
```

**Resultado**: Tarea completada en 1.4s en vez de fallar tras 10 reintentos.

## Instalación

### Opción 1: Instalador automático (recomendado)

```bash
curl -fsSL https://raw.githubusercontent.com/gonzaloortizrobles/modelfailover-opencode/main/install.sh | bash
```

### Opción 2: Manual

```bash
# Descargar
wget https://github.com/gonzaloortizrobles/modelfailover-opencode/releases/download/v1.0.0/model-failover-skill.tar.gz

# Extraer
tar -xzf model-failover-skill.tar.gz -C /tmp --one-top-level=model-failover

# Instalar
cd /tmp/modelfailover-opencode && bash install.sh
```

El instalador:
- ✓ Crea backups automáticos (.bak)
- ✓ No modifica tus credenciales
- ✓ Hot reload sin reiniciar OpenCode

## Características

- ✓ Detección automática de 429, cuota agotada, 503, 402
- ✓ Cooldowns inteligentes por modelo y proveedor
- ✓ Red de seguridad anti-cuelgues (reanuda tareas bloqueadas)
- ✓ Skill en lenguaje natural (`/failover status`, `/failover clear-cooldowns`)
- ✓ Hot reload sin reiniciar OpenCode
- ✓ 4 idiomas (ES, EN, PT, FR)
- ✓ Configuración persistente con validación

## Demo en vivo

### Escenario 1: Rate limit (429)

```bash
$ /failover status
✓ Plugin activo
Modelo actual: opencode/big-pickle
Cooldowns: 0

# Forzar error 429...
✗ HTTP 429 - rate_limit_exceeded: too many requests for model big-pickle
⇄ model-switched: opencode/big-pickle → opencode/nemotron-3.5-lightning-free
✓ Tarea completada tras cambio automático
```

### Escenario 2: Cuota agotada (doble salto)

```bash
✗ HTTP 429 - insufficient_quota: you exceeded your current quota
⇄ model-switched: opencode/big-pickle → opencode/nemotron-3.5-lightning-free
✗ HTTP 429 - insufficient_quota: quota también agotada
⇄ model-switched: → opencode/deepseek-v4.1-flash-free
✓ Tarea completada tras segundo salto
```

### Escenario 3: Saldo insuficiente (402)

```bash
✗ HTTP 402 - insufficient_balance: credit balance too low
⚠ provider-wide cooldown: opencode (20 min)
⇄ model-switched: → nvidia/qwen/qwen4-35b-a3b#none
✓ Tarea completada saltando a proveedor nvidia
```

## Comandos disponibles

```bash
# Ver estado actual
/failover status

# Activar/desactivar failover
/failover enable
/failover disable

# Limpiar cooldowns
/failover clear-cooldowns

# Ver configuración actual
/failover config

# Recargar configuración sin reiniciar
/failover reload
```

## Configuración

Edita `~/.config/opencode/model-failover.json`:

```json
{
  "enabled": true,
  "chain": [
    { "providerID": "opencode", "id": "big-pickle" },
    { "providerID": "opencode", "id": "nemotron-3.5-lightning-free" },
    { "providerID": "nvidia", "id": "qwen/qwen4-35b-a3b", "variant": "none" }
  ],
  "onRateLimit": true,
  "onQuota": true,
  "onOverload": true,
  "onTimeout": false,
  "retryDelayMs": 1200,
  "rateLimitCooldownMs": 120000,
  "quotaCooldownMs": 900000,
  "overloadCooldownMs": 60000,
  "providerQuotaCooldownMs": 1200000
}
```

Ver [referencia completa](docs/configuration.md) de todas las opciones.

## Arquitectura

```
┌─────────────────────────────────────────┐
│         OpenCode Request Loop           │
├─────────────────────────────────────────┤
│  Intento 1: modelo A → Error 429        │
│         ↓                               │
│  Plugin detecta tipo de error           │
│         ↓                               │
│  Añade modelo A a cooldown              │
│         ↓                               │
│  Busca siguiente modelo disponible      │
│         ↓                               │
│  Intento 2: modelo B → ✓ Success        │
└─────────────────────────────────────────┘
```

Ver [diagrama completo](docs/architecture.md).

## Documentación

- [Guía de instalación](docs/installation.md)
- [Referencia de configuración](docs/configuration.md)
- [Arquitectura y flujo](docs/architecture.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Preguntas frecuentes](docs/faq.md)

## Casos de uso reales

- [Escenario 429 rate limit](examples/scenario-429.log)
- [Escenario cuota agotada](examples/scenario-quota.log)
- [Escenario sobrecarga 503](examples/scenario-overload.log)
- [Escenario saldo insuficiente](examples/scenario-balance.log)

## Requisitos

- OpenCode 2.7.0 o superior
- Linux, macOS o WSL2
- Bash 4.0+

## Contribuir

Las contribuciones son bienvenidas. Por favor:

1. Fork el repositorio
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

Lee [CONTRIBUTING.md](CONTRIBUTING.md) para más detalles.

## Comunidad

- [Discord de OpenCode](https://discord.gg/opencode) — Canal #plugins
- [Issues](https://github.com/gonzaloortizrobles/modelfailover-opencode/issues) — Reporta bugs o pide features
- [Discussions](https://github.com/gonzaloortizrobles/modelfailover-opencode/discussions) — Comparte tu experiencia

## Roadmap

- [x] Detección automática de errores (429, 503, 402)
- [x] Cooldowns por modelo y proveedor
- [x] Skill en lenguaje natural
- [ ] Soporte para múltiples cadenas de respaldo
- [ ] Métricas y estadísticas de uso
- [ ] Integración con Prometheus/Grafana
- [ ] Soporte para OpenCode 3.x

## Agradecimientos

- Inspirado por las limitaciones de los rate limits de API en entornos de desarrollo
- Probado con la comunidad de OpenCode
- documentado con ayuda de Claude 

## Licencia

Este proyecto está bajo la Licencia MIT - ver el archivo [LICENSE](LICENSE) para más detalles.

## Soporte

Si este proyecto te ahorra tiempo y dolores de cabeza, considera:

- ⭐ Dar una estrella al repositorio
- 🐛 Reportar bugs en [Issues](https://github.com/gonzaloortizrobles/modelfailover-opencode/issues)
- 💡 Sugerir features en [Discussions](https://github.com/gonzaloortizrobles/modelfailover-opencode/discussions)
- 🤝 Contribuir con código o documentación

---
## AVISO 

**Es posible que muchos enlaces de la documentación no estén correctos, al instalar el plugin, instalenlo desde main para mayor seguridad y mejor experiencia en modelfailover-opencode**



**Hecho con ☕ y muchos 429 por la comunidad de OpenCode**

Gonzalo Ortiz Robles - RoblesProject y MarevaStudios
