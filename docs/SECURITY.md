# Seguridad de Monitoreis

## Principios

- **Security by Design:** toda ruta nace cerrada; el emparejamiento y las acciones se autorizan explícitamente.
- **Privacy by Design:** sin nube, sin telemetría, sin fuentes externas. Los datos viven en el PC.
- **Mínimo privilegio:** el móvil solo puede invocar acciones del catálogo; no hay shell, ni ejecución arbitraria.
- **Defensa en profundidad:** TLS, autenticación por token, PIN crítico, validación, rate limiting, auditoría y revocación.

## Modelo de amenazas

| Amenaza | Mitigación |
|---|---|
| Escaneo de la LAN buscando el puerto | Puerto no anunciado a Internet; firewall local; QR requerido para emparejar |
| Fuerza bruta del PIN | PIN de 6 dígitos + rate limit de 5 intentos / 5 min por IP; bloqueo temporal |
| Robo del token del móvil | Token de 32 bytes, solo hash en el agente; revocación inmediata desde el PC o el propio móvil |
| Intermediario (MITM) | TLS 1.2+; certificado autofirmado con huella SHA-256 mostrada en el QR; pinning en la app Android |
| Inyección de comandos | Catálogo cerrado de acciones; `execFile` con argumentos fijos; cero interpolación de entrada |
| Acceso desde Internet | Middleware que solo permite loopback o rangos privados; sin port forwarding ni UPnP |
| Acceso no autorizado al panel | Token Bearer obligatorio salvo `/api/ping` y `/api/pair`; WebSocket autenticado |
| XSS / contenido inyectado | Helmet + CSP estricta, sin HTML dinámico peligroso, React escapa por defecto |
| CSRF | API sin cookies; autenticación por cabecera Bearer; CORS no habilitado |
| DoS local | Rate limiting, payload máximo de 32 KB, timeouts HTTP y WebSocket |
| Repudio de acciones | Auditoría JSONL con IP, dispositivo, acción, resultado y detalle |

## Superficie expuesta

- **HTTPS/WSS:** `0.0.0.0:7443` por defecto.
- **Filtro de red:** cualquier petición desde una IP no privada devuelve 403.
- **Administración:** listar/revocar dispositivos, ver/rotar el pairing solo desde `127.0.0.1`.
- **Firewall:** la regla recomendada permite TCP 7443 únicamente desde `LocalSubnet`; no se abre a Internet.
- **mDNS:** anuncia `_monitoreis._tcp` solo en la LAN; es opcional y best-effort.

## Emparejamiento

1. Al arrancar se generan un token QR aleatorio y un PIN de 6 dígitos.
2. El QR incluye host LAN, puerto, token y huella TLS.
3. El PIN se muestra en la consola y en el panel local del PC.
4. `POST /api/pair` exige token + PIN; se comparan en tiempo constante.
5. El agente crea un token de dispositivo y guarda únicamente su SHA-256.
6. El token del dispositivo no rota al reiniciar; el PIN sí.

El emparejamiento está limitado a 5 intentos cada 5 minutos por IP. Un intento fallido queda auditado.

## Acciones críticas

`power.shutdown`, `power.restart` y `power.sleep` requieren la cabecera `x-pin` con el PIN vigente. El PIN no se guarda en el móvil: se pide de nuevo en cada operación crítica.

Las demás acciones también exigen un token válido y están limitadas a 40 ejecuciones por minuto y dispositivo.

## Almacenamiento

- `agent/data/state.json`: nombre del PC, dispositivos (hash del token, fechas, estado) y umbrales.
- `agent/data/audit.log`: eventos de emparejamiento, revocación y acciones.
- `agent/data/certs/`: clave privada y certificado autofirmado (permisos de usuario).
- El repositorio ignora `agent/data/` y `*.env`.
- Nunca se almacenan contraseñas, tokens en claro ni claves de terceros.

## TLS y pinning

- Certificado autofirmado RSA 2048/SHA-256, SAN con `localhost`, `127.0.0.1`, `monitoreis.local` y la IP LAN.
- El navegador muestra el aviso típico de certificado no confiable; se acepta una vez.
- La app Android compara la huella SHA-256 del certificado con la del QR y cancela la conexión si no coincide.
- El panel muestra la huella para verificarla manualmente.

## Privacidad

- Sin analytics, sin cookies, sin CDN, sin fuentes externas.
- El histórico vive en memoria del agente y se pierde al reiniciar.
- La auditoría es local y rotativa.
- Los permisos y datos no salen del PC.

## Limitaciones conocidas

- Un PC comprometido con privilegios de administrador puede leer el estado y la auditoría.
- El certificado autofirmado exige aceptar la advertencia del navegador o usar el pinning de la app.
- El PIN protege acciones críticas, no sustituye una autenticación multifactor.
- La app Android no usa todavía Android Keystore para el token; el token vive en el `localStorage` del WebView.
- La red Wi‑Fi debe ser de confianza y sin aislamiento de clientes; en redes públicas se recomienda USB.

## Operación recomendada

1. Ejecuta el agente con tu cuenta de usuario, no como administrador permanente.
2. Mantén el perfil Wi‑Fi como **Privada** o usa la regla de firewall limitada a la subred local.
3. Revoca dispositivos que ya no uses desde el panel del PC.
4. Reinicia el agente si sospechas que el PIN fue visto; el PIN rota y los tokens siguen válidos.
5. No publiques el puerto en el router ni actives UPnP para este servicio.
6. Para acceso fuera de casa, usa una VPN de confianza (por ejemplo Tailscale) y añade la interfaz a la allowlist solo si es necesario.

## Mapeo OWASP (resumen)

- **A01 Control de acceso:** allowlist de acciones, roles local/LAN, revocación.
- **A02 Fallos criptográficos:** TLS 1.2+, tokens aleatorios, SHA-256, comparación en tiempo constante.
- **A03 Inyección:** sin shell libre; `execFile` con argumentos fijos; Zod en todas las entradas.
- **A04 Diseño inseguro:** mínimo privilegio, operaciones críticas con PIN, sin acceso público.
- **A05 Configuración:** Helmet/CSP, límites de payload, timeouts, sin secretos en el repo.
- **A07 Autenticación:** token de dispositivo + PIN de emparejamiento + rate limiting.
- **A09 Registro:** auditoría local de eventos y fallos.
