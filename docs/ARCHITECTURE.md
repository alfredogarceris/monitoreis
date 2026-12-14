# Arquitectura de Monitoreis

## Visión general

```
Móvil (navegador o shell Android)
        │  HTTPS + WSS (LAN / USB)
        ▼
Agente Windows (Node + TypeScript)
  ├─ Express 5 + TLS (certificado autofirmado)
  ├─ WebSocket autenticado
  ├─ MetricsCollector (systeminformation)
  ├─ AlertEngine (umbrales + cooldown)
  ├─ ActionRegistry (allowlist)
  ├─ StateStore (JSON atómico)
  └─ AuditLog (JSONL)
```

El agente es la única pieza con privilegios sobre el PC. El móvil nunca ejecuta comandos: solo llama a acciones registradas.

## Componentes

### `agent/src/index.ts`
Arranque: carga `.env`, crea directorios, carga estado, genera/lee certificado, inicia HTTPS + WebSocket, publica mDNS `_monitoreis._tcp` y muestra el QR/PIN en consola.

### `agent/src/server.ts`
- Sirve el panel compilado desde `web/dist`.
- API REST autenticada y WebSocket en el mismo puerto.
- Middleware de red: solo loopback o IP privada.
- Operaciones sensibles de administración solo desde `127.0.0.1`.
- Helmet/CSP, JSON limitado a 32 KB, timeouts.

### `agent/src/metrics.ts`
Una muestra cada 2 s por defecto (`MONITOREIS_METRICS_MS`, mínimo 1 s). Cada consulta a `systeminformation` está aislada: si falla un sensor, el resto sigue funcionando. Los campos no soportados se devuelven como `null` y se listan en `unsupported`.

### `agent/src/alerts.ts`
Evalúa CPU, RAM, temperatura y uso de disco. Genera alertas `warn`/`critical`, evita duplicados mientras la condición persiste y aplica un cooldown de 5 minutos a los eventos nuevos.

### `agent/src/actions.ts`
Catálogo cerrado de acciones. Los comandos se ejecutan con `execFile` y argumentos fijos (sin interpolación de entrada). Las acciones críticas verifican `x-pin` contra el PIN de la sesión antes de ejecutar.

### `agent/src/store.ts` y `audit.ts`
Estado en `agent/data/state.json` con escritura atómica (tmp + rename). Auditoría en `agent/data/audit.log`, rotación a los 4 MB, sin secretos.

### `agent/src/pairing.ts`
Token QR aleatorio por ejecución y PIN de 6 dígitos. Ambos rotan al reiniciar; los tokens de dispositivos ya emparejados no se ven afectados.

### `agent/src/tls.ts`
Certificado autofirmado de 2048 bits y 825 días en `agent/data/certs/`. SAN: `localhost`, `monitoreis.local`, `127.0.0.1` y la IP LAN. Huella SHA-256 expuesta al panel y al QR (`fp=`).

### `web/`
React 19 + Vite. Sin fuentes, scripts ni telemetría externos. WebSocket con reintento exponencial y polling de respaldo. El token se guarda en `localStorage`; el PIN nunca se persiste.

### `android/`
WebView nativa que carga el panel y aplica pinning TLS por huella. `minSdk 21`. No usa servicios de terceros.

## Flujo de emparejamiento

1. El agente genera `pairingToken` y `pairingPin` al arrancar.
2. El PC muestra un QR con `https://<ip-lan>:7443/?pair=<token>&fp=<huella>`.
3. El móvil abre la URL, el formulario toma el token y el usuario introduce el PIN.
4. `POST /api/pair` valida token + PIN con comparación en tiempo constante.
5. El agente crea un dispositivo con token aleatorio de 32 bytes y guarda solo `sha256(token)`.
6. El móvil usa `Authorization: Bearer <token>` y `wss://…/ws?token=…`.

## API

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/ping` | — | Nombre, versión, si hay dispositivos y si la petición es local |
| GET | `/api/pairing` | local | Token, PIN, URL y huella para el QR |
| POST | `/api/pairing/rotate` | local | Rota token y PIN |
| POST | `/api/pair` | — | Empareja con token + PIN (rate limit) |
| GET | `/api/me` | sí | Dispositivo actual |
| POST | `/api/devices/self/revoke` | sí | Revoca el dispositivo actual |
| GET | `/api/devices` | local | Lista de dispositivos |
| POST | `/api/devices/:id/revoke` | local | Revoca un dispositivo |
| GET | `/api/info` | sí | Información estática del PC |
| GET | `/api/metrics` | sí | Última muestra, histórico, alertas, umbrales |
| GET | `/api/actions` | sí | Catálogo de acciones |
| POST | `/api/actions/:id` | sí | Ejecuta acción; `x-pin` si es crítica |
| GET | `/api/audit` | sí | Últimos eventos |

## WebSocket

Mensajes del servidor:

- `hello`: información, muestra actual, histórico, alertas y catálogo.
- `metrics`: nueva muestra + alertas activas.
- `alert`: evento nuevo.
- `pong`: respuesta a `ping` de texto.

Límite de payload de 64 KB, autenticación por token y validación de `Origin` (mismo host o localhost de desarrollo).

## Persistencia y consumo

- Muestreo cada 2 s; histórico de 180 muestras en RAM (≈6 minutos).
- Sin base de datos, sin servicios en la nube, sin telemetría.
- UI estática compilada, servida por el propio agente.
- mDNS es best-effort; si falla, el agente sigue operativo.

## Extensión

Puntos previstos:

1. **Proveedor de sensores** (`metrics.ts`): integrar LibreHardwareMonitor o un puente local para ventiladores, voltajes, potencia y FPS.
2. **Acciones de hardware** (`actions.ts`): OpenRGB para iluminación y controladoras de ventiladores mediante plugins firmados.
3. **Perfiles y widgets** (`web/`): persistir layouts y perfiles gaming/trabajo/streaming/trading en el estado del agente.
4. **Finanzas**: módulo desactivado por defecto; requeriría una fuente externa opt-in, rompiendo la restricción actual de “sin datos externos”.
5. **Asistente local**: intents deterministas en el agente + Web Speech API en el navegador, sin proveedor externo.
6. **App Android**: escáner QR nativo, notificaciones y almacenamiento cifrado con Android Keystore.
