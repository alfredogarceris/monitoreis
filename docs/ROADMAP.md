# Hoja de ruta

## Fase 1 — MVP (completada)

- Agente HTTPS/WSS con TLS local.
- Emparejamiento QR + PIN, tokens hasheados, revocación y auditoría.
- Telemetría real: CPU, RAM, discos, red, GPU, procesos, uptime y batería.
- Alertas por umbrales.
- Deck con 13 acciones y PIN para operaciones críticas.
- Panel cyberdeck responsive, denso en móvil y escritorio.
- Shell Android con pinning TLS.
- Scripts de arranque (`Monitoreis.bat`) y firewall.

## Fase 2 — Sensores y control de hardware

- Puente con **LibreHardwareMonitor** para temperaturas, voltajes, ventiladores y potencia.
- **RTSS** para FPS por proceso/juego.
- **OpenRGB** para iluminación; controladoras de ventiladores mediante plugins.
- Detección de hardware y capacidades para ocultar lo no soportado.
- Historial persistente opcional con SQLite.

## Fase 3 — Personalización

- Editor visual de deck: botones, iconos, colores y macros seguras.
- Perfiles gaming / trabajo / streaming / trading con layouts guardados.
- Widgets configurables y orden por arrastre.
- Temas y densidad de UI.

## Fase 4 — Extensión del móvil

- APK firmado con escáner QR nativo.
- Notificaciones push locales (sin servicios externos).
- Widget de Android y accesos directos.
- Almacenamiento del token en Android Keystore.
- Descubrimiento mDNS automático desde la app.

## Fase 5 — Módulos opcionales

- **Finanzas/cripto/índices:** módulo opt-in que requeriría una fuente externa; por ahora excluido porque el requisito es “sin datos externos”.
- **Clima y calendario:** misma condición.
- **Asistente por voz/texto:** intents deterministas locales y Web Speech API; sin proveedor de IA externo.
- **Automatizaciones:** reglas locales del tipo “si CPU > 90 % durante 5 min, notificar”.

## Fase 6 — Endurecimiento

- Firma de actualizaciones del agente.
- Rotación de tokens y PIN desde el panel.
- Auditoría firmada o exportable.
- Pruebas automatizadas de API, WebSocket y UI.
- Empaquetado como servicio de Windows con bandeja del sistema.
