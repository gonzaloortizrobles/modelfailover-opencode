#!/usr/bin/env bash
set -euo pipefail

# Model Failover Installer para OpenCode
# Instala el plugin y la skill automáticamente

VERSION="1.0.0"
OPENCODE_CONFIG="${HOME}/.config/opencode"
BACKUP_DIR="${OPENCODE_CONFIG}/backups/$(date +%Y%m%d-%H%M%S)"

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

log_success() {
    echo -e "${GREEN}✓${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

log_error() {
    echo -e "${RED}✗${NC} $1"
}

# Verificar OpenCode
check_opencode() {
    if ! command -v opencode &> /dev/null; then
        log_error "OpenCode no está instalado"
        log_info "Instala OpenCode primero: https://opencode.ai"
        exit 1
    fi
    
    local version
    version=$(opencode --version 2>/dev/null || echo "0.0.0")
    log_success "OpenCode detectado: v${version}"
}

# Crear backups
create_backups() {
    log_info "Creando backups..."
    mkdir -p "${BACKUP_DIR}"
    
    if [ -f "${OPENCODE_CONFIG}/plugins/model-failover.js" ]; then
        cp "${OPENCODE_CONFIG}/plugins/model-failover.js" "${BACKUP_DIR}/"
        log_success "Backup: plugins/model-failover.js"
    fi
    
    if [ -f "${OPENCODE_CONFIG}/model-failover.json" ]; then
        cp "${OPENCODE_CONFIG}/model-failover.json" "${BACKUP_DIR}/"
        log_success "Backup: model-failover.json"
    fi
    
    if [ -f "${OPENCODE_CONFIG}/skills/SKILL.md" ]; then
        cp "${OPENCODE_CONFIG}/skills/SKILL.md" "${BACKUP_DIR}/"
        log_success "Backup: skills/SKILL.md"
    fi
}

# Instalar plugin
install_plugin() {
    log_info "Instalando plugin..."
    
    mkdir -p "${OPENCODE_CONFIG}/plugins"
    
    if [ ! -f "model-failover.js" ]; then
        log_error "model-failover.js no encontrado"
        exit 1
    fi
    
    cp model-failover.js "${OPENCODE_CONFIG}/plugins/"
    chmod +x "${OPENCODE_CONFIG}/plugins/model-failover.js"
    log_success "Plugin instalado en ${OPENCODE_CONFIG}/plugins/model-failover.js"
}

# Instalar configuración
install_config() {
    log_info "Instalando configuración..."
    
    if [ ! -f "model-failover.json" ]; then
        log_error "model-failover.json no encontrado"
        exit 1
    fi
    
    cp model-failover.json "${OPENCODE_CONFIG}/model-failover.json"
    log_success "Configuración creada en ${OPENCODE_CONFIG}/model-failover.json"
}

# Instalar skill
install_skill() {
    log_info "Instalando skill..."
    
    mkdir -p "${OPENCODE_CONFIG}/skills"
    
    if [ ! -f "SKILL.md" ]; then
        log_error "SKILL.md no encontrado"
        exit 1
    fi
    
    cp SKILL.md "${OPENCODE_CONFIG}/skills/model-failover.md"
    log_success "Skill instalada en ${OPENCODE_CONFIG}/skills/model-failover.md"
}

# Verificar instalación
verify_installation() {
    log_info "Verificando instalación..."
    
    local errors=0
    
    if [ ! -f "${OPENCODE_CONFIG}/plugins/model-failover.js" ]; then
        log_error "Plugin no encontrado"
        ((errors++))
    fi
    
    if [ ! -f "${OPENCODE_CONFIG}/model-failover.json" ]; then
        log_error "Configuración no encontrada"
        ((errors++))
    fi
    
    if [ ! -f "${OPENCODE_CONFIG}/skills/model-failover.md" ]; then
        log_error "Skill no encontrada"
        ((errors++))
    fi
    
    if [ ${errors} -eq 0 ]; then
        log_success "Instalación verificada correctamente"
        return 0
    else
        log_error "Errores durante la instalación"
        return 1
    fi
}

# Hot reload (notificar a OpenCode)
hot_reload() {
    log_info "Intentando hot reload..."
    
    # OpenCode carga plugins automáticamente al detectar cambios
    # Si el servicio está corriendo, el plugin se cargará en la próxima request
    
    if pgrep -f "opencode serve" > /dev/null; then
        log_success "OpenCode service detectado - plugin se cargará automáticamente"
    else
        log_info "OpenCode service no está corriendo - se cargará al iniciar"
    fi
}

# Main
main() {
    echo ""
    echo "╔════════════════════════════════════════════╗"
    echo "║   Model Failover Installer v${VERSION}       ║"
    echo "║   Para OpenCode 2.7.0+                     ║"
    echo "╚════════════════════════════════════════════╝"
    echo ""
    
    check_opencode
    create_backups
    install_plugin
    install_config
    install_skill
    verify_installation
    hot_reload
    
    echo ""
    echo "════════════════════════════════════════════"
    log_success "Instalación completada!"
    echo "════════════════════════════════════════════"
    echo ""
    echo "Próximos pasos:"
    echo "  1. Abre OpenCode"
    echo "  2. Ejecuta: /failover status"
    echo "  3. ¡Listo! El failover está activo"
    echo ""
    echo "Comandos disponibles:"
    echo "  /failover status         - Ver estado actual"
    echo "  /failover enable         - Activar failover"
    echo "  /failover disable        - Desactivar failover"
    echo "  /failover clear-cooldowns - Limpiar cooldowns"
    echo ""
    log_info "Backups guardados en: ${BACKUP_DIR}"
    echo ""
}

main "$@"
