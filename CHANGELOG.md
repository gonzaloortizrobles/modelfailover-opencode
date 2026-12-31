# Changelog

Todos los cambios notables en este proyecto serán documentados en este archivo.

## [1.0.0] - 2026-12-31

### Added
- Detección automática de errores HTTP (429, 503, 402)
- Cooldowns inteligentes por modelo y proveedor
- Red de seguridad anti-cuelgues
- Skill en lenguaje natural (`/failover` commands)
- Hot reload sin reiniciar OpenCode
- Soporte para 4 idiomas (ES, EN, PT, FR)
- Instalador automático con backups
- Configuración persistente con validación
- Documentación completa
- Tests E2E verificados

### Features
- `onRateLimit`: Salta ante errores 429
- `onQuota`: Salta ante cuota agotada o 402
- `onOverload`: Salta ante sobrecarga 5xx
- `onTimeout`: Salta ante timeouts (opcional)
- Cooldowns configurables por tipo de error
- Provider-wide cooldowns para límites de cuenta
- Anti-loop protection para reanudaciones automáticas

### Documentation
- README con ejemplos de uso
- Guía de instalación paso a paso
- Referencia completa de configuración
- Troubleshooting guide
- FAQ

## [Unreleased]

### Planned
- Métricas y estadísticas de uso
- Integración con Prometheus/Grafana
- Soporte para múltiples cadenas de respaldo
- Soporte para OpenCode 3.x

---

**Leyenda:**
- `Added` para nuevas features
- `Changed` para cambios en funcionalidad existente
- `Deprecated` para features que pronto se eliminarán
- `Removed` para features eliminadas
- `Fixed` para bug fixes
- `Security` para vulnerabilidades corregidas
