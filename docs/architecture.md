# Arquitectura y Flujo

## Visión general

Model Failover intercepta los errores de OpenCode y cambia de modelo automáticamente dentro del ciclo de reintento nativo.

```
┌─────────────────────────────────────────────────────────────┐
│                    OpenCode Request Loop                    │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. Usuario envía prompt                                    │
│         ↓                                                   │
│  2. OpenCode intenta con modelo actual                      │
│         ↓                                                   │
│  3. ¿Error? ──────────────┐                                │
│         │                 │                                │
│         SÍ                NO                                │
│         │                 │                                │
│         ↓                 ↓                                │
│  4. Plugin detecta    5. Retornar respuesta                │
│     tipo de error                                        │
│         ↓                                                   │
│  6. Añadir modelo a cooldown                               │
│         ↓                                                   │
│  7. Buscar siguiente modelo disponible                     │
│         ↓                                                   │
│  8. Reintentar con nuevo modelo ──┐                       │
│         │                         │                       │
│         └─────────────────────────┘                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Flujo de decisión

```
Error detectado
    ↓
¿Tipo de error?
    ├─ 429 Rate Limit ──→ Cooldown modelo (2 min) ──→ Siguiente modelo
    ├─ 402/Quota ──────→ Cooldown modelo (15 min) ──→ Siguiente modelo
    ├─ 5xx Overload ───→ Cooldown modelo (1 min) ───→ Siguiente modelo
    └─ Timeout ─────────→ Cooldown modelo (según config) ──→ Siguiente modelo
    ↓
¿Todos los modelos en cooldown?
    ├─ SÍ ──→ Saltar proveedor completo (20 min) ──→ Proveedor siguiente
    └─ NO ──→ Usar siguiente modelo disponible
    ↓
¿Modelo disponible?
    ├─ SÍ ──→ Reintentar con nuevo modelo
    └─ NO ──→ Esperar próximo cooldown o fallar
```

## Componentes

### 1. Plugin (`model-failover.js`)

- Interceptor de errores HTTP
- Gestor de cooldowns (en memoria + JSON persistente)
- Lógica de selección de modelo
- Red de seguridad anti-cuelgues
- Skill en lenguaje natural

### 2. Configuración (`model-failover.json`)

- Cadena de modelos de respaldo
- Tiempos de cooldown configurables
- Flags para activar/desactivar detección

### 3. Estado persistente

- `~/.local/state/opencode/model-failover-status.json`
  - Cooldowns activos
  - Historial de switches recientes
  - Métricas de uso

## Casos especiales

### Doble salto (cuota agotada en múltiples modelos)

```
Modelo A → 429 insufficient_quota
    ↓ (cooldown 15 min)
Modelo B → 429 insufficient_quota
    ↓ (cooldown 15 min)
Modelo C → ✓ Success
```

### Provider-wide cooldown (saldo insuficiente)

```
Modelo A (opencode) → 402 insufficient_balance
    ↓
Proveedor "opencode" completo en cooldown (20 min)
    ↓
Saltar a proveedor "nvidia"
    ↓
Modelo X (nvidia) → ✓ Success
```

### Red de seguridad anti-cuelgues

Si OpenCode agota sus 10 reintentos internos sin éxito:

```
10 reintentos fallidos
    ↓
Plugin detecta "session failed"
    ↓
Busca modelo sano (sin cooldowns)
    ↓
Reanuda la tarea automáticamente
    ↓
Máximo 8 reanudaciones cada 5 minutos (anti-loop)
```

## Performance

- **Overhead**: ~1-2ms por request (despreciable)
- **Memoria**: ~5MB RSS adicional
- **CPU**: Despreciable (<1% en idle)

## Seguridad

- No modifica credenciales
- No envía datos a terceros
- Solo lectura/escritura en `~/.config/opencode/`
- Backups automáticos antes de instalar

## Escalabilidad

- Soporta cadenas de hasta 50 modelos
- Cooldowns se limpian automáticamente al expirar
- Estado persistente sobrevive reinicios de OpenCode
