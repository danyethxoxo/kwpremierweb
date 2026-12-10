# Base de contratos y acuerdos

Renta es la referencia aprobada para todos los contratos y acuerdos. La interfaz se comparte; cada documento aporta sus campos y contenido.

Para el papel, vista previa y PDF de los tres contratos, la referencia aprobada es Comercial. `kw-contrato-documento.css` define el mismo papel Carta, márgenes, tipografía, encabezado y pie. `kw-contrato-documento.js` pagina y actualiza las hojas sin reemplazarlas, y exporta esas mismas hojas a PDF o al puente de firmas. No mantener generadores de impresión ni medidas independientes en Renta o Profeco. Los anexos de Profeco conservan sus saltos explícitos y el contenido de cada contrato se mantiene en su propia plantilla.

- `assets/css/kw-documentos-shell.css`: estructura extraída de Renta, tipografía, listado, columnas, ventanas, estados de carga y navegación móvil. Es la fuente de estos estilos; no copiarlos a las plantillas.
- `assets/js/kw-documentos-shell.js`: montaje del armazón, pie fijo, transición de vistas, historial del navegador, selector móvil y solicitud de nombre.
- `assets/css/kw-documentos-form.css`: medidas, etiquetas y controles compartidos del formulario, así como el zoom.
- `assets/css/kw-revisiones.css` y `assets/js/kw-revisiones.js`: revisiones y acciones comunes. La preparación del pie delega en `kwDocumentosShell.prepararFormularioFijo`.

El separador bajo el título y el espacio inicial pertenecen a `kw-documentos-form.css`. Referidos usa `kw-documentos-campos`, sin alturas fijas en las etiquetas; `kw-campo-ancho` reserva una fila completa para direcciones y comentarios. Las direcciones se capturan con input de una línea, igual que Renta. El armazón ajusta la altura de los comentarios al contenido.

El arranque de las páginas protegidas precarga los scripts de sesión y los ejecuta antes de las hojas de estilo. Se mantiene la comprobación del servidor antes de mostrar datos. El listado comparte consultas simultáneas y conserva sus filas al actualizar; si los datos no cambian, no se vuelve a dibujar. Las vistas previas se preparan al abrir el documento, y una URL directa a Comercial consulta solo ese documento.

En móvil se carga la estructura común de Firmas descrita en `pagina-universal.md`, mediante `kw-movil.css` y `kw-movil.js`. El listado muestra el título y Nuevo en el encabezado, la búsqueda debajo y cada documento con su nombre y metadatos legibles. El formulario conserva sus campos y acciones; las pestañas Formulario y Vista previa quedan debajo del encabezado. Al volver a escritorio, las acciones regresan a su posición original.

## Nuevo documento

Copiar únicamente el arranque de Comercial y definir su configuración, no su interfaz:

```js
kwDocumentosShell.montar({
  id: 'nuevo-documento',
  titulo: 'Nombre del contrato',
  acciones: [
    {id: 'guardar', texto: 'Guardar borrador', tipo: 'submit', accion: 'guardar'},
    {id: 'finalizar', texto: 'Finalizar', accion: 'finalizar'},
    {id: 'descargar', texto: 'Descargar', accion: 'descargar'}
  ]
});
```

Definir los campos dentro del formulario generado, el contenido del documento y su persistencia. El nombre se solicita al guardar, usando `kwDocumentosShell.pedirNombre`. No agregar un campo de nombre al formulario.

Los documentos anteriores conservan sus IDs y lógica de datos para no romper borradores, folios ni revisiones. Comparten los estilos extraídos y el montaje del pie. No volver a introducir estilos locales que compitan con la base.

Mantener el contenido legal y la paginación en archivos específicos del documento. No modificar Firmas Digitales ni el armazón de otras áreas para ajustar un contrato.

El logo se define una sola vez en `kw-documentos-shell.js` (`marca` y `aplicarMarca`): caja de 98 x 38 px, a 72 px del borde izquierdo y 30 px del superior de la hoja. `kw-pdf-vector.js` aplica las mismas coordenadas físicas al exportar. No definir medidas distintas por plantilla. En los tres contratos, `marcaContrato` y `marcaPara(img)` ajustan la posición horizontal a 64 px para alinear el logo con el inicio del cuerpo del texto, también en miniaturas y PDF. El logo de empresa se alinea con el final del mismo cuerpo.

