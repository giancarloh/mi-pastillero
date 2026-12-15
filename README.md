# Mi Pastillero — versión 2

Aplicación web ligera (PWA) para personas que toman medicamentos a diario
(diabetes, tensión, corazón, etc.): muestra las pastillas del día, permite
marcar cada toma y avisa para que ninguna se olvide.

## Características v1

- **Sin cuentas y sin servidores.** Todo se guarda en el teléfono
  (`localStorage`). Nada sale del equipo.
- **Hoy:** tomas del día en orden, próxima toma, progreso y botón
  «Ya la tomé» con opción de deshacer.
- **Mis pastillas:** agregar, editar y eliminar medicamentos con dosis,
  para qué es, varios horarios, días de la semana, color para reconocerla,
  nota (ej.: «con el desayuno») y cuántas quedan, con aviso cuando quedan 5 o menos.
- **Avisos:** notificaciones del navegador con anticipación configurable
  (0, 5, 10 o 15 minutos), vibración opcional y aviso dentro de la app.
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

Una PWA no puede garantizar notificaciones con la app totalmente cerrada en
todos los teléfonos (no hay servidor de push, a propósito: sin cuentas).
Instalada en la pantalla de inicio avisa mucho mejor. El archivo de
calendario `.ics` es el respaldo que sí suena siempre.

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
