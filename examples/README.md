# Ejemplos de Uso

Esta carpeta contiene logs reales de escenarios de failover probados con OpenCode 2.7.0.

## Escenarios incluidos

### 1. `scenario-429.log`
Rate limit simple. Un solo salto de modelo.

**Resultado**: Tarea completada en 1.4s tras cambio automático.

---

### 2. `scenario-quota.log`
Cuota agotada con doble salto (dos modelos consecutivos fallan).

**Resultado**: Tarea completada en 4.2s tras dos cambios automáticos.

---

### 3. `scenario-overload.log`
Sobrecarga del proveedor (503). Salto rápido con cooldown corto.

**Resultado**: Tarea completada en 2.3s.

---

### 4. `scenario-balance.log`
Saldo insuficiente (402). Pausa del proveedor completo y salto a otro proveedor.

**Resultado**: Tarea completada en 3.8s saltando de opencode a nvidia.

## Cómo reproducir

Estos logs fueron generados con pruebas E2E reales. Para reproducirlos:

1. Instala el plugin: `bash install.sh`
2. Abre OpenCode
3. Espera un error natural (429, cuota, etc.) o simula uno
4. Observa los logs: `tail -f ~/.local/state/opencode/logs/*.log | grep failover`

## Análisis de los logs

Cada log incluye:

- **Timestamp**: Hora exacta de cada evento
- **Error detectado**: Código HTTP y tipo de error
- **Acción tomada**: Qué decidió el plugin y por qué
- **Cooldown añadido**: Tiempo de pausa y para qué modelo
- **Switch ejecutado**: De qué modelo a cuál
- **Resultado final**: Tiempo total, reintentos usados, contexto preservado

## Métricas observadas

| Escenario | Tiempo total | Reintentos | Saltos | Contexto |
|-----------|--------------|------------|--------|----------|
| 429 simple | 1.4s | 2/10 | 1 | ✓ |
| Cuota doble | 4.2s | 3/10 | 2 | ✓ |
| Overload 503 | 2.3s | 2/10 | 1 | ✓ |
| Balance 402 | 3.8s | 2/10 | 1 (+proveedor) | ✓ |

## Notas

- Todos los escenarios preservan el contexto original
- No se requiere intervención manual
- El plugin nunca excede los 10 reintentos internos de OpenCode
- Los cooldowns se limpian automáticamente al expirar
