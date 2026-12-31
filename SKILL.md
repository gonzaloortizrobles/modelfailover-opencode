---
name: failover
description: Gestionar el failover automático de modelos cuando se acaba el límite de uso, cuota, rate limit (429), saldo o sobrecarga (5xx). Usar cuando el usuario quiera activar/desactivar el cambio automático de modelo, cambiar el orden o la cadena de modelos de respaldo (OpenCode gratis, NVIDIA, etc.), añadir o quitar modelos de la rotación, limpiar enfriamientos (cooldowns), saber por qué cambió el modelo o consultar cuánto queda de un enfriamiento.
---

# Failover automático de modelos (OpenCode V2)

El cambio de modelo en el momento exacto del fallo lo hace un **plugin de servidor** (no una skill: cuando un proveedor devuelve 429/cuota, el modelo activo ya no puede razonar para decidir un cambio). Esta skill te sirve para **configurarlo, supervisarlo y explicarlo** en lenguaje natural.

## Componentes instalados

- **Plugin (motor automático, global y con recarga en caliente):** `~/.config/opencode/plugins/model-failover.js`
  - Se activa en el hook `session.retry` cambiando `ctx.session.switchModel` y forzando un reintento rápido (~1.2 s). El siguiente intento del mismo paso ya usa el modelo nuevo.
  - Red de seguridad: escucha `session.execution.failed` (si se agotan los 10 reintentos internos de OpenCode o falla un stream a mitad) y reanuda el turno con `session.synthetic` en un modelo libre de enfriamiento. Limita auto-reanudaciones a `maxResumesPerWindow` por ventana (`resumeWindowMs`) para nunca crear bucles.
  - Los cambios de modelo aparecen en el chat como entradas nativas `model-switched` y actualizan el indicador de la TUI.
- **Configuración editable (se recarga sola por mtime, sin reiniciar nada):** `~/.config/opencode/model-failover.json`
- **Estado en tiempo real (enfriamientos y últimos cambios):** `~/.local/state/opencode/model-failover-status.json`
- **Comando manual:** `/failover` (tiene su propia lógica en el plugin, no gasta modelo para validar y solo invoca una respuesta breve para presentar el informe en Markdown).

## Qué debes hacer según lo que pida el usuario

### 1. Consultar estado, orden, por qué cambió o enfriamientos
Lee con herramientas `Read` (o `Bash`/`python3` para formatear tiempos):
- `~/.config/opencode/model-failover.json` (configuración actual)
- `~/.local/state/opencode/model-failover-status.json` (`modelCooldowns[].remainingMs`, `providerCooldowns[].remainingMs` y `recentSwitches` con `from`, `to`, `kind`, `at`).
Explica en español claro qué está activo, el orden actual, qué modelos están en enfriamiento y cuántos minutos/segundos les quedan.

### 2. Activar / desactivar / cambiar ajustes
Edita `~/.config/opencode/model-failover.json` (o usa Python para cargar JSON, modificar y guardar de forma segura) y confirma al usuario que **surte efecto al instante, sin reiniciar OpenCode** (el plugin comprueba `mtime` en cada error).

Claves del JSON:
- `enabled` (bool): interruptor general.
- `chain` (array): cada elemento es `{ "providerID": "...", "id": "...", "variant"?: "..." }` o un string `"proveedor/modelo[#variante]"`.
- `onRateLimit`, `onQuota`, `onOverload`, `onTimeout` (bool): tipos de fallo que provocan salto. `onTimeout` está en `false` por defecto.
- `retryDelayMs` (ms, defecto 1200): pausa antes de reintentar con el nuevo modelo.
- `rateLimitCooldownMs` (defecto 120000 = 2 min): enfriamiento por 429.
- `quotaCooldownMs` (defecto 900000 = 15 min): enfriamiento por cuota.
- `providerQuotaCooldownMs` (defecto 1200000 = 20 min): enfriamiento de **todo un proveedor** cuando el error es de límite de cuenta (`provider.free-limit`, `provider.budget-limit` o saldo/crédito 402), de modo que salta directo de OpenCode → NVIDIA sin probar uno a uno todos los modelos gratis.
- `overloadCooldownMs` (defecto 60000 = 1 min): enfriamiento por 5xx/sobrecarga.
- `maxResumesPerWindow` / `resumeWindowMs`: tope anti-bucles de reanudaciones automáticas tras fallo terminal.

