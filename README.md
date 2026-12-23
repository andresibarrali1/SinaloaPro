# Sinaloa Pro

**Sinaloa Pro es una alternativa gratuita y de código abierto a VEGAS Pro.** Este editor multipista en español se inspira en su flujo de trabajo. Graba la pantalla, monta clips, mezcla audio, añade subtítulos y exporta hasta en 4K desde el navegador en Windows, macOS o Linux.

[Descargar versión web](https://github.com/andresibarrali1/SinaloaPro/releases/latest/download/Sinaloa-Pro-Web.zip) · [Versiones](https://github.com/andresibarrali1/SinaloaPro/releases) · [Instalación](#instalación) · [Tauri y Rust](#aplicación-de-escritorio-con-tauri-y-rust) · [Capturas](#capturas) · [Manual](MANUAL.md) · [Licencia GPL v3 o posterior](LICENSE)

![Sinaloa Pro con el proyecto Costa del Pacífico, el catálogo de transiciones y tres pistas de edición](docs/capturas/editor.png)

## Instalación

Necesitas [Node.js](https://nodejs.org/) **22.13.0 o posterior** y un navegador de escritorio. Recomendamos Chrome o Edge para aprovechar los codificadores de video.

### Opción rápida con la versión compilada

1. Instala Node.js y [descarga Sinaloa-Pro-Web.zip](https://github.com/andresibarrali1/SinaloaPro/releases/latest/download/Sinaloa-Pro-Web.zip).
2. Extrae todo el ZIP. En Windows haz doble clic en **Iniciar.cmd**. En macOS o Linux abre una terminal en la carpeta extraída y ejecuta `node scripts/start-production.mjs`.
3. Abre [127.0.0.1:5173](http://127.0.0.1:5173/) y deja la terminal abierta mientras editas.

El ZIP ya incluye el editor compilado. Para actualizarlo, guarda tus proyectos fuera de la carpeta de la aplicación, detén el servidor con **Ctrl+C** y extrae la nueva versión en otra carpeta.

### Desde el código fuente

Elige esta opción para modificar el editor. La primera instalación descarga las dependencias con npm.

1. Instala Node.js y comprueba la versión con `node -v`.
2. [Descarga el proyecto](https://github.com/andresibarrali1/SinaloaPro/archive/refs/heads/master.zip) y descomprime el ZIP en una carpeta donde puedas guardar archivos.
3. Abre la carpeta que contiene `package.json` y ejecuta el lanzador de tu sistema.

| Sistema | Cómo iniciar |
| --- | --- |
| Windows | Haz doble clic en **Iniciar.cmd**. |
| macOS | Abre Terminal en la carpeta y ejecuta `sh iniciar.sh`. También puedes usar **iniciar.command**. |
| Linux | Abre una terminal en la carpeta y ejecuta `sh iniciar.sh`. |

El lanzador instala las dependencias que faltan y abre el editor. Si el navegador no se abre, visita [127.0.0.1:5173](http://127.0.0.1:5173/). Mantén la terminal abierta mientras editas. Para terminar, guarda el proyecto y pulsa **Ctrl+C** en la terminal.

### Instalación con Git

Si prefieres trabajar desde la terminal, usa estos comandos en lugar del ZIP.

```sh
git clone https://github.com/andresibarrali1/SinaloaPro.git
cd SinaloaPro
npm ci
npm run build
npm run serve
```

Para actualizar una copia instalada con Git, detén el servidor, ejecuta `git pull --ff-only` y repite los tres comandos de npm. Para desarrollar con recarga automática, ejecuta `npm run dev` después de instalar las dependencias.

## Aplicación de escritorio con Tauri y Rust

Puedes empaquetar el editor web en una aplicación con ventana nativa y un ejecutable de Rust. Tauri 2 incluye la interfaz compilada y la muestra con el motor web del sistema. Una vez instalada, la aplicación funciona sin iniciar Node.js ni mantener una terminal abierta.

Esta guía crea una edición local a partir del código público. Las integraciones de la edición de escritorio independiente, como el seguimiento global del cursor y los controles de grabación de la barra de tareas, requieren código adicional.

### 1. Prepara el equipo

Instala [Node.js 22.13 o posterior](https://nodejs.org/), Git y [Rust estable con rustup](https://rustup.rs/). Sigue los [requisitos de Tauri para tu sistema](https://v2.tauri.app/start/prerequisites/).

| Sistema | Herramientas necesarias |
| --- | --- |
| Windows | Microsoft C++ Build Tools con **Desarrollo para el escritorio con C++**, Windows SDK, WebView2 y Rust con MSVC. |
| macOS | Ejecuta `xcode-select --install` para instalar las herramientas de línea de comandos de Xcode. |
| Linux | Instala WebKitGTK 4.1 y las bibliotecas de desarrollo indicadas para tu distribución en la guía de Tauri. |

Abre una terminal nueva y comprueba que `node -v`, `npm -v`, `rustc -V` y `cargo -V` muestran sus versiones.

### 2. Crea el proyecto de escritorio

Parte del código fuente. Si ya clonaste el repositorio, empieza en la carpeta que contiene `package.json` y omite las dos primeras líneas. Detén cualquier servidor que esté usando el puerto 5173.

```sh
git clone https://github.com/andresibarrali1/SinaloaPro.git
cd SinaloaPro
npm ci
npm install --save-dev @tauri-apps/cli@2.12.4
npx tauri init --ci --app-name "Sinaloa Pro Local" --window-title "Sinaloa Pro" --frontend-dist "../dist" --dev-url "http://127.0.0.1:5173" --before-dev-command "npm run dev" --before-build-command "npm run build"
```

Ejecuta `tauri init` una sola vez. Genera la carpeta `src-tauri` con el proyecto de Rust y conecta la ventana con Vite.

### 3. Configura la ventana

Abre `src-tauri/tauri.conf.json`. Sustituye el valor predeterminado de `identifier` por uno propio, por ejemplo `com.ejemplo.sinaloaprolocal`. Dentro de `app.windows`, modifica el primer objeto para que quede así. Conserva el resto del archivo.

```json
{
  "title": "Sinaloa Pro",
  "width": 1280,
  "height": 800,
  "minWidth": 960,
  "minHeight": 640,
  "resizable": true,
  "dragDropEnabled": false
}
```

El ajuste `dragDropEnabled` permite que en Windows el editor gestione directamente el arrastre de clips mediante HTML.

### 4. Prueba la aplicación y crea el instalador

Desde la carpeta que contiene `package.json`, ejecuta `npx tauri dev`. La primera ejecución descarga y compila las dependencias de Rust. Prueba a importar un clip, arrastrarlo a la línea de tiempo y exportar unos segundos. Los códecs disponibles dependen del motor web del sistema.

Cierra la prueba con **Ctrl+C** y ejecuta el comando correspondiente en el sistema de destino.

| Sistema | Comando | Resultado habitual en `src-tauri/target/release/bundle/` |
| --- | --- | --- |
| Windows | `npx tauri build --bundles nsis` | Instalador `.exe` en `nsis/` |
| macOS | `npx tauri build --bundles dmg` | Imagen `.dmg` en `dmg/` |
| Linux | `npx tauri build --bundles deb` | Paquete `.deb` en `deb/` para Debian y Ubuntu |

Para consultar otras opciones, revisa la [referencia de la CLI](https://v2.tauri.app/reference/cli/) y la [guía de distribución de Tauri](https://v2.tauri.app/distribute/).

## Tu primer video

1. Crea un proyecto e importa videos, imágenes o audio en **Medios de proyecto**.
2. Arrastra los archivos a la línea de tiempo. Coloca el cursor sobre un clip seleccionado y pulsa **S** para dividirlo.
3. Activa **Guías** en la vista previa para alinear elementos. Mantén **Ctrl** al arrastrar para moverlos libremente.
4. Guarda el montaje como **.SNLPRO** y conserva los archivos originales. El proyecto guarda referencias a los medios.
5. Pulsa **Renderizar como…**, elige una plantilla y revisa el tamaño estimado y los avisos antes de exportar.

## Capturas

### Espacios de trabajo

Arrastra los paneles para reorganizarlos o llévalos a otro monitor. En **Configuración → Espacios de trabajo** puedes guardar cada distribución con un nombre y recuperar la posición y el tamaño de las ventanas externas en este dispositivo.

![Dos espacios guardados, uno para un monitor y otro con un panel externo y otro flotante](docs/capturas/espacios.png)

### Corrección de color

Selecciona un clip y abre **Efectos de video → Corrección de color**. Las tres ruedas permiten ajustar por separado las sombras, los tonos medios y las altas luces mientras ves el resultado en la vista previa.

![Ruedas cromáticas y vista previa del proyecto Costa del Pacífico](docs/capturas/color.png)

### Prueba de micrófono

En **Grabar voz** y **Grabar pantalla**, pulsa **Probar micrófono** para ver el nivel de entrada en tiempo real. Al terminar la prueba, escucha la misma toma con y sin el filtro **Solo mi voz**.

![Estudio de voz con el medidor de entrada activo y los controles del filtro Solo mi voz](docs/capturas/microfono.png)

### Clave cromática

Mueve la ventana de efectos para acceder a la vista previa. Elige el color con el cuentagotas y ajusta la tolerancia y la suavidad del borde.

![Cuentagotas, colores y tolerancia en la ventana flotante de efectos](docs/capturas/croma.png)

### Subtítulos y voz

Importa un SRT o genera subtítulos desde el audio. Puedes elegir cuántas palabras aparecen por frase y comparar los estilos animados antes de aplicarlos.

![Galería de estilos de subtítulos con Laguna, Marfil, Coral, Limón eléctrico, Órbita y Tinta azul](docs/capturas/subtitulos.png)

### Exportación de video y audio

Busca entre **36 plantillas** de video, 4K, redes sociales y audio. Guarda favoritas, crea ajustes propios o prepara varias salidas en la cola. La resolución y los códecs disponibles dependen del navegador y del equipo.

![Estudio de renderizado con plantillas 4K, fotograma, duración y tamaño estimado](docs/capturas/render-4k.png)

## Privacidad y compatibilidad

La edición y el renderizado se realizan en tu equipo. Puedes empezar sin claves de API. La transcripción opcional envía el audio elegido a Groq y la búsqueda de recursos consulta Pexels. Ambas funciones necesitan conexión y sus respectivas claves.

Este repositorio distribuye la **versión web**. El seguimiento global del cursor y los controles de la barra de tareas de Windows pertenecen a la edición de escritorio independiente.

## Ayuda

- Si la terminal no reconoce `node` o `npm`, vuelve a abrirla después de instalar Node.js.
- Si falla el arranque en macOS o Linux, ejecuta `sh iniciar.sh --diagnostico` y consulta la [guía de inicio](INICIAR-MAC-LINUX.md).
- Si el codificador MP4 no está disponible, prueba WebM o una resolución menor.
- Consulta el [manual detallado](MANUAL.md), la [lista de funciones](FEATURES.md) o [reporta un problema](https://github.com/andresibarrali1/SinaloaPro/issues).

Proyecto independiente de [@andresibarrali1](https://github.com/andresibarrali1) bajo [GNU GPL v3 o posterior](LICENSE).
