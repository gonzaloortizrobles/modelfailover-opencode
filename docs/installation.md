# Guía de Instalación

## Requisitos previos

- OpenCode 2.7.0 o superior
- Linux, macOS o WSL2
- Bash 4.0+
- Permisos de escritura en `~/.config/opencode/`

## Verificar OpenCode

```bash
opencode --version
# Salida esperada: 2.7.0 o superior
```

Si no tienes OpenCode instalado:

```bash
# macOS/Linux
curl -fsSL https://opencode.ai/install.sh | bash

# O descarga desde https://opencode.ai
```

## Instalación rápida (recomendada)

```bash
curl -fsSL https://raw.githubusercontent.com/TU_USUARIO/model-failover/main/install.sh | bash
```

El instalador automáticamente:
1. Verifica que OpenCode esté instalado
2. Crea backups de configuración existente
3. Instala el plugin en `~/.config/opencode/plugins/`
4. Crea la configuración en `~/.config/opencode/model-failover.json`
5. Instala la skill en `~/.config/opencode/skills/`
6. Activa hot reload (no necesitas reiniciar)

## Instalación manual

### 1. Descargar

```bash
wget https://github.com/TU_USUARIO/model-failover/releases/download/v1.0.0/model-failover-skill.tar.gz
```

### 2. Extraer

```bash
tar -xzf model-failover-skill.tar.gz -C /tmp --one-top-level=model-failover
cd /tmp/model-failover
```

### 3. Ejecutar instalador

```bash
bash install.sh
```

## Verificar instalación

```bash
# Verificar que el plugin está instalado
ls -lh ~/.config/opencode/plugins/model-failover.js

# Verificar configuración
cat ~/.config/opencode/model-failover.json | jq .

# Verificar skill
ls -lh ~/.config/opencode/skills/model-failover.md
```

## Primeros pasos

1. Abre OpenCode
2. Ejecuta el comando:
   ```
   /failover status
   ```
3. Deberías ver:
   ```
   ✓ Plugin activo
   Modelo actual: opencode/big-pickle
   Cooldowns: 0
   ```

## Configuración inicial

Edita la configuración según tus necesidades:

```bash
nano ~/.config/opencode/model-failover.json
```

Ver [referencia de configuración](configuration.md) para todas las opciones.

## Desinstalar

```bash
# Eliminar plugin
rm ~/.config/opencode/plugins/model-failover.js

# Eliminar configuración
rm ~/.config/opencode/model-failover.json

# Eliminar skill
rm ~/.config/opencode/skills/model-failover.md
```

## Solución de problemas

### El plugin no se carga

1. Verifica que el archivo existe:
   ```bash
   ls -lh ~/.config/opencode/plugins/model-failover.js
   ```

2. Verifica permisos:
   ```bash
   chmod +x ~/.config/opencode/plugins/model-failover.js
   ```

3. Reinicia OpenCode (aunque no es necesario normalmente)

### Error de permisos

```bash
# Asegúrate de tener permisos de escritura
chmod -R u+w ~/.config/opencode/
```

### OpenCode no detecta el plugin

El plugin se carga automáticamente al detectar cambios. Si no se carga:

1. Verifica los logs de OpenCode
2. Ejecuta `/failover reload` para forzar recarga
3. Reinicia OpenCode como último recurso

## Próximos pasos

- [Configuración avanzada](configuration.md)
- [Arquitectura y flujo](architecture.md)
- [Troubleshooting](troubleshooting.md)
