# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

Un lector de edición colacionada del Tipiṭaka Chaṭṭha Saṅgāyana: los textos
completos de mūla, aṭṭhakathā, ṭīkā, anuṭīkā y añña, con notas, marcas de página,
un aparato crítico de las ediciones nacionales (Buddha Jayanti, Pali Text Society,
Real Tailandesa, Camboyana) y de la Mahāsaṅgīti, los escaneos del Sexto Concilio
de Myanmar, ocho escrituras de visualización del pali, búsqueda de texto completo,
una tarjeta gramatical y un panel de diccionarios. La interfaz está traducida a
varios idiomas.

En esta edición no hay conversor de escrituras ni empaquetado para
escritorio o Android.

**Teléfonos y tabletas:** el soporte para smartphones y tabletas aún no está
garantizado; será revisado en el futuro.

## El software de colación

El aparato crítico lo produce un programa aparte,
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine).
Es público.

En todo el corpus el lector muestra 168.073 filas de lecturas variantes y 202.814 filas en total en la tabla Variants de las tarjetas del aparato.

## Estructura del repositorio

- `index.html` y `scripts/` - aplicación frontend empaquetada con Vite.
- `locales/` - los textos de la interfaz, un catálogo por idioma.
- `public/text/` - 2.662 archivos de texto del CST en escritura cingalesa.
- `public/apparatus/` - aparato crítico de los textos mūla del Vinaya, los cuatro
  nikāyas, el Khuddaka Nikāya y el Abhidhamma.
- `public/json/` - árbol del Tipiṭaka; `data/` - índice de títulos, política
  editorial y preguntas frecuentes.
- `scans/` - escaneos de páginas del Sexto Concilio (Git LFS).
- `server/` - servidor Go para búsqueda de texto completo, escaneos, diccionarios
  e informes.
- `server-data/` - datos de producción; aquí está el índice FTS.

## Instalación

