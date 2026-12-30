# FitTrack en tu iPhone

La app necesita iOS 17 o posterior. Usa tu cuenta habitual de FitTrack. La versión web puede seguir instalada y cada una tiene su propia copia local. Antes de cambiar de una a otra, espera a que se sincronicen los datos pendientes. Evita modificar la misma sesión desde dos dispositivos a la vez.

## Gestos en la pantalla

Usa un dedo para desplazarte o girar el modelo 3D. Si apoyas otro dedo, se bloquean el desplazamiento y la ampliación. Levanta ambos antes de continuar. Para acercar el modelo, usa el botón de la lupa en el visor.

## Entrar sin contraseña

En la app de iPhone, pulsa **Entrar con un enlace por correo**, escribe el correo de tu cuenta y elige **Recibir enlace de acceso**. Abre el correo más reciente en ese mismo iPhone. Si iOS pide confirmación, toca **Abrir**. Si el lector de correo detiene el salto, toca **Abrir FitTrack** en la página de retorno. Los enlaces anteriores a esta actualización siguen apuntando a la web.

El enlace dura un tiempo limitado y se valida en la app que lo solicitó. Si ya se usó, se pidió otro o se abrió en un dispositivo diferente, solicita uno nuevo desde la app. No compartas el correo ni el enlace.

## Editar tu cuenta

Abre **Ajustes** o pulsa tu avatar. En **Editar perfil** puedes cambiar la foto, el nombre, el peso inicial, la unidad y la fecha de inicio. Pulsa **Guardar perfil**. Los objetivos diarios se guardan por separado.

Para elegir una nueva contraseña, entra con tu cuenta, abre **Ajustes → Cambiar contraseña** y escribe dos veces la nueva clave de al menos 12 caracteres. Pulsa **Guardar contraseña** con conexión a internet. Si aparece **Enviar código**, solicítalo y escríbelo en la app para confirmar el cambio.

## Instalar con AltStore Classic

1. Abre **AltServer** en el Mac. Conecta el iPhone desbloqueado por cable. Confirma que confías en este Mac si lo reconoces.
2. Para renovar por Wi‑Fi, selecciona el iPhone en Finder y marca **Mostrar este iPhone al estar en Wi‑Fi**. Aplica el cambio.
3. En el icono de AltServer de la barra del Mac, elige **Install AltStore → tu iPhone**. Introduce tu cuenta de Apple en el diálogo de AltServer solo si aceptas usar esa herramienta de terceros. Nunca envíes credenciales por chat. Como alternativa puedes utilizar Xcode directamente.
4. Sigue las indicaciones del iPhone. **Ajustes → General → VPN y gestión de dispositivos** permite confiar en tu propia cuenta de desarrollador. **Ajustes → Privacidad y seguridad → Modo de desarrollador** permite instalar aplicaciones de desarrollo. Esta opción cambia la seguridad del teléfono y puede requerir un reinicio. Consulta [las instrucciones oficiales de AltStore](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos) y [la explicación de Apple](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device).
5. Pasa **FitTrack.ipa** a Archivos en el iPhone, por ejemplo con AirDrop. Si descargaste un archivo ZIP de GitHub, descomprímelo una vez para obtener el IPA.
6. Con AltServer abierto, elige **My Apps → +** en AltStore y selecciona el IPA. **Conserva las extensiones** si te pregunta. La extensión FitTrackRest es la que muestra la Dynamic Island. El paquete se firma durante la instalación.
7. La cuenta gratuita requiere renovar la firma cada siete días. [AltServer intenta renovarla](https://faq.altstore.io/altstore-classic/altserver) si ambos dispositivos se encuentran en la misma red y el Mac está activo. Comprueba el vencimiento en My Apps y usa Refresh All antes de que venza, especialmente si vas a viajar.

## Instalar directamente con Xcode

Es una alternativa a AltStore. Evita instalar las dos variantes con identificadores distintos. Si usas el proyecto preparado en este Mac, ya se incluyen los recursos de FitTrack.

1. Abre Xcode, revisa la licencia y completa la instalación de los componentes de iOS. En **Xcode → Settings → Apple Accounts** añade tu cuenta gratuita.
2. Abre **FitTrack.xcodeproj** y en **Signing & Capabilities** de los dos destinos, FitTrack y FitTrackRest, selecciona tu **Personal Team** con firma automática. Si el identificador base no está disponible, cambia **FT_BUNDLE_ID** a un identificador personal único en los ajustes de compilación del proyecto. La extensión hereda el mismo prefijo.
3. Selecciona tu iPhone desbloqueado, confirma el emparejamiento y pulsa **▶︎ Run**. Si usas la cuenta gratuita, [Apple limita la firma de desarrollo a siete días](https://developer.apple.com/la/help/account/basics/about-your-developer-account). Conserva el mismo equipo y el mismo identificador para las siguientes instalaciones.

## Probar el descanso

- Entra con tu cuenta, inicia un entrenamiento y selecciona 60 s de descanso. En Ajustes puedes activar **Avisar al terminar el descanso**. El permiso para recibir notificaciones es independiente del permiso de actividades en vivo.
- Confirma una serie con ✓. Autoriza las actividades en vivo de FitTrack si iOS pregunta. Bloquea la pantalla o cambia a otra app. En un iPhone compatible también aparecerá la cuenta atrás en la isla.
- Mantén pulsada la isla, añade 15 segundos y comprueba que el tiempo coincida al regresar. Prueba **Saltar** y confirma que no quede un aviso pendiente. Al apagar la pantalla no hace falta terminar la app desde el selector.
- Cuando iOS suspende la app, la actividad puede mostrar **Listo** hasta que vuelvas a FitTrack. La próxima serie reutiliza o sustituye la cuenta anterior. **Sin pausa**, editar una serie antigua y deshacer una confirmación no deben iniciar un reloj.
- La app programa localmente recordatorios de fuerza y revisión semanal para los 14 días siguientes al último uso. El recordatorio de paseo ligado a los pasos permanece en la versión web. Si ya activaste recordatorios en la web, puedes desactivarlos allí para evitar duplicados.

## Generar el paquete desde el repositorio

Ejecuta desde la raíz en un Mac con Xcode e iOS instalados y Node 22 o posterior.

```sh
npm ci --ignore-scripts
npm run build:ios
bash scripts/ios-compile.sh
bash scripts/ios-compile.sh simulator
```

El resultado es **ios/build/FitTrack.ipa** sin firmar y un archivo de verificación SHA‑256. Ejecuta de nuevo **npm run build:ios** cuando cambie la interfaz. Los archivos de Web y los modelos se incluyen en la app. GitHub Pages mantiene su propia compilación. El proyecto no incluye certificados ni requiere notificaciones push de Apple.