### 3. Cambiar la cadena, añadir o quitar modelos
- Respeta la intención del usuario sobre el **orden** (`chain` empieza a rotar justo después del modelo que falló, y si el modelo actual no está en `chain` empieza por el primero de `chain`).
- Conserva las variantes rápidas cuando se conozcan (`"variant": "none"` en Qwen4 y Nemotron Lightning de NVIDIA, `"minimal"` en Muse Ember, `"low"` en Inkling Mini).
- Formato de IDs (¡ojo a la doble barra en NVIDIA!):
  - `Model.Ref` lleva `providerID` y `id`. Para modelos con organización en NVIDIA, `id` incluye la org: p. ej. `providerID: "nvidia"`, `id: "qwen/qwen4-35b-a3b"` (en CLI: `nvidia/qwen/qwen4-35b-a3b`) o `id: "nvidia/nemotron-3.5-lightning-30b-a3b"` (en CLI: `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`).
  - Para consultar IDs y variantes reales disponibles sin hardcodear el puerto (cambia si el servicio se reinicia): lee `~/.local/state/opencode/service.json` (`url` y opcionalmente `password`; si no trae `password`, léela de `~/.config/opencode/service.json`) y haz `GET <url>/api/model` con Basic auth (`opencode:<password>`), **sin imprimir nunca la contraseña**. Desde herramientas usa Python con `urllib` y añade `?directory=<ruta>` para la ubicación que corresponda.
  - Solo incluye modelos con `status` usable y `enabled !== false`, y preferiblemente de tipo chat (el plugin filtra tipos que no son `chat`, deshabilitados y `deprecated`).

### 4. Probar modelos antes de añadirlos (REGLA CRÍTICA DE MEMORIA)
**Esta máquina tiene solo ~1.8 GiB de RAM.** Nunca lances varios `opencode` en paralelo (ni `xargs -P` ni `&` múltiples con `--standalone`): provocó un OOM que tumbó el servicio compartido.

Prueba **de uno en uno, secuencial**, sin `--standalone` (reutiliza el servicio vivo), sesión `--archived`, entrada `< /dev/null` y timeout corto:

```bash
timeout 25 opencode run --archived --model 'nvidia/qwen/qwen4-35b-a3b#none' "Responde exactamente con: OK" < /dev/null
```

Si un modelo hace timeout o falla de forma repetida (como ocurrió con `minimaxai/minimax-m3.1-flash`, `z-ai/glm-5.3-flash` y `moonshotai/kimi-k3.1-pro` en pruebas previas), adviértelo y no lo pongas al principio de la cadena.

## Cadena por defecto instalada (verificada funcionando)
1. OpenCode gratis (coste 0): `big-pickle`, `nemotron-3.5-lightning-free`, `deepseek-v4.1-flash-free`, `muse-ember-1.1-free` (`minimal`), `hy4-flash-free` (`none`), `mimo-v2.6-flash-free`, `flint-v1.1-free`, `iceman-free`.
2. NVIDIA: `qwen/qwen4-35b-a3b` (`none`), `nvidia/nemotron-3.5-lightning-30b-a3b` (`none`), `thinkingmachines/inkling-2-mini` (`low`).

## Comportamiento que conviene explicar si preguntan
- Cuando hay failover en caliente, la sesión **se queda usando el modelo al que saltó** (es el comportamiento nativo de `switchModel`). Las sesiones nuevas usan el modelo por defecto del usuario salvo que las cambie.
- Los límites 429/cuota suelen ser por ventana temporal; los enfriamientos hacen que no se reintente el modelo agotado en cada mensaje, pero se reintente más adelante de forma automática cuando salga del enfriamiento (si está más adelante en la rotación).
- Para limpiar enfriamientos al instante (y el historial `recentSwitches`, sin tocar la configuración ni la cadena del usuario) usa `/failover clear-cooldowns`. Desde herramientas puedes ejecutarlo vía API HTTP en una sesión temporal usando `url`/`password` de `~/.local/state/opencode/service.json` (contraseña en `~/.config/opencode/service.json` si falta): `POST /api/session/<id>/command` con body `{"name":"failover","text":"clear-cooldowns"}`, esperar a que la sesión quede idle (`time.idle >= time.busy` y `outcome` definido) y borrar después la sesión temporal (`DELETE /api/session/<id>`). Borrar el archivo JSON de estado por sí solo no basta porque el plugin mantiene el estado en memoria y en `ctx.storage`.
