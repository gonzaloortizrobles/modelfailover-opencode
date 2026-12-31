#!/usr/bin/env bash
set -euo pipefail

# Test de validación de configuración

echo "=== Test de configuración ==="

# Validar JSON
if jq empty model-failover.json 2>/dev/null; then
    echo "✓ JSON válido"
else
    echo "✗ JSON inválido"
    exit 1
fi

# Verificar estructura de chain
chain_length=$(jq '.chain | length' model-failover.json)
if [ "$chain_length" -gt 0 ]; then
    echo "✓ Chain tiene $chain_length modelos"
else
    echo "✗ Chain vacío"
    exit 1
fi

# Verificar que cada modelo tiene providerID e id
invalid=$(jq '[.chain[] | select(.providerID == null or .id == null)] | length' model-failover.json)
if [ "$invalid" -eq 0 ]; then
    echo "✓ Todos los modelos tienen providerID e id"
else
    echo "✗ $invalid modelos sin providerID o id"
    exit 1
fi

# Verificar tiempos en milisegundos
times_ok=$(jq '[.rateLimitCooldownMs, .quotaCooldownMs, .overloadCooldownMs] | all(. > 0)' model-failover.json)
if [ "$times_ok" = "true" ]; then
    echo "✓ Tiempos de cooldown válidos"
else
    echo "✗ Tiempos de cooldown inválidos"
    exit 1
fi

echo "=== Test completado ==="
