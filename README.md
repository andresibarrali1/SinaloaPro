# Sinaloa Pro

**Sinaloa Pro es un editor multipista de video y audio en español inspirado en VEGAS Pro.** Graba la pantalla, monta clips, añade subtítulos y exporta hasta en 4K desde el navegador en Windows, macOS o Linux.

[Descargar versión web](https://github.com/andresibarrali1/SinaloaPro/releases/latest/download/Sinaloa-Pro-Web.zip) · [Versiones](https://github.com/andresibarrali1/SinaloaPro/releases) · [Instalación](#instalación) · [Capturas](#capturas) · [Manual](MANUAL.md) · [Licencia GPL v3 o posterior](LICENSE)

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

## Tu primer video

1. Crea un proyecto e importa videos, imágenes o audio en **Medios de proyecto**.
2. Arrastra los archivos a la línea de tiempo. Coloca el cursor sobre un clip seleccionado y pulsa **S** para dividirlo.
3. Activa **Guías** en la vista previa para alinear elementos. Mantén **Ctrl** al arrastrar para moverlos libremente.
4. Guarda el montaje como **.SNLPRO** y conserva los archivos originales. El proyecto guarda referencias a los medios.
5. Pulsa **Renderizar como…**, elige una plantilla y revisa el tamaño estimado y los avisos antes de exportar.

## Capturas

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
