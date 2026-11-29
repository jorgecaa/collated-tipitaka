# Preguntas frecuentes sobre el proyecto

---

## El proyecto

### ¿Qué es *A Collated Tipiṭaka*?

Es una edición colacionada del Tipiṭaka pali que usa como base la edición del Sexto Concilio publicada
por el Vipassana Research Institute (VRI), y que registra lecturas variantes de otras ediciones nacionales
del Tipiṭaka.

### ¿Quién lo hace?

La responsabilidad de las pocas decisiones editoriales, que no modifican el texto de las ediciones, recae sobre mí.
Mi nombre es Jorge Contreras, un programador de Chile, en América del Sur. Aunque soy capaz
de traducir textos Pāli manualmente, todavía no me considero traductor.


### ¿Por qué existe este proyecto?

Este proyecto existe para facilitar la búsqueda y el análisis del Tipiṭaka, así como el trabajo de estudiantes del pali y de traductores. 
Digo «facilitar» y no «reemplazar» porque, según las estimaciones, el proyecto ofrece una cobertura de entre un 71 % y un 81 %. 
No tienes que cerrar tus libros del Tipiṭaka. Este proyecto no busca reemplazar esos libros, sino apoyarlos.

### ¿Tiene fines comerciales?

No. El proyecto es código abierto y es de acceso gratuito.
Este proyecto se ofrece como donación del Dhamma (*dhammadāna*). 
Varias de las fuentes que utiliza solo permiten un uso no comercial.

---

## La edición

### ¿Por qué «colacionada» y no «crítica»?

Una edición crítica establece un texto mediante la evaluación filológica de sus testimonios. 
Esta edición conserva el texto de VRI como base y registra a su lado las lecturas de las demás ediciones, 
sin pronunciarse sobre cuál de ellas debe preferirse.

Para construir una edición crítica se necesita mucho dinero, contratar expertos y financiar infraestructura. Yo no tengo nada de eso. 
Solo soy un programador con conocimientos de Pali, no soy un filólogo experto. Tengo ingresos modestos, y dispongo de un 
computador del 2017 y de otro más antiguo. Por eso he preferido que los textos hablen por sí mismos. 

### ¿Por qué el texto base es el de VRI?

El texto elegido como base es el de VRI; la versión usada por este proyecto es una en desarrollo, que está
en mucho mejor estado que última version estable de 2004. Esta edición ha sido elegida porque tiene un muy buen nivel de corrección,
está bien estructurada, y porque tiene una cobertura completa del canon, el comentario, el subcomentario y los textos añña.

### ¿Con qué ediciones se coteja?

| Sigla | Edición | Observaciones |
|---|---|---|
| Bᵉ | Sexto Concilio, edición de VRI (Myanmar) | Texto base |
| Cᵉ | Buddha Jayanti (Sri Lanka) | |
| Eᵉ | Pali Text Society (Inglaterra) | Texto digital de GRETIL, corregido |
| Sᵉ | Edición real tailandesa (Syāmaraṭṭha) | |
| Mᵉ | Mahāsaṅgīti (SuttaCentral) | Deriva de Bᵉ; se trata como testimonio dependiente |
| Kᵉ | Edición camboyana | Solo su texto principal; su propio aparato de variantes no se utilizó |

Salvo en el caso de Bᵉ las variantes nativas de cada edición no han sido consideradas. Esto es una
limitación técnica y no editorial. En el caso de Kᵉ, fue extraída y reconstruida por mecanismos deterministas 
y fidedignos, desde una capa algo corrompida.

### ¿Cómo se decide que una lectura entra en el aparato de la edición?

Cada afirmación sobre una edición pasa por un filtro de fiabilidad y por una revisión separada del cotejo
inicial. Para figurar en el aparato, una lectura tiene que poder reconstruirse en el lugar citado por dos
o tres métodos distintos. El acuerdo con el texto base solo se atribuye a las ediciones en que se ha
comprobado; las omisiones y abreviaciones se distinguen de las lecturas que no se han podido establecer.
Las afirmaciones descartadas quedan registradas con su motivo.

### ¿Se puede comprobar una lectura?

Sí: cuando existe un facsímil de la edición, la lectura enlaza con la página impresa de la que procede,
de modo que el lector puede verla por sí mismo.

### ¿Se usa inteligencia artificial?

En la edición, el reconocimiento automático, incluidos modelos de IA, puede ayudar a transcribir el texto
impreso, pero las decisiones editoriales son responsabilidad humana. Las correcciones se documentan con
la forma de la fuente, la enmienda, su justificación y la aprobación editorial.

Aparte de la edición, el sitio muestra traducciones de estudio asistidas por IA, de E-Piṭaka. No forman
parte de la edición: sirven solo como referencia.

### ¿El aparato cambia con el tiempo?

Sí. El cotejo se revisa y amplía, y el aparato se regenera. Por eso el número de una entrada puede cambiar;
la política editorial indica la fecha del estado del cotejo. 

### ¿De dónde vienen los facsímiles?

| Edición | Procedencia |
|---|---|
| Sexto Concilio | PDF de los volúmenes impresos |
| Buddha Jayanti | Escaneos acreditados a Path Nirvana, servidos desde Tipitaka.lk |
| Pali Text Society | Escaneos disponibles según el volumen |
| Siam Rath | Chula DigiVerse, Universidad de Chulalongkorn (uso educativo y de investigación) |
| Edición camboyana | Copias PDF de la edición impresa y donada por The Corporate Body of the Buddha Educational Foundation, Taipéi (distribución gratuita) |

En algunos casos las condiciones de reutilización están pendientes de verificación; la sección «Derechos
y licencias» de la ayuda indica cuáles.

### ¿Puedo reutilizar el material?

Depende de cada parte. El código original del lector y las aportaciones editoriales propias se ofrecen
bajo la licencia CC BY-SA 4.0. Los textos, ediciones, facsímiles, diccionarios y traducciones de terceros
conservan sus propias condiciones; varias de ellas no permiten el uso comercial.

### ¿Qué otras obras se usan?

Diccionarios de terceros, cada uno con su licencia: el Digital Pāḷi Dictionary (Bodhirasa Bhikkhu), el
New Concise Pali-English Dictionary (SuttaCentral, ed. J.R. Bhaddacak), el Pali-English Dictionary de la
PTS, el Sanskrit-English Dictionary de Monier-Williams (Cologne Digital Sanskrit Dictionaries) y A
Dictionary of Pāli de Margaret Cone (publicado por gandhari.org). El cotejo utiliza datos del proyecto
foureditions.

### ¿Cómo cito una lectura del aparato?

Por favor, no cites este proyecto. Cita la referencia de la edición en cuestión directamente. 

### Encontré un error. ¿Qué hago?

Cada ficha del lector tiene un botón que permite enviar un informe con el lugar exacto del texto. 

### ¿El código es abierto?

El código original del lector está bajo CC BY-SA 4.0, que permite copiarlo, modificarlo y redistribuirlo
citando su origen y manteniendo la misma licencia. Algunos componentes de terceros que lo acompañan
conservan sus propias condiciones: los iconos de Font Awesome Pro se rigen por su licencia, y el conversor de
escrituras heredado de Path Nirvana lleva un aviso de uso no comercial.

### ¿Cómo contacto con el proyecto?

Envíame un correo a: jorge.contreras.6174 @ gmail.com