Un clon recién hecho compila y ejecuta el lector: los textos, el aparato, el
árbol, las notas, los catálogos de la interfaz, las fuentes, el NCPED, el PED y los dos diccionarios pāli–cingalés
están en el repositorio. El índice de búsqueda de texto completo se puede
construir a partir del repositorio; los demás datos (diccionarios, traducciones,
escaneos de las ediciones nacionales) vienen de fuera y son opcionales (véase
[Datos opcionales](#datos-opcionales)).

### Requisitos previos

- Node.js 22.12 o posterior, con npm.
- Go 1.26 o posterior (la versión de `server/go.mod`), con CGO habilitado y un
  compilador de C, para `mattn/go-sqlite3`.
- Git LFS, solo para los escaneos del Sexto Concilio.
- Python 3, solo para los datos opcionales.

### 1. Clonar e instalar las dependencias

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. Compilar el frontend

```bash
npm run build
```

La compilación se escribe en `dist/`, con una copia brotli de cada archivo de
texto. La primera compilación comprime todo el corpus y tarda unos 7 minutos más;
las siguientes comprimen solo lo que cambió (las copias se guardan en
`node_modules/.cache/precompress/`).

### 3. Construir el índice de búsqueda

```bash
node tools/search-index/build.mjs
```

Escribe `server-data/db/search.db` (unos 25 s). Hay que reconstruirlo cada vez que
cambie `public/text/` o `public/apparatus/`. Sin él, la búsqueda responde que el
índice falta; el resto del lector funciona.

### 4. Obtener los escaneos del Sexto Concilio (opcional)

`scans/` está bajo seguimiento de Git LFS y no se descarga al clonar (unos
790 MB). El repositorio público conserva solo sus punteros LFS, no las imágenes:
copie `scans/` a cada instalación desde una existente. Cuando un remoto sí tiene
las imágenes:

```bash
git lfs pull --include="scans/**"
```

### 5. Ejecutar el servidor

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` indica al servidor que busque `dist` y `server-data` en relación
con el directorio del binario. Abra <http://localhost:8402> cuando el servidor
haya arrancado. El servidor no abre un navegador.

Para el desarrollo, ejecute `npm run dev` (Vite en el puerto 5155) junto al
servidor: envía las solicitudes de búsqueda, escaneos y diccionarios a
`localhost:8402`.

### Compilar el binario del servidor

```bash
cd server
go build -o tipitaka_server
```

### Datos opcionales

Ninguno de estos archivos está en el repositorio. Cada función trabaja sin las
demás, y el lector funciona sin ninguno de ellos.

| Función | Datos | Construcción |
| --- | --- | --- |
| Tarjeta gramatical y pestaña DPD | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, a partir de una base de datos completa de DPD ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases)). Sin ellos la tarjeta no aparece y la pestaña DPD consulta dpdict.net. |
| Pestaña Monier-Williams | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| Pestañas pali–birmano | `server-data/db/pali-myanmar.db` (sin licencia declarada) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` (la base de datos enlazada desde [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)) |
| Pestaña pali–tailandés | `server-data/db/pali-thai.db` (sin licencia declarada) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (la copia StarDict del diccionario de Noppon Suwanpanich, de [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)) |
| Traducciones bajo cada párrafo | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, a partir de `epitaka.db` y `epitaka_<lang>.db` descomprimidos ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| Escaneos de las ediciones nacionales | `server-data/edition-scans/` | `tools/edition-scans/build.py`, a partir de tipitaka-collation-engine y de los PDF de Siam Rath y de Camboya (véase [Despliegue](#despliegue)) |

La pestaña DoP no necesita datos: el servidor retransmite gandhari.org, por lo que
necesita que ese sitio sea accesible.

El corpus de textos, el aparato y los escaneos son los datos del producto y deben
conservarse.

## Despliegue

1. Compile el frontend con `npm run build`.
2. Compile el servidor Go.
3. Despliegue `dist/` (contiene el texto y el aparato), `server-data/` (incluido
   el índice FTS) y `scans/`.
4. Mantenga el proceso activo con systemd; véase `server/tipitaka_app.service`.

El aparato crítico de `public/apparatus/` incluye la edición camboyana. Construya
las imágenes de los escaneos por separado y copie `server-data/edition-scans/` a
la instalación. Para las ediciones Real Tailandesa y Camboyana, ejecute el
siguiente comando con PyMuPDF, Pillow y `pdftoppm` de Poppler instalados.

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` no incluye las imágenes de la PTS. Sin ellas, el comando
deja fuera esos escaneos.

Para añadir el texto de página en escritura romana y las vistas previas solo de
texto de la Mahāsaṅgīti, ejecute

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

Las vistas previas de la Mahāsaṅgīti usan el texto pali de SuttaCentral y enlazan
a [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

La disponibilidad de los medios de PTS se registra por volumen en [la política
común de medios](server/editionscans/pts-media.json). El lector, las rutas HTTP y
los scripts de exportación aplican esta política a cada formato.

## Verificación

Ejecute las pruebas de regresión del importador XML con
`node tests/collation-import.test.mjs`. No hay linter ni suite automatizada de
navegador. Use la lista de comprobación manual de
`docs/essential-edition/SMOKE.md` después de cada cambio y antes de publicar.

## Derechos y licencias

El código original del lector de Tipitaka.app y las contribuciones editoriales
están disponibles bajo [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Dé el crédito correspondiente, enlace la licencia e indique los cambios. El aparato
crítico incorpora datos de colación de `tipitaka-collation-engine` y lecturas de las ediciones
que cita. Los materiales de terceros conservan sus propios términos.

El [aviso de derechos del lector](public/help-en.html#rights-and-licenses) da las
fuentes y los términos del corpus, los facsímiles y los diccionarios. El
[conversor Path Nirvana](scripts/pali-script.js) heredado lleva un aviso de uso no
comercial. Los iconos de la interfaz son de [Lucide](https://lucide.dev)
([licencia ISC](fonts/lucide/LICENSE)).

Los textos mūla, aṭṭhakathā, ṭīkā y anuṭīkā son una versión de desarrollo del
texto de VRI, no una publicación oficial: se generaron en octubre de 2026 con
`tools/vri-import/` a partir del maestro en devanagari de los
[archivos XML públicos](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
de VRI, cuyas últimas correcciones databan entonces de agosto de 2024. El aparato
está colacionado con esa misma versión. Solo los textos añña
siguen procediendo del corpus que VRI entregó al proyecto en 2018. VRI pone sus
archivos XML a disposición para uso no comercial y pide a los proyectos que
acrediten al Vipassana Research Institute cuando los incorporen.

Los diccionarios pāli–cingalés de Buddhadatta y Sumaṅgala en `public/pali-sinhala/` los copia `tools/pali-sinhala/build.mjs` de [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary), que no declara licencia; se publican aquí con permiso.

Las pestañas pali–birmano (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, el Dhātvattha y una lista de raíces pali con sus sentidos) leen `server-data/db/pali-myanmar.db`, construido por `tools/pali-myanmar/build.mjs` a partir de la base de datos que enlaza [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) (`dict.db`, convertido de Zawgyi a Unicode con [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT). Ni ese repositorio ni la base de datos declaran una licencia, y no se ha obtenido permiso: el archivo no está versionado y el lector cita su origen.

La pestaña pali–tailandés (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) lee `server-data/db/pali-thai.db`, construido por `tools/pali-thai/build.mjs` a partir de su copia StarDict; su origen es [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm). La copia no declara licencia y se ha pedido permiso: el archivo no está versionado y el lector cita su autor y origen.

### Permisos y licencias por verificar

| Material | Evidencia por confirmar |
| --- | --- |
| Textos añña del corpus de VRI de 2018 | Términos del permiso aparte para estos archivos, los únicos que no se regeneraron a partir del XML actual de VRI. |
| *A Dictionary of Pāli* de Margaret Cone | Si el permiso de la Pali Text Society citado por [Gandhari.org](https://gandhari.org/dop) cubre retransmitir páginas, ocultar los menús y almacenar en caché las respuestas en otro servidor. |
| Traducciones de E-Piṭaka | La versión exacta de la [publicación de la base de datos importada](https://github.com/dhammanana/epitaka_app/releases) y su licencia. La documentación anterior del proyecto registraba CC BY-NC 4.0. [Las descargas de libros electrónicos de E-Piṭaka](https://epitaka.org/en/download) indican CC BY 4.0. |
| Escaneos del Sexto Concilio y de Buddha Jayanti | Fuente y términos de cada copia digital, incluida la distribución en el repositorio de los escaneos del Sexto Concilio y la retransmisión y el almacenamiento en caché de los escaneos de Buddha Jayanti. |
| Escaneos de Siam Rath y de Camboya | Si los avisos originales cubren alojar en este sitio las imágenes convertidas. |
| Facsímiles de PTS | El fundamento para servir cada impresión escaneada, con independencia de la licencia del texto de GRETIL correspondiente. |
| Diccionarios pali–birmano | Los titulares de derechos de las obras impresas (el Tipiṭaka Pāḷi–Myanmar Dictionary, que una copia StarDict atribuye al Department of Religious Affairs de Myanmar (1987), el diccionario de U Hoke Sein y el Dhātvattha) y si permiten este uso; la base de datos de pndaza no declara licencia. |
| Diccionario pali–tailandés | El permiso de Noppon Suwanpanich para publicar su diccionario en este sitio (pedido en 2026-12); su copia StarDict no declara licencia. |
| El conversor heredado | Permisos aplicables a la copia incluida en el repositorio y servida con el lector. |

### Escaneos del Tipiṭaka camboyano (Kᵉ)

Las imágenes de los escaneos se generan a partir de las copias en PDF de Bedok. El
aviso de distribución aparece en la página impresa 4 de una copia paralela del
volumen 20 (*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*). Acredita a **The
Corporate Body of the Buddha Educational Foundation**, Taipéi, por imprimir y donar
el libro. [Sitio web de la fundación](https://www.budaedu.org/)

El aviso dice “This book is strictly for free distribution, it is not for sale.”
[Aviso de distribución original](public/images/ke-distribution-notice.png)

### Escaneos del Tipiṭaka Real Tailandés (Sᵉ)

Los escaneos de Siam Rath proceden de la colección digital de la Office of
Academic Resources de la Universidad Chulalongkorn. [Registro del catálogo de Siam Rath](https://digiverse.chula.ac.th/Info/item/dc:3225)

La marca de agua dice “For educational and research purposes only”. La muestra del
volumen 1 muestra además una fecha de caducidad del 26 de diciembre de 2026.
[Aviso de uso original](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

La política de medios controla por separado la disponibilidad de facsímiles y de
texto. El texto digital se basa en GRETIL, © Pali Text Society y
Dhammakaya Foundation, 2015, con correcciones y formato de `tipitaka-collation-engine`.
[Fuente GRETIL](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
