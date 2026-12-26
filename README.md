# Mi Pastillero — versión 5

Aplicación web ligera (PWA) para personas que toman medicamentos a diario
(diabetes, tensión, corazón, etc.): muestra las pastillas del día, permite
marcar cada toma y avisa para que ninguna se olvide.

## Características v1

- **Sin cuentas.** Las pastillas se guardan solo en el teléfono
  (`localStorage`, clave `miPastillero.v1`). Si la persona activa los avisos,
  al servidor de push solo le llegan horarios, días, zona horaria y
  anticipación: nunca nombre, dosis ni nota.
- **Hoy:** tomas del día en orden, próxima toma, progreso y botón
  «Ya la tomé» con opción de deshacer.
- **Mis pastillas:** agregar, editar y eliminar medicamentos con dosis,
  para qué es, varios horarios, días de la semana, color para reconocerla,
  nota (ej.: «con el desayuno») y cuántas quedan, con aviso cuando quedan 5 o menos.
- **Avisos:** notificaciones push con servidor propio
  (`mi-pastillero-push.giancarlohs-business.workers.dev`): avisa con la
  anticipación elegida (0, 5, 10 o 15 minutos) y a la hora, aunque la app
  esté cerrada. Token secreto del dispositivo en `miPastillero.push.v1`;
  sincroniza horarios al guardar/editar/borrar pastillas y al cambiar la
  anticipación. Sin push activo, el temporizador local avisa mientras la
  app vive; con push activo no duplica el aviso del servidor.
- **Instalación guiada (v2):** la pestaña Avisos detecta el equipo
  (Android, iPhone, computadora o ventana dentro de otra app), muestra el
  estado real —instalada o no, permiso de notificaciones, avisos en segundo
  plano— y da los pasos exactos para instalar y desbloquear permisos.
- **Respaldo confiable:** descarga de un archivo `.ics` con las tomas como
  eventos repetidos con alarma para el calendario del teléfono, que suena
  aunque la app esté cerrada.
- **Accesible:** modo claro y oscuro (oscuro suave, no negro puro), tres
  tamaños de letra, botones grandes y tipografía del sistema (cero peso extra).
- **Respaldo de datos:** exportar e importar un archivo JSON.
- Funciona sin conexión tras la primera carga (service worker).

## Limitación honesta de los avisos

Con los avisos push activados, el servidor avisa aunque la app esté cerrada.
Sin activarlos, una PWA no puede garantizar notificaciones con la app
totalmente cerrada en todos los teléfonos. El archivo de calendario `.ics`
sigue como respaldo que suena siempre.

## Cómo publicarla

Es HTML/CSS/JS sin frameworks ni dependencias. Basta servir esta carpeta
por HTTPS (GitHub Pages, Netlify, Cloudflare Pages, Vercel…) o `localhost`
para probarla. Al subir una versión nueva, incrementa la versión de los
assets (`?v=N` en `index.html`) y el nombre de caché en `sw.js`.

## Aviso

Herramienta de organización. No sustituye la indicación del médico ni del
farmacéutico; nombre, dosis y horarios deben confirmarse con la receta.
Las tres pastillas precargadas son ejemplos genéricos, no recomendaciones.

Hecho con ❤️ por Kai y el Ingeniero.

## Copia v5 (UI/UX aprobada + cliente push, sin publicar)

Copia de trabajo: próxima toma protagonista con cuenta regresiva, línea de
tiempo del día con estados e iconos SVG, progreso simple, estado de avisos
visible en «Hoy», pasos de instalación/notificaciones más claros y errores
de formulario junto al campo. Cliente push integrado contra el contrato del
servidor; misma clave de datos `miPastillero.v1`. No está publicada.
