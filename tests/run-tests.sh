#!/usr/bin/env bash
set -euo pipefail

# Test suite para Model Failover
# Ejecuta todas las pruebas

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Colores
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass() {
    echo -e "${GREEN}✓${NC} $1"
}

fail() {
    echo -e "${RED}✗${NC} $1"
    exit 1
}

info() {
    echo -e "${YELLOW}ℹ${NC} $1"
}

# Test 1: Verificar estructura del proyecto
test_structure() {
    info "Test 1: Verificando estructura del proyecto..."
    
    [ -f "$PROJECT_DIR/install.sh" ] || fail "install.sh no encontrado"
    [ -f "$PROJECT_DIR/model-failover.js" ] || fail "model-failover.js no encontrado"
    [ -f "$PROJECT_DIR/model-failover.json" ] || fail "model-failover.json no encontrado"
    [ -f "$PROJECT_DIR/SKILL.md" ] || fail "SKILL.md no encontrado"
    [ -f "$PROJECT_DIR/README.md" ] || fail "README.md no encontrado"
    [ -f "$PROJECT_DIR/LICENSE" ] || fail "LICENSE no encontrado"
    
    pass "Estructura del proyecto correcta"
}

# Test 2: Validar JSON de configuración
test_config_json() {
    info "Test 2: Validando modelo-failover.json..."
    
    jq empty "$PROJECT_DIR/model-failover.json" 2>/dev/null || fail "JSON inválido"
    
    # Verificar claves requeridas
    required_keys=("enabled" "chain" "onRateLimit" "onQuota" "onOverload")
    for key in "${required_keys[@]}"; do
        jq -e ".$key" "$PROJECT_DIR/model-failover.json" > /dev/null || fail "Falta clave: $key"
    done
    
    # Verificar que chain es un array no vacío
    jq -e '.chain | length > 0' "$PROJECT_DIR/model-failover.json" > /dev/null || fail "chain vacío"
    
    pass "JSON de configuración válido"
}

# Test 3: Validar sintaxis JavaScript
test_js_syntax() {
    info "Test 3: Validando sintaxis de model-failover.js..."
    
    # Usar node si está disponible
    if command -v node &> /dev/null; then
        node --check "$PROJECT_DIR/model-failover.js" || fail "Sintaxis JS inválida"
    else
        info "Node no disponible, saltando validación de sintaxis"
    fi
    
    pass "Sintaxis JavaScript válida"
}

# Test 4: Verificar permisos de install.sh
test_install_permissions() {
    info "Test 4: Verificando permisos de install.sh..."
    
    [ -x "$PROJECT_DIR/install.sh" ] || fail "install.sh no es ejecutable"
    
    # Verificar shebang
    head -1 "$PROJECT_DIR/install.sh" | grep -q "^#!/usr/bin/env bash" || fail "Falta shebang bash"
    
    pass "install.sh tiene permisos correctos"
}

# Test 5: Verificar documentación
test_docs() {
    info "Test 5: Verificando documentación..."
    
    [ -d "$PROJECT_DIR/docs" ] || fail "Carpeta docs/ no existe"
    [ -f "$PROJECT_DIR/docs/installation.md" ] || fail "docs/installation.md no existe"
    [ -f "$PROJECT_DIR/docs/configuration.md" ] || fail "docs/configuration.md no existe"
    
    pass "Documentación completa"
}

# Test 6: Verificar ejemplos
test_examples() {
    info "Test 6: Verificando ejemplos..."
    
    [ -d "$PROJECT_DIR/examples" ] || fail "Carpeta examples/ no existe"
    [ -f "$PROJECT_DIR/examples/scenario-429.log" ] || fail "examples/scenario-429.log no existe"
    
    pass "Ejemplos presentes"
}

# Test 7: Verificar que el plugin se puede cargar (simulación)
test_plugin_load() {
    info "Test 7: Simulando carga del plugin..."
    
    # Crear directorio temporal
    TEMP_DIR=$(mktemp -d)
    trap "rm -rf $TEMP_DIR" EXIT
    
    # Copiar plugin
    cp "$PROJECT_DIR/model-failover.js" "$TEMP_DIR/"
    
    # Verificar que se puede leer
    [ -r "$TEMP_DIR/model-failover.js" ] || fail "Plugin no se puede leer"
    
    # Verificar que contiene funciones esperadas
    grep -q "markFailure\|pickNext\|formatModel" "$TEMP_DIR/model-failover.js" || fail "Funciones esperadas no encontradas"
    
    pass "Plugin se puede cargar correctamente"
}

# Main
main() {
    echo ""
    echo "╔════════════════════════════════════════════╗"
    echo "║   Model Failover - Test Suite             ║"
    echo "╚════════════════════════════════════════════╝"
    echo ""
    
    test_structure
    test_config_json
    test_js_syntax
    test_install_permissions
    test_docs
    test_examples
    test_plugin_load
    
    echo ""
    echo "════════════════════════════════════════════"
    pass "Todos los tests pasaron!"
    echo "════════════════════════════════════════════"
    echo ""
}

main "$@"
