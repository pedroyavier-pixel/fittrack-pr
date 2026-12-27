# FitTrack 2.0 · Entrega de revisión

27 de diciembre de 2026 · Puerto Rico · rama `codex/fittrack-2`

## Probar sin una cuenta

Con Node 24 y npm, desde la raíz del proyecto se ejecutan estos comandos.

```sh
npm ci
npm test
npm run build
npm run demo
```

Abre [la demo local](http://127.0.0.1:4173/fittrack-pr/). Usa datos ficticios, una clave de almacenamiento separada y una compilación en `.qa/demo`. No recoge permisos, sube fotos ni sincroniza con Supabase. Reinicia la muestra desde el perfil. El enlace de loopback funciona en la máquina del servidor. Los enlaces de referencia externos solo se abren por decisión del usuario.

1. Desde Hoy, selecciona tiempo o usa el propuesto y toca Empezar. Comprueba el press inclinado, el remo en polea y la sentadilla en Smith. La primera entrega quedó en [un commit separado](https://github.com/pedroyavier-pixel/fittrack-pr/commit/287f7187c37abe279f4b07ec0cfef74b9b339fff).
2. Revisa técnica, cambia la velocidad y confirma una serie. Sal de la sesión, recarga y toca Continuar. Puedes deshacer una confirmación. Elige Guardar sin completar si solo quieres conservar un bloque parcial.
3. En Entrenar abre la biblioteca. Descarga la biblioteca 3D, prueba la vista posterior del jalón y gira el personaje con el dedo. Comprueba que puedes registrar una serie sin conexión. En Hoy toca una barra para cambiar de semana y alterna entre fuerza, series y minutos.
4. Prueba Repetir una comida, ajusta los gramos y confirma. En Progreso compara cintura, peso y repeticiones. Revisa una propuesta semanal sin aceptarla o confirma un cambio.
5. Prueba el total manual de pasos, incluido cero. El registro manual tiene prioridad hasta que quites la corrección.

## Auditoría inicial

Se partió de [main en 97f4397](https://github.com/pedroyavier-pixel/fittrack-pr/commit/97f4397684af0ca5b077f89978294864362d6a25). Los archivos JS y CSS de entrada publicados en Pages coincidieron con la compilación de referencia. Había 121 pruebas aprobadas. El único workflow se ejecuta al actualizar main o por petición manual. La rama y el borrador no despliegan producción.

Se conservaron React, Vite, TypeScript, Auth, Realtime, las 15 tablas del registro, el catálogo, la guía, los bloques de acondicionamiento, los registros anteriores, las recetas y el almacenamiento de fotos. Se revisaron la función de notificaciones, su RPC, el trabajo programado, los permisos y el estado agregado de entregas. El trabajo existente proponía 17:00 y 20:00 AST. Una serie o el cardio podían cancelar el segundo aviso. El nuevo criterio distingue fuerza terminada, actividad aislada y sesión en curso. Una ejecución del programador no acredita recepción.

| Recorrido con datos sintéticos a 390 × 844 | Publicada | Rama |
|---|---|---|
| Inicio con perfil preparado | Desplazarse y pulsar dos veces | Botón visible, un toque |
| Confirmación de una serie | Introducir carga y marcar | Un toque si la serie comparable está precargada |
| Reanudar desde Hoy | Continuar entrenamiento | Continuar, un toque con el descanso recuperado |
| Consulta de técnica | Texto y enlaces | Reproducción integrada, técnica, alternativas y texto de respaldo |

Las muestras de antes y después miden el flujo, sin equivalencia de historias ni medición cronometrada en un teléfono físico. Cuando falta una carga válida se solicita. No se deduce una marca personal.

## Biblioteca 3D e inicio personalizado

La revisión 3D cubre las 59 variantes de fuerza, las 13 actividades de cardio y la movilidad. El [informe por ejercicio](MOVIMIENTOS-3D.md) detalla las fuentes, la medición de las articulaciones, las pruebas y los límites de la revisión. El historial se presenta en Hoy por semana y, cuando hay cargas comparables, por mejor serie diaria. Los datos ficticios solo se utilizan en la demo.

## Validación anterior a la integración 3D

| Ámbito | Resultado y alcance |
|---|---|
| Cliente | 139 pruebas en 19 archivos. Compilación TypeScript, Vite y service worker correctos. En jsdom, Recharts da avisos de contenedores sin dimensiones. |
| Interfaz | Chrome y WebKit de Playwright. Anchos 320, 390, 430 y 1360 px, sin desbordamiento de página y con acción principal visible. A 320 px se ensayó movimiento reducido. Teclado simulado reduciendo la altura a 486 px. |
| Accesibilidad | axe en Chrome a 390 px, reglas automáticas WCAG 2 A/AA y 2.1 A/AA. Cero infracciones detectadas en Hoy, sesión, descanso, Entrenar, Comidas, Progreso, Perfil, biblioteca, técnica y vista ampliada. Falta VoiceOver en hardware. |
| Medios | 38 de 59 variantes con movimiento. Ambos motores decodificaron los 38. El piloto volvió de aproximadamente 3,38 s a 0,50 s, se detuvo y cambió a 0,5×. Se comprobó el cambio de fuente. [Inventario, licencias y limitaciones](MOVIMIENTOS.md). |
| PWA | Instalación del worker y seis recursos opcionales del piloto. Chrome con red desactivada y WebKit con el servidor detenido tras instalar. Recarga, reproducción, guardado, deshacer, pausa, recuperación de carga y descanso de 90 s, cambio a un clip no descargado, alternativa escrita, reconexión y borrado de caché. |
| Cuenta y cola | Prueba adicional en Chrome con Auth, PostgREST y canal simulados. Contraseña rechazada, entrada A, dos escrituras pendientes, exactamente una serie al reconectar, salida y entrada B sin datos de A. Propuesta sintética de semana confirmada y restaurada en los siete días. |
| PostgreSQL | Tres migraciones y cuatro suites SQL en PGlite. Dos titulares, anónimo, propiedad de relaciones y rutas de fotos, límites, idempotencia, corrección a la baja, rotación, horarios, pausa, reintentos, cambios de fecha, dos dispositivos y cancelaciones. Auth, Storage, pg_cron y pg_net simulados. No se subieron archivos reales. |
| Edge | Deno comprobó los tipos de ambas funciones. Prueba con claves efímeras y transporte simulado. Emparejamiento, alcance, sesión denegada, POST, cifrado de aviso, limitación de pruebas, revalidación y baja al devolver 410. Sin envíos externos. |

Para repetir las pruebas opcionales, instala las herramientas en un directorio temporal fuera de las dependencias de producción. Las pruebas de movimiento requieren Chrome y el WebKit de Playwright, con la demo abierta en otra terminal.

```sh
QA_DIR="$(mktemp -d)"
npm install --prefix "$QA_DIR" @electric-sql/pglite@0.6.4 @axe-core/playwright@4.14.1 playwright@1.62.1
export NODE_PATH="$QA_DIR/node_modules"
node scripts/verify-db.cjs
"$QA_DIR/node_modules/.bin/playwright" install webkit
node scripts/verify-motion.cjs chrome
node scripts/verify-motion.cjs webkit
deno check --node-modules-dir=none --no-lock supabase/functions/fittrack-*/index.ts
deno test --node-modules-dir=none --no-lock --allow-env supabase/tests/edge_test.ts
```

## Personalización y evidencia

La guía conserva las respuestas anteriores. Las preferencias precisan equipo, minutos, impacto y movimientos que se quieren evitar. Los cambios de día intercambian planes. La rotación es opcional. El límite de tiempo contempla activación, estaciones y pausas. La reentrada reduce series. Los incrementos requieren carga y convención comparables, equipo identificado cuando procede, técnica declarada y margen. El titular decide si acepta. La revisión semanal propone un ajuste a la vez. Una semana privada solo se importa en la interfaz autenticada, con vista previa, confirmación y opción de recuperar la anterior. Nunca se deben subir propuestas personales a GitHub.

El [registro de criterios](../src/lib/evidence.ts) enlaza la población y las limitaciones con pruebas. La [actualización del ACSM](https://acsm.org/resistance-training-guidelines-update-2026/) fundamenta regularidad y trabajo de fuerza. Los umbrales de minutos, reentrada, series y carga son decisiones de producto. El [CDC](https://www.cdc.gov/physical-activity-basics/adding-adults/what-counts.html) contextualiza actividad e intensidad. Las investigaciones sobre [déficit energético y entrenamiento](https://doi.org/10.1111/sms.14075) y [suplementación de proteína](https://pubmed.ncbi.nlm.nih.gov/28698222/) no fijan objetivos individuales. La aplicación conserva metas existentes y permite ocultar calorías.

## Activación pendiente y recuperación

No se ejecutó ninguna migración, publicación, modificación de Auth o activación de dispositivos en producción. Antes de activar, comprobar de nuevo el proyecto vinculado, el estado del programador, las políticas, el respaldo recuperable y las cuotas. Repetir en un entorno aislado con las extensiones reales, una cuenta de prueba autorizada y sin datos personales en los registros.

1. Con la autorización de producción, conservar la definición previa de la función de avisos y el horario del único trabajo. Aplicar la [migración](../supabase/migrations/20261227163418_fittrack_steps_and_reminders.sql) al proyecto correcto. Añade tablas y claves, amplía la restricción de horas, sustituye la selección de avisos y ajusta el horario de ese trabajo. Si no existe exactamente uno, la transacción se cancela.
2. Actualizar las funciones de pasos y push desde esta rama coordinando el cambio fuera de una franja de envío. Revisar la validación propia de ambas rutas antes de usar la configuración de gateway. Las acciones de usuario requieren Auth. Los envíos programados requieren el secreto del programador y la escritura de pasos su clave revocable. Solo se persiste el hash de esta última. Comprobar RLS y permisos de la función. Seguir las guías de [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) y [claves de Supabase](https://supabase.com/docs/guides/api/api-keys). Nunca colocar claves privilegiadas en el cliente.
3. Volver a verificar las funciones y la aplicación antes de aprobar la actualización de main. El service worker espera a que las ventanas anteriores terminen. Cerrar la app después de guardar y sincronizar la sesión para activar la actualización. Las descargas de medios son voluntarias y se pueden borrar.
4. El cambio a una ejecución cada hora implica hasta 744 invocaciones programadas en un mes de 31 días, además de las pruebas y la importación. Revisar el uso total de la organización según los [límites de Edge Functions](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations). La malla común pesa 2,6 MB. Las exportaciones individuales y el archivo de vídeo quedan fuera del sitio compilado. Controlar la transferencia y el tamaño según los [límites de Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).
5. Si hay que revertir después de activar, pausar el trabajo por su ID, restablecer la función anterior y solo el cuerpo de `fittrack_claim_push` desde la [migración original](../supabase/migrations/20261111211358_fittrack_web_push.sql). Restaurar el horario con `cron.alter_job` a `0 0,21 * * *` y reactivar únicamente si estaba activo. Deshabilitar la entrada de pasos y revocar las credenciales emitidas si corresponde. Reponer el frontend anterior mediante un commit de reversión tras vaciar las colas sincronizables. Conservar las tablas, históricos y columnas adicionales. No volver a ejecutar la migración inicial ni recrear el cron. Antes de publicar, basta con cerrar el borrador y conservar la rama.

## Protocolo en el iPhone

- Cuando esté disponible una versión de prueba por HTTPS en el teléfono, sigue también el [protocolo para el visor](MOVIMIENTOS-3D.md#prueba-pendiente-en-iphone). Las direcciones 127.0.0.1 del Mac solo sirven en el propio Mac.

- Usar Safari, Compartir, Agregar a Inicio y abrir el icono. Entrar con la misma cuenta. Tocar la campana o entrar en Ajustes → Notificaciones y pulsar Activar notificaciones. Enviar prueba, verificar el aviso en pantalla y pulsar Me llegó. Probar Concentración, desactivación, cierre de sesión y dos franjas con una sesión sincronizada entre ambas. [Web Push en iOS y iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- En Pasos → Importar pasos con Atajos, abrir la guía con acciones ES/EN, filtros, URL, encabezado y ejemplo JSON. Generar la clave privada y configurar el Atajo en el dispositivo. Permitir únicamente lectura de pasos y el envío al destino indicado. No compartir el Atajo configurado. [Buscar y filtrar](https://support.apple.com/guide/shortcuts/intro-to-find-and-filter-actions-apd3c845e881/ios), [peticiones HTTP](https://support.apple.com/guide/shortcuts/apd58d46713f/ios) y [gestión de las fuentes de Salud](https://support.apple.com/en-us/108779).
- Verificar zona America/Puerto_Rico y recuento sin límite entre el inicio local y antes del día siguiente. Aislar un solo origen del iPhone. Si no es posible, evitar la suma y usar el registro manual. Comparar hoy y ayer con Salud, repetir, comprobar el envío recibido y ensayar con pantalla bloqueada y desbloqueada. La ausencia de muestras no se interpreta como cero. Validar la rotación y desconexión. Solo después, configurar una [automatización personal](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios) por hora si se desea.
- Comprobar en un iPhone físico el filtro de origen disponible en su versión de iOS, permisos, teclado, modo de bajo consumo, reproducción inline, VoiceOver, bloqueo, conservación de la sesión, caducidad y actualización de la PWA. No se verificaron allí las entregas ni los totales. No se distribuye un Atajo firmado sin validarlo en el dispositivo. Un acceso directo a [HealthKit](https://developer.apple.com/documentation/healthkit/setting-up-healthkit) requeriría una aplicación nativa con capacidad, permisos, firma y una vía de distribución compatibles con la [cuenta de desarrollo de Apple](https://developer.apple.com/help/account/basics/about-your-developer-account/).
