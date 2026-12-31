# Referencia de Configuración

La configuración se encuentra en `~/.config/opencode/model-failover.json`.

## Estructura completa

```json
{
  "enabled": true,
  "chain": [...],
  "onRateLimit": true,
  "onQuota": true,
  "onOverload": true,
  "onTimeout": false,
  "retryDelayMs": 1200,
  "rateLimitCooldownMs": 120000,
  "quotaCooldownMs": 900000,
  "overloadCooldownMs": 60000,
  "providerQuotaCooldownMs": 1200000,
  "sessionFailedTtlMs": 600000,
  "maxResumesPerWindow": 8,
  "resumeWindowMs": 300000
}
```

## Claves de configuración

### `enabled` (boolean)
Interruptor general del failover. Si es `false`, el plugin no interviene.

**Default**: `true`

---

### `chain` (array)
Lista ordenada de modelos de respaldo. Al fallar el actual, busca el siguiente en la lista.

```json
[
  { "providerID": "opencode", "id": "big-pickle" },
  { "providerID": "opencode", "id": "nemotron-3.5-lightning-free" },
  { "providerID": "nvidia", "id": "qwen/qwen4-35b-a3b", "variant": "none" }
]
```

**Propiedades:**
- `providerID` (string): Identificador del proveedor
- `id` (string): Identificador del modelo
- `variant` (string, opcional): Variante del modelo (`none`, `low`, `medium`, `high`, `minimal`)

**Default**: 11 modelos (8 opencode + 3 nvidia)

---

### `onRateLimit` (boolean)
Saltar ante errores HTTP 429 / rate limit.

**Default**: `true`

---

### `onQuota` (boolean)
Saltar ante cuota agotada, sin créditos, 402 o límites de facturación.

**Default**: `true`

---

### `onOverload` (boolean)
Saltar ante sobrecarga del proveedor y errores 5xx (500, 502, 503, 504).

**Default**: `true`

---

### `onTimeout` (boolean)
Saltar también cuando la petición supera el tiempo límite (timeout).

**Default**: `false` (desactivado por defecto para evitar saltos prematuros)

---

### `retryDelayMs` (number)
Milisegundos que espera OpenCode antes del siguiente intento tras cambiar de modelo.

**Default**: `1200` (1.2 segundos)

---

### `rateLimitCooldownMs` (number)
Tiempo que un modelo queda en pausa tras dar 429.

**Default**: `120000` (2 minutos)

---

### `quotaCooldownMs` (number)
Tiempo de pausa por cuota de modelo agotada.

**Default**: `900000` (15 minutos)

---

### `overloadCooldownMs` (number)
Tiempo de pausa por sobrecarga/5xx.

**Default**: `60000` (1 minuto)

---

### `providerQuotaCooldownMs` (number)
Cuando el límite es de cuenta/saldo global, pausa TODO ese proveedor.

**Default**: `1200000` (20 minutos)

---

### `sessionFailedTtlMs` (number)
Tiempo que se recuerda un fallo de sesión antes de reintentar el mismo modelo.

**Default**: `600000` (10 minutos)

---

### `maxResumesPerWindow` (number)
Máximo de reanudaciones automáticas por la red de seguridad dentro de una ventana de tiempo.

**Default**: `8`

---

### `resumeWindowMs` (number)
Ventana de tiempo para contar reanudaciones de la red de seguridad.

**Default**: `300000` (5 minutos)

## Ejemplos de configuración

### Configuración mínima (solo OpenCode)

```json
{
  "enabled": true,
  "chain": [
    { "providerID": "opencode", "id": "big-pickle" },
    { "providerID": "opencode", "id": "nemotron-3.5-lightning-free" }
  ],
  "onRateLimit": true,
  "onQuota": true,
  "onOverload": true
}
```

### Configuración agresiva (saltar rápido)

```json
{
  "enabled": true,
  "chain": [...],
  "retryDelayMs": 500,
  "rateLimitCooldownMs": 30000,
  "quotaCooldownMs": 300000,
  "overloadCooldownMs": 15000
}
```

### Solo errores críticos (sin timeouts)

```json
{
  "enabled": true,
  "chain": [...],
  "onRateLimit": true,
  "onQuota": true,
  "onOverload": false,
  "onTimeout": false
}
```

## Validar configuración

```bash
# Validar sintaxis JSON
cat ~/.config/opencode/model-failover.json | jq .

# Ver configuración actual
/failover config
```

## Recargar sin reiniciar

```bash
/failover reload
```

OpenCode detecta cambios automáticamente, pero puedes forzar recarga con el comando anterior.