Renta y Comercial permiten un logo opcional de la empresa del asesor mediante `kw-logo-empresa-v2.js`, disponible también en Mi perfil. El control comparte `kw-logo-empresa.css`: solo muestra "Subir logo" con ícono; al subirlo, lo sustituye por una miniatura con una × accesible para eliminarlo. No mostrar ayudas permanentes ni mensajes de éxito. Usa una caja de 107.8 x 41.8 px (10 % mayor que el logo de KW Premier) a 64 px del borde derecho y 30 px del superior, conservando proporciones y transparencia. Se normaliza como PNG y se guarda en una ruta nueva dentro de la carpeta propia del bucket `perfiles`; la cuenta conserva solo su URL en `user_metadata.kw_logo_empresa_url` (preferencia visual, nunca autorización). Cada contrato guarda una copia PNG en `datos.logo_empresa`; los documentos anteriores sin esa clave conservan su encabezado original, aunque cambie el perfil. El PDF incluye la copia del documento. Los finalizados bloquean el control y las revisiones vuelven a habilitarlo. PROFECO no incorpora esta opción.

Comercial admite de uno a nueve clientes. `datos.clientes` conserva los datos individuales; las claves históricas del primer cliente se mantienen para compatibilidad. Los borradores anteriores sin ese arreglo abren con un cliente. Las declaraciones y firmas se generan por cliente, y solo se guardan los clientes activos del selector.

`kw-documentos-campos.js` comparte los catálogos de estados civiles, inmuebles comerciales, estados mexicanos y divisas MXN/USD/EUR, el formato de importes y la lectura del perfil de la cuenta. El autocompletado de un nuevo documento solo llena campos vacíos y deja editable lo capturado. La divisa se guarda en el borrador y se refleja en número y letra en el documento. Los importes conservan un valor numérico sin separadores en Comercial.

Comercial mantiene representante y MCA como datos fijos del documento, sin campos editables. Sus acciones siguen el flujo de Renta: Guardar al crear, Finalizar tras guardar, Descargar y Copiar al finalizar. Los mensajes se muestran en ventanas centrales. `data-kw-paso="5"` configura el incremento de los controles numéricos sin impedir la captura manual de decimales.

Verificar escritorio y móvil: listado, formulario, fuentes, pie fijo, regreso al listado, guardado y reapertura, revisiones y PDF. Al modificar un recurso compartido, actualizar su versión en las 12 plantillas.

## Experiencia com?n de los tres contratos

`kw-contratos-experiencia.css` y `kw-contratos-experiencia.js` completan el armaz?n compartido de Renta, Comercial y Profeco. Usar la URL base para la lista, `?nuevo=1` para crear y `?doc=ID` para abrir un documento guardado. Las tablas de borradores y finalizados tienen desplazamiento interno.

El formulario comparte separador, regreso a la lista y pie de acciones. Profeco conserva sus secciones y abre inicialmente solo Generales. La vista previa incluye bordes de hoja y miniaturas navegables; las miniaturas quedan fuera de la exportaci?n PDF y reaccionan al evento `kw-contrato-render`. El encabezado impreso conserva ?nicamente el logo, sin la etiqueta del tipo de contrato.

Antes de guardar manualmente un borrador incompleto, mostrar los campos pendientes y permitir Guardar o Cancelar. Cancelar no persiste datos ni borra lo capturado. Usar el aviso central de ?xito de Renta para guardar y finalizar, sin mensajes adicionales al descargar o copiar. El autocompletado del perfil emite `input` con `detail.origen = perfil` para no marcar cambios manuales al abrir Comercial.

Renta termina la primera hoja al finalizar la clausula Segunda y comienza la segunda con la clausula Tercera. Las firmas van juntas en una hoja exclusiva, en dos columnas, con espacio vertical para firmar. La separacion entre parrafos de Renta es de 8 px, con la misma letra y contenido.

Comercial usa el catalogo compartido de las 32 entidades para Lugar de firma, con Ciudad de Mexico por defecto y busqueda dentro del mismo campo mediante `kw-select-busqueda`. Conserva valores anteriores al reabrir borradores. Cada parrafo se pagina como un bloque completo; los puntos numerados son parrafos independientes. Si un parrafo no cabe en el espacio restante, pasa entero a la siguiente hoja. Solo un parrafo que excede una hoja entera puede dividirse, conservando todo el contenido. Todas las firmas se agrupan en una hoja independiente al final, con el mismo espacio util que Renta.

