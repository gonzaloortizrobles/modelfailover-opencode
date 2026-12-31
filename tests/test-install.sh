#!/usr/bin/env bash
set -euo pipefail

# Test de instalación en entorno temporal
# NO afecta tu instalación real

TEMP_HOME=$(mktemp -d)
trap "rm -rf $TEMP_HOME" EXIT

echo "=== Test de instalación en entorno temporal ==="
echo "HOME temporal: $TEMP_HOME"

# Simular instalación
export HOME="$TEMP_HOME"
mkdir -p "$HOME/.config/opencode"

# Copiar archivos
cp model-failover.js "$HOME/.config/opencode/plugins/" 2>/dev/null || {
    mkdir -p "$HOME/.config/opencode/plugins"
    cp model-failover.js "$HOME/.config/opencode/plugins/"
}
cp model-failover.json "$HOME/.config/opencode/"
cp SKILL.md "$HOME/.config/opencode/skills/" 2>/dev/null || {
    mkdir -p "$HOME/.config/opencode/skills"
    cp SKILL.md "$HOME/.config/opencode/skills/model-failover.md"
}

# Verificar
[ -f "$HOME/.config/opencode/plugins/model-failover.js" ] && echo "✓ Plugin instalado"
[ -f "$HOME/.config/opencode/model-failover.json" ] && echo "✓ Configuración instalada"
[ -f "$HOME/.config/opencode/skills/model-failover.md" ] && echo "✓ Skill instalada"

echo "=== Test completado ==="
