# Monitoreis

Estación de comando local para tu PC Windows, controlada desde el móvil. Combina telemetría real, alertas, un deck de acciones autorizadas y auditoría, sin nube y sin abrir puertos a Internet.

- **Acceso:** Wi‑Fi/LAN (principal) y USB mediante ADB reverse.
- **Interfaz:** cyberdeck oscuro neón, táctil, con 4 gauges, estadísticas rápidas y grid denso en pantallas grandes.
- **Seguridad:** HTTPS/WSS con TLS 1.2+, emparejamiento QR + PIN, tokens de dispositivo hasheados, revocación, rate limiting, solo red local y auditoría.
- **Datos reales:** CPU, RAM/swap, discos, red, GPU (modelo/VRAM), procesos, uptime y batería.

## Arranque rápido

1. Instala **Node.js LTS** (si aún no está).
2. Doble clic en **`Monitoreis.bat`**.
3. En el PC abre **https://127.0.0.1:7443** y acepta el certificado autofirmado.
4. En el móvil, conéctate a la **misma red Wi‑Fi** y escanea el QR de la sección **Pairing QR**.
5. Introduce el PIN que aparece en el panel del PC. El PIN rota en cada reinicio; el token del móvil emparejado se mantiene.

Si el firewall bloquea el primer acceso, ejecuta una vez como administrador:

```powershell
powershell -ExecutionPolicy Bypass -File agent\scripts\add-firewall-rule.ps1
```

La regla se limita a TCP 7443 y a la subred local.

## Comandos

```powershell
# Desarrollo
cd agent
npm run dev

# Producción
cd web
npm run build

cd ..\agent
npm run build
npm start
```

En el móvil también puedes abrir la URL LAN directamente (por ejemplo `https://10.0.0.3:7443`) y aceptar el aviso de certificado autofirmado una sola vez.

## USB (sin Wi‑Fi)

Para usar el enlace USB con depuración ADB activa:

```powershell
adb reverse tcp:7443 tcp:7443
```

Crea `agent/.env` con:

```env
MONITOREIS_PUBLIC_HOST=127.0.0.1
```

Reinicia el agente y abre en el móvil `https://127.0.0.1:7443`. El certificado incluye `127.0.0.1` como SAN.

## Qué incluye el MVP

### Telemetría y diagnóstico
- CPU: carga, núcleos, frecuencia y temperatura cuando Windows la expone.
- RAM: uso, disponible, total y swap.
- Discos: uso por volumen.
- Red: interfaces activas, descarga/subida actual y acumulados.
- GPU: modelo, VRAM, temperatura y utilización cuando el controlador lo permite.
- Uptime, procesos y batería.
- Alertas locales por CPU, RAM, disco y temperatura, con cooldown.
- Histórico en memoria (180 muestras) y WebSocket en tiempo real.

### Deck de acciones
Trece acciones preautorizadas: bloquear, suspender, reiniciar, apagar, play/pausa, siguiente, anterior, volumen, silencio, Bloc de notas, Explorador y Calculadora.

- `Apagar`, `Reiniciar` y `Suspender` son críticas: exigen el **PIN actual** del PC.
- No hay shell libre ni comandos arbitrarios; el agente solo ejecuta definiciones fijas.

### Seguridad
- TLS con certificado autofirmado persistente y huella SHA-256 visible.
- Emparejamiento QR + PIN de 6 dígitos, rate limit de 5 intentos / 5 minutos.
- Tokens de dispositivo aleatorios de 32 bytes; el agente guarda solo su hash SHA-256.
- Revocación desde el PC y auto-revocación desde el móvil.
- Solo se aceptan conexiones desde loopback o rangos privados; nunca desde Internet.
- Helmet/CSP, validación Zod, límite de payload, WebSocket autenticado y auditoría JSONL.

Detalle completo en [docs/SECURITY.md](docs/SECURITY.md).

### App Android
`android/` contiene una app Java/WebView con:
- URL del agente configurable.
- Pinning TLS por huella SHA-256 (sin confiar ciegamente en certificados).
- Navegación restringida al host configurado.

Compílala abriendo `android/` en Android Studio (AGP 8.7.3, minSdk 21). No se incluye APK compilado.

## Lo que no está incluido todavía

- Asistente con IA, voz y texto.
- Finanzas, cripto, acciones, clima o calendario. Se excluyeron porque pediste **sin datos externos**; el módulo financiero requeriría una fuente externa opt-in.
- Lanzador de juegos/aplicaciones instaladas (solo apps fijas del deck).
- RGB y control de ventiladores (requieren OpenRGB o SDK del fabricante).
- FPS y consumo eléctrico (requieren RTSS/LibreHardwareMonitor o sensores compatibles).
- Perfiles y editor visual de widgets (la UI ya es densa y responsive; la personalización avanzada queda en la hoja de ruta).

Los campos no soportados se muestran como **N/D** en lugar de inventar datos.

## Estado del proyecto

El agente y el panel están implementados y probados de extremo a extremo: emparejamiento, métricas, WebSocket, acciones, PIN crítico, revocación, auditoría y render móvil/escritorio. `systeminformation` expone temperaturas y utilización de GPU según el hardware y los permisos; en este equipo aparecen como N/D.

## Documentación

- [Arquitectura y protocolo](docs/ARCHITECTURE.md)
- [Modelo de seguridad](docs/SECURITY.md)
- [Hoja de ruta](docs/ROADMAP.md)
- [Registro de cambios](CAMBIOS.md)

## Estructura

```
monitor/
├─ agent/        Agente Windows: HTTPS/WSS, métricas, acciones, auditoría
├─ web/          Panel React/Vite (cyberdeck)
├─ android/      Shell Android con pinning TLS
├─ docs/         Arquitectura, seguridad y roadmap
├─ Monitoreis.bat
└─ start-monitoreis.cmd
```