El logo opcional abre `kw-logo-recorte.js` antes de guardarse: recorte libre con rat?n, tacto o teclado, vista previa y cancelaci?n sin cambios. La miniatura permite recortar de nuevo. Se conservan proporciones y transparencia al normalizar a 294 x 114 px.

PROFECO pagina cada parrafo y punto de lista completo, con la misma excepcion para contenido que supera una hoja. El contrato conserva hasta seis firmantes en total junto al texto final; con mas de seis, todos pasan a una hoja exclusiva. Si el bloque no cabe junto al texto, pasa completo a la siguiente hoja. Los anexos comienzan en hojas independientes: A reserva su segunda hoja desde FINALIDAD; B separa Situacion Juridica y Documentacion en la segunda hoja. Los dos contratos admiten hasta nueve clientes. Las firmas de clientes de A y B se centran y conservan su encabezado junto al bloque, agregando una hoja si hace falta. C mantiene hasta seis firmantes con el texto; si hay mas, todos pasan a una hoja exclusiva. Con datos excepcionalmente extensos, se agregan hojas para conservar todo el contenido. Pendiente solicitado: pulir el mini editor de recorte del logo.

La numeracion de PROFECO es independiente por contrato y por cada anexo (A, B y C). Cada grupo inicia en Pagina 1 y cuenta sus propias hojas de firmas, tanto en vista previa como en PDF.

DECLARACIONES se centra y separa del texto anterior y posterior. Cada cliente de PROFECO tiene su propio bloque II, siempre en singular, con la identificacion numerada y los incisos a-e completos. El encabezado, la carta y las denominaciones conjuntas conservan su concordancia. Las lineas de firma de PROFECO ocupan el 80 % de su columna y permanecen centradas.

Editar conserva el numero y los datos de la version seleccionada mientras abre los campos localmente. No escribe ni anticipa una revision nueva. Guardar crea la revision de forma atomica y recibe su numero del servidor; las siguientes guardadas actualizan ese borrador. Cancelar restaura la version seleccionada sin crear registros. Las fechas por partes de PROFECO usan los selectores compartidos de `kw-ui.js`, con sus valores ISO internos y menus flotantes.

PROFECO usa interlineado 1.22 y separacion de parrafos de 7 px, conservando las reglas de Renta y Comercial. CLAUSULAS va centrado y la declaracion conjunta III completa en negritas. Las fechas capturadas se imprimen como 10 de diciembre de 2026. En Anexo B, la tabla compacta de caracteristicas permanece bajo servicios cuando cabe en la misma hoja; Documentacion Requerida usa una tabla de documento y estado en dos pares de columnas. Los saltos de los anexos y las firmas se conservan.

PROFECO conserva los valores de campos ocultos. Vacío se presenta como Sin información y no se convierte en NO APLICA. El género se captura por cliente y profesional; nunca se infiere del nombre. Los nombres de personas y lugares se normalizan solo en la presentación, sin actualizar el dato guardado. Se conservan estados civiles y opciones históricas aunque no pertenezcan al catálogo actual.

El régimen de condominio admite escritura, fecha, notario, notaría, entidad, registro completo y referencia a áreas comunes e indiviso. Los folios admiten una línea por bien y sus descripciones. Posición del inmueble, amenidades generales, unidad del tiempo de venta y referencia al documento de origen se guardan en datos sin crear relaciones históricas no comprobadas. Los contactos del perfil solo prellenan documentos nuevos; no sustituyen al profesional guardado al consultar como Master.

Los porcentajes de pago son independientes y deben sumar 100 %. Importes y porcentajes con precisión no admitida se conservan visibles y se solicita corregirlos antes de guardar, sin redondear silenciosamente. Las listas numeradas de PROFECO incluyen números como texto para conservarlos en el PDF vectorial. La prueba de integridad compara las palabras de las 20 cláusulas contra el generador de la revisión 53450bea162be63a682d07208b3ab5961737d203, normalizando solo presentación y puntuación. No constituye cotejo con el documento original ni con el modelo registrado. El nombre del notario de las declaraciones de la sociedad se unifica como Andrés Hoffmann Palomar, según https://122.mx/politica-privacidad/; no se modifican los datos de la escritura.
