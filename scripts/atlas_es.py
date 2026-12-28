# -*- coding: utf-8 -*-
"""Spanish copy for the Atlas Workbench pages (pilot language).

The generator merges these dicts into the same structures it builds the English
and Arabic pages from, so every language comes out of one content source and one
layout. Keys must match the English dicts exactly; build-atlas-pages.py checks
that on every build.
"""

NAV = dict(projects='Proyectos', sources='Fuentes', home='Inicio',
           theme='Cambiar el tema', skip='Ir al contenido', back='Todos los proyectos',
           about='Sobre esta herramienta')

FOOTER = ('Herramientas en funcionamiento de Mina Gayid. Sin vínculo con ningún '
          'organismo público. Sin afirmaciones clínicas, sin estimación arancelaria '
          'vinculante y sin pagos.')

CTA = {'homzdoctor': ('Abrir el servicio de casos', 'Acceso del médico'),
       'procad': ('Dos radiografías a una forma',)}

HOME = dict(title='Atlas Workbench · seis proyectos en un mismo banco de trabajo',
  desc='Seis proyectos: cinco herramientas que hacen su trabajo en la propia página (una búsqueda en Crossref, registros de proteínas de UniProt, una ficha de caso estructurada, un visor de formas 3D y una hoja de trabajo de aranceles egipcios) y un sexto, DentaLoop, que dice que es un armazón temprano.',
  h1='Seis proyectos, todos tempranos, todos en un mismo banco de trabajo.',
  lede='Busca en un registro, lee un registro, haz las cuentas. Cada una funciona dentro de la página, con su fuente y sus límites a la vista.',
  p1='<b>3</b> fuentes públicas en vivo', p2='{NLANGS} idiomas',
  list_h='Elige una herramienta', open='Abrir',
  more_h='Cómo está construido', less_h='Lo que no está construido',
  f1h='La fuente en pantalla', f1p='Cada cifra nombra el registro del que sale, con la fecha en que se leyó.',
  f2h='Los límites, por escrito', f2p='Cada herramienta dice qué no hace. La página de aduanas no te va a dar una liquidación de derechos.',
  f3h='Sin callejones sin salida', f3p='La búsqueda devuelve registros, el formulario devuelve un resumen y el visor devuelve medidas.',
  n1='<strong>Sin pagos.</strong> No hay caja de pago, ni formulario de tarjeta, ni levante simulado en ninguna parte del sitio.',
  n4='<strong>Sin vínculo con el gobierno.</strong> Atlas Workbench no está afiliado a la Autoridad Aduanera Egipcia ni a ningún otro organismo público.')

PROJECTS = {}

PROJECTS['innovator'] = dict(name='Innovator', cat='Búsqueda de estado de la técnica',
  short='Busca el estado de la técnica en seis índices de publicaciones y guarda lo que importa en un expediente.',
  eyebrow='Estado de la técnica', h1='Innovator',
  lede='Busca en seis índices de publicaciones, entre ellos el registro Crossref con 189.934.018 registros cuando se comprobó el 16 de diciembre de 2026, desde esta página, acota la lista por fecha de publicación y guarda lo que importa en un expediente que puedes copiar.',
  tags=['Fuentes abiertas'],
  t=dict(demo_title='Búsqueda de estado de la técnica', q_label='Tema o título', q_ph='edificios de refrigeración pasiva',
     cut_label='Publicado hasta', from_label='Publicado desde', optional='opcional',
     examples='Búsquedas de ejemplo', ex1='Almacenamiento de hidrógeno', ex2='Pala de aerogenerador', ex3='Suciedad en paneles solares',
     search='Buscar', clear='Limpiar', iv_field_note='Este campo no se envía a los registros de búsqueda. Tras tu consentimiento y una solicitud de generación, Atlas lo reenvía como parte de la petición al modelo.', iv_disclose='Tras consentir y enviar una solicitud, Atlas puede enviar tu pregunta, el historial de conversación, el borrador de invención si lo revisas, el texto del campo, los títulos seleccionados, identificadores DOI o arXiv, resúmenes y extractos de texto legible, incluido el extraído del PDF, a Groq o Cloudflare Workers AI. Las ilustraciones pueden enviar un texto derivado del concepto a Cloudflare Workers AI, Pollinations o un Hugging Face Space; las imágenes pueden almacenarse en caché. No envíes contenido confidencial ni personal.', iv_consent='Entiendo qué se envía',
     mode_label='Buscar en', mode_bib='Título, autor o revista', mode_title='Solo el título',
     type_label='Tipo de registro', type_any='Cualquier tipo',
     type_journal='Artículo de revista', type_proc='Comunicación en congreso', type_chapter='Capítulo de libro', type_preprint='Prepublicación',
     sort_label='Ordenar por', sort_new='Más recientes primero', sort_old='Más antiguos primero', sort_rel='Más relevantes', sort_cited='Más citados',
     rows_label='Resultados por búsqueda', rows_20='20', rows_50='50', rows_100='100', tabs_label='Secciones de Innovador', tab_sources='Fuentes', tab_chat='Conversación', tab_studio='Estudio', tk_clear='Borrar', retry='Reintentar',
     log_title='Registro de búsquedas', log_hint='Cada búsqueda que haces se guarda aquí, así el expediente muestra cómo se encontró cada registro.',
     log_copy='Copiar el registro', log_clear='Vaciar el registro', download_btn='Descargar .txt', csv='Descargar CSV', ris='Descargar .ris',
     idle='Escribe un tema o elige un ejemplo.', dossier='Expediente', copy_btn='Copiar el expediente', empty='Vaciar el expediente',
     opts='Opciones', opts_note='fechas, tipo, orden, resultados',
     pd_title='Borrador de patente', pd_note='Describe la invención en una o dos frases. El modelo escribe un primer juego de reivindicaciones, en inglés, para que lo revises.',
     pd_cut='El modelo se detiene en su límite de tokens, así que la última frase queda sin terminar.',
     pd_rule='El modelo solo lee inglés. Escribe la descripción en inglés; el borrador vuelve en inglés.',
     pd_label='¿Qué hace? (escríbelo en inglés)', pd_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
     pd_run='Escribir un borrador', pd_clear='Vaciar',
     pd_legal='Un borrador para que lo revise una persona. No es una solicitud de registro, ni una búsqueda de novedad, ni asesoramiento jurídico. El modelo se entrenó solo con patentes en inglés, así que la descripción y el borrador van en inglés.'),
  notes=[('Qué hace esta página', ['Busca en la API pública de Crossref directamente desde tu navegador y devuelve hasta 20 registros por búsqueda.',
     'Filtra por fecha de publicación y tipo de registro, y ordena por más reciente, más antiguo o por relevancia.',
     'Guarda los registros que eliges en un expediente que vive en este navegador y anota cada búsqueda en un registro, así el expediente muestra cómo se encontró cada registro. El expediente se copia y se descarga como texto plano con ese registro al final.']),
    ('Qué no hace', ['No es un dictamen de novedad ni de patentabilidad. Una búsqueda que no devuelve nada no demuestra nada.',
     'Esta página no busca patentes. La casilla de número de ese panel consulta un número que ya tienes.',
     'El expediente vive solo en este navegador. Si borras los datos del sitio, se borra.']),
    ('De dónde vienen los datos', ['API REST de Crossref, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, sin clave.',
     'Cada resultado enlaza a su registro DOI en doi.org, que es el registro del propio editor.'])])

I18N = {}

I18N['innovator'] = dict(searching='Buscando en Crossref…', results='{n} registros', none='Ningún registro coincide. Prueba un tema más amplio o abre el rango de fechas.',
   failed='Crossref no respondió. Comprueba la conexión y vuelve a intentarlo.', offline='Sin conexión. Crossref necesita red.',
   dateorder='La fecha de inicio es posterior a la de fin.', attach='Añadir al expediente', added='En el expediente', remove='Quitar',
   copy='Expediente copiado.', copyfail='No se pudo copiar. Selecciona el texto y cópialo a mano.', dossier_empty='El expediente está vacío todavía.',
   took='{n} ms', download='Expediente descargado.', downloadname='atlas-innovator-expediente.txt',
   count='{n} en el expediente', need='Escribe un tema primero.', records='registros', absShow='Resumen', absHide='Menos',
   log_title='Registro de búsquedas', from_label='desde', cut_label='hasta', mode_title='solo el título', cited='citado {n} veces',
   logcopy='Registro copiado.', logclear='Registro vaciado.', removed='Quitado del expediente.', log_run='Repetir',
   csvdone='Expediente descargado en CSV.', csvname='atlas-innovator-expediente.csv',
   risdone='Expediente descargado en RIS.', risname='atlas-innovator-expediente.ris',
   doi_found='Ese DOI es un solo registro y aparece abajo.',
   pd_need='Describe la invención primero.', pd_writing='Escribiendo el borrador… {n} s', pd_waking='El modelo está despertando. Reintento en {n} s…',
   pd_ready='Borrador listo en {n} s.', pd_serving='Servido por {s}.', pd_done='Revisa cada frase antes de usarla.',
   pd_english='El modelo solo lee inglés. Escribe la descripción en inglés.', pd_long='Mantén la descripción por debajo de 4000 caracteres.',
   pd_failed='El borrador no llegó. Vuelve a intentarlo.', pd_slow='El modelo tardó demasiado. Vuelve a intentarlo.',
   pd_offline='Sin conexión. El borrador necesita red.')

PROJECTS['genopedia'] = dict(name='GenoPedia', cat='Registros de proteínas',
  short='Busca proteínas humanas en UniProt y lee cada registro con su estructura experimental y su predicción de AlphaFold, una al lado de la otra.',
  eyebrow='Referencias de proteínas', h1='GenoPedia',
  lede='Busca los registros revisados de proteínas humanas de UniProt desde esta página y lee cada uno con su secuencia canónica, su mapa de transcrito y, cuando esa proteína los tiene, la estructura experimental del PDB y la predicción de AlphaFold, dibujadas una al lado de la otra y nunca superpuestas.',
  tags=['Datos en vivo'],
  t=dict(demo_title='Búsqueda de proteínas', q_label='Proteína, gen o palabra clave', q_ph='p53, hemoglobina, insulina',
     examples='Ejemplos', search='Buscar', reviewed_only='Solo revisados',
     idle='Busca por nombre de proteína, símbolo de gen o palabra clave, o pega un identificador como P04637.', rows_label='Resultados por búsqueda',
     opts='Opciones', opts_note='solo revisados, resultados'),
  notes=[('Qué hace esta página', ['Consulta UniProt mediante una pequeña función de este sitio; tu navegador no habla con UniProt directamente. Solo registros humanos (organismo 9606) y, por defecto, entradas revisadas.',
     'Lee el registro aquí: nombre, genes, organismo, longitud y masa, la secuencia canónica, la entrada experimental del PDB con su método y resolución, la predicción de AlphaFold con su pLDDT medio y el mapa del transcrito RefSeq.',
     'Cada panel enlaza a su propio registro de origen. Los dos paneles de estructura se dibujan a escalas independientes y no están alineados, y la página lo dice debajo.']),
    ('Qué no hace', ['No es una herramienta clínica ni diagnóstica y no afirma nada sobre la salud de ninguna persona.',
     'No predice estructuras por su cuenta: la predicción que se muestra es de AlphaFold DB, publicada por EMBL-EBI y Google DeepMind. No interpreta variantes ni sustituye un informe genético.',
     'UniProt actualiza sus registros sin parar; la fecha de la consulta aparece en pantalla.',
     'Las cifras en pantalla cuentan entradas humanas revisadas, no todas las proteínas de UniProt; si quitas el filtro de revisadas, los números cambian.']),
    ('De dónde vienen los datos', ['API REST de UniProt, <a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>, sin clave.',
     'Las páginas de registro en uniprot.org llevan el historial de curación y las citas.',
        'Las coordenadas experimentales vienen del RCSB PDB, una entrada enlazada por registro, el primer modelo de las cadenas depositadas. El modelo de AlphaFold se lee del espejo del RCSB de AlphaFold DB, CC BY 4.0.'])])

I18N['genopedia'] = dict(searching='Buscando en UniProt…', results='{n} registros humanos',
   none='Ningún registro humano coincide. Prueba un símbolo de gen como TP53.',
   none_ar='Los registros de UniProt están escritos en inglés. Prueba el nombre en inglés de la proteína, el símbolo del gen o un identificador como P04637.',
   failed='UniProt no respondió. Comprueba la conexión y vuelve a intentarlo.', need='Escribe una proteína o un gen primero.',
   reviewed='Revisado', unreviewed='Sin revisar', length='{n} aa', open='Abrir entrada', genes='Gen', organism='Organismo',
   detail='Cargando el registro…', detailfail='El registro completo no cargó. Abre la entrada en uniprot.org.',
   function='Función', disease='Participa en', location='Dónde se encuentra', sequence='Secuencia', refs='Referencias principales',
   nofield='No consta en el registro', close='Cerrar', detailShow='Leer el registro', subunit='Funciona con',
   tissue='Dónde se expresa', ptm='Modificada por', keywords='Palabras clave', cofactor='Necesita para funcionar',
   induction='Se activa con', similarity='Familia', caution='Nota de UniProt', structures='Estructuras', more='+{n} más',
   copyseq='Copiar la secuencia', copied='Secuencia copiada.', copyfail='No se pudo copiar.',
   fasta='Descargar FASTA', fastadone='FASTA descargado.', retry='Volver a intentar',
   offline='Sin conexión. UniProt necesita red.', note_english='El texto del registro es el inglés propio de UniProt.',
   copyrec='Copiar el registro', rec_copied='Registro copiado.', read_on='leído',
   reviewed_only='Solo revisados', all_records='Incluye sin revisar', recent='Recientes',
   cmp_title='Comparar con otro registro', cmp_label='Identificador', cmp_go='Comparar',
   cmp_need='Escribe un identificador para comparar.', cmp_fail='Ese registro no cargó.',
   cmp_note='Esto compara los dos registros. No alinea sus secuencias.',
   cmp_gene='Gen', cmp_length='Longitud', cmp_mass='Peso molecular', cmp_da='{n} Da', cmp_status='Registro',
   cmp_function='Función', cmp_location='Dónde se encuentra', cmp_disease='Enfermedades asociadas',
   cmp_struct='Estructuras conocidas', cmp_pdb='{n} PDB')

PROJECTS['homzdoctor'] = dict(name='HomzDoctor', cat='Ficha de caso',
  short='Una frase se convierte en un caso: se revisa en busca de señales de alarma, se lee y llega a un médico.',
  eyebrow='Un solo campo', h1='HomzDoctor',
  lede='Escribe qué pasa en una frase, con tus palabras. La página la lee, la compara con una lista fija de señales de alarma y prepara el caso que revisará un médico. Si coincide con una señal de alarma lo dice arriba y te dice dónde está la urgencia más cercana.',
  tags=['Un solo campo', 'Lee la frase'],
  t=dict(app_note='El formulario de caso y la página del médico están solo en inglés y árabe. El resto de esta página está en tu idioma.', demo_title='Ficha del caso', offline='sin conexión · muestra',
     age_label='Franja de edad', age1='0-1', age2='2-11', age3='12-17', age4='18-64', age5='65+',
     sex_label='Sexo', sex_f='Mujer', sex_m='Hombre', sex_n='Prefiero no decirlo',
     main_label='Motivo principal', main_ph='dolor de rodilla al subir escaleras', dur_label='Desde cuándo',
     choose='Elige una', d1='Menos de 24 horas', d2='De 1 a 7 días', d3='De 1 a 4 semanas', d4='Más de un mes',
     onset_label='Cómo empezó', onset_sudden='De golpe', onset_gradual='Poco a poco', sev_label='Cuánto duele',
     worse_label='Empeora con', better_label='Mejora con', symptoms_label='Algo más que esté pasando',
     sym1='Fiebre', sym2='Tos', sym3='Hinchazón', sym4='Sarpullido', sym5='Mareo', sym6='Vómitos', sym7='Cansancio inusual',
     meds_label='Medicamentos que toma ahora', meds_ph='Nombre, dosis y cada cuánto, uno por línea',
     allergy_label='Alergias', history_label='Enfermedades crónicas',
     have_label='Lo que ya tienes', h1='Fotos', h2='Resultados de laboratorio o pruebas', h3='Una lista de medicamentos', h4='Historial',
     build='Crear el resumen', reset='Reiniciar', out_title='Resumen para entregar', copy='Copiar el resumen', print='Imprimir',
     more='Más detalles', more_note='sexo, inicio, síntomas',
     save_case='Guardar este caso', cases_title='Casos guardados', cases_note='Guardados solo en este navegador, hasta diez casos. Al abrir uno, el formulario se rellena otra vez.', cases_download='Descargar todos los casos'),
  notes=[('Qué hace esta página', ['Convierte las respuestas en un resumen ordenado que un médico lee en unos segundos.',
     'Esta demostración pública envía la frase ficticia al servidor del sitio para una comprobación temporal. No guarda ningún caso. No introduzcas datos reales de pacientes.',
     'Nombra lo que todavía falta y termina con las preguntas que hay que llevar a la consulta.',
     'La demostración pública no conserva borradores ni historial de casos al cerrar esta página.',
     'Se imprime en una página para entregarla en papel.']),
    ('Qué no hace', ['No diagnostica, no clasifica la gravedad ni recomienda tratamiento. No hay ninguna afirmación clínica en esta página.',
     'No es un producto sanitario ni sustituye la visita al médico.',
     'El caso de ejemplo es una muestra; el producto es el formulario.']),
    ('De dónde vienen los datos', ['De las respuestas que escribes. Nada más. No hay ningún servicio externo detrás de esta página.'])])

I18N['homzdoctor'] = dict(need='Añade una franja de edad y un motivo principal primero.',
   built='Resumen creado. Nada salió de esta página.',
   copy='Resumen copiado.', copyfail='No se pudo copiar. Selecciona el texto y cópialo a mano.', reset='Borrado.',
   h_age='Franja de edad', h_concern='Motivo principal', h_dur='Duración', h_notes='Notas',
   h_have='ADJUNTO', h_missing='FALTA TODAVÍA', none='no consta',
   sample='Resumen de ficha de muestra. No es un diagnóstico ni consejo médico.',
   saved='Borrador guardado en este dispositivo.', restored='Borrador recuperado de este dispositivo.',
   download='Resumen descargado.', downloadname='atlas-resumen-caso.txt',
   questions='Preguntas para la consulta', sev_none='no consta',
   h_reason='MOTIVO DE LA VISITA', h_history='HISTORIAL', h_onset='Inicio', h_sev='Intensidad',
   h_worse='Empeora con', h_better='Mejora con', h_symptoms='Otros síntomas',
   h_meds='MEDICAMENTOS', h_allergy='ALERGIAS', h_past='ANTECEDENTES',
   q1='¿Qué es lo más probable que esté pasando?', q2='¿Necesito alguna prueba, y cuál?',
   q3='¿Qué hago si empeora antes de la próxima consulta?',
   open_case='Abrir', remove='Quitar', opened='Caso abierto en este dispositivo.', case_removed='Caso quitado.',
   need_build='Crea el resumen primero.', case_saved='Caso guardado en este dispositivo.',
   case_saved_full='Caso guardado. Se quitó el más antiguo de los diez para seguir teniendo diez.',
   cases_empty='Todavía no hay casos guardados.', cases_done='Casos descargados.',
   cases_filename='atlas-homzdoctor-casos.txt',
   cases_footer='Guardados en un solo navegador. No es un diagnóstico ni consejo médico.',
   hint_missing='Todavía falta para el resumen: {v}', hint_ready='Todo lo que necesita un resumen está relleno.')

PROJECTS['procad'] = dict(name='ProCAD', cat='Visor de formas 3D',
  short='Abre una malla dental, o usa el ejemplo, y mídela aquí.',
  eyebrow='Medición de mallas dentales', h1='ProCAD',
  lede='Una corona dental de ejemplo que puedes girar con el dedo, con las dimensiones medidas sobre la propia malla. La malla se genera en el navegador y está etiquetada como ejemplo.',
  tags=['3D en el navegador'],
  t=dict(demo_title='Malla de corona de ejemplo', src='canvas 2D', badge='malla de ejemplo',
     alt='Una corona dental tridimensional de ejemplo que gira',
     zoom='Zoom', m1='Ancho de la corona', m2='Altura de la corona', m3='Profundidad', m4='Triángulos', m5='Volumen de la malla', m6='Área de la superficie', ang_label='Angulación', ang_withheld='no mostrado', ang_reason='La angulación no se informa desde este modelo: la malla aquí es un ejemplo o viene de dos radiografías, y ninguna de las dos lleva una orientación calibrada, así que una cifra de angulación sería inventada. Se omite, no se estima.', unit_model='unidades del modelo', unit_note='Unidades del modelo, no milímetros; esta malla no tiene tamaño absoluto.',
     reset='Reiniciar la vista y el corte', spin='Rotación automática', hint='Arrastra para girar; pellizca o usa el control para acercar.',
     slice_label='Altura del corte', slice_exact='O escribe una altura en mm',
     slice_area='Área en el corte', slice_perim='Perímetro en el corte', slice_wd='Ancho × profundidad en el corte',
     closed_label='Malla', units_label='Unidades', units='las del propio archivo — un STL no trae unidad, así que son unidades del modelo, no milímetros, salvo que el archivo las declare', export='Descargar las medidas', export_why='El ejemplo es un ejemplo resuelto, no una medición de tu archivo. Abre tu propia malla y aparece la descarga.',
     section_label='el corte, visto desde arriba', section_alt='La sección de la malla a la altura elegida, vista desde arriba',
     svg='Descargar la sección en SVG',
     file_label='Abre tu propia malla', file_hint='Un archivo .stl o .obj se lee en este navegador y nunca se sube. Las visitas a la página se cuentan de forma anónima y sin cookies.',
     example='Usar el ejemplo', more='Corte y medidas completas', more_note='corte, volumen, área, exportar',
     verify='Ejecutar la prueba con formas conocidas', verify_title='Prueba: formas con respuesta exacta',
     verify_note='Las dos formas están hechas con el mismo tipo de triángulos con los que la página mide un archivo. Una esfera hecha de triángulos planos siempre sale un poco pequeña, y esa diferencia mide cuánto se acerca la malla a la curva.'),
  notes=[('Qué hace esta página', ['Dibuja una malla paramétrica de corona y la mide: caja envolvente, área de superficie, volumen encerrado y número de triángulos.',
     'Abre tu propio .stl o .obj y mide ese archivo, lo corta a cualquier altura e informa del área y el perímetro del corte.',
     'Dice si la malla está cerrada, porque una malla abierta tiene un volumen aproximado, y las cifras se descargan como archivo de texto.',
     'Gira y acerca con el dedo, el puntero o el teclado, y va a la velocidad de un móvil sin descargar ninguna biblioteca.',
     'Cada número de la página se calcula a partir de la malla que ves, no está escrito a mano.']),
    ('Qué no hace', ['No es un escáner y no lee los dientes de un paciente. La malla de ejemplo está generada, y un archivo que abres se mide tal como está.',
     'Las medidas están en milímetros del espacio del modelo. No son una medida clínica, y el ajuste lo decide el programa del dentista.',
     'No se sube nada, así que ningún escaneo sale del dispositivo.']),
    ('De dónde vienen los datos', ['Se generan en esta página con una pequeña función de superficie paramétrica. Las cifras de triángulos, área y volumen se calculan a partir de los vértices.'])])

I18N['procad'] = dict(
   # Three sentences the page asks for and no table carried. English stands in until the
   # translation lands: PROCAD_TRANSLATION_PENDING in tests/atlas-copy-catalogue.test.mjs names
   # them, and the row carries them as outstanding.
   badfile='That file could not be read.', example='Example mesh restored.', loaded='{name}: {n} triangles',reset='Vista reiniciada.', spin_on='Girando.', spin_off='Detenida.',
   closed_yes='malla cerrada', closed_no='bordes abiertos · volumen aproximado', yes='sí', no='no', open_edges='bordes abiertos',
   slice_label='Altura del corte', slice_area='Área en el corte', slice_perim='Perímetro en el corte', slice_wd='Ancho × profundidad en el corte',
   m1='Ancho de la corona', m2='Altura de la corona', m3='Profundidad', m4='Triángulos', m5='Volumen de la malla', m6='Área de la superficie', ang_label='Angulación', ang_withheld='no mostrado', ang_reason='La angulación no se informa desde este modelo: la malla aquí es un ejemplo o viene de dos radiografías, y ninguna de las dos lleva una orientación calibrada, así que una cifra de angulación sería inventada. Se omite, no se estima.', unit_model='unidades del modelo', unit_note='Unidades del modelo, no milímetros; esta malla no tiene tamaño absoluto.',
   example_name='malla de corona de ejemplo', exported='Medidas descargadas.', section_at='sección en',
   svgdone='Sección descargada en SVG.', svgnone='Elige primero una altura dentro de la malla.', svgname='atlas-seccion.svg',
   export_note='Medido a partir de los triángulos de este archivo, en este navegador. No es una medida clínica: el ajuste lo deciden el programa y el criterio del dentista.',
   verify='Ejecutar la prueba con formas conocidas', verify_title='Prueba: formas con respuesta exacta',
   verify_cube='Cubo de 20 mm de lado', verify_sphere='Esfera de 10 mm de radio',
   verify_vol='Volumen {vol} medido, {exact} exacto, {pct} de desviación',
   verify_area='Superficie {area} medida, {areaexact} exacta',
   verify_note='Las dos formas están hechas con el mismo tipo de triángulos con los que la página mide un archivo. Una esfera hecha de triángulos planos siempre sale un poco pequeña, y esa diferencia mide cuánto se acerca la malla a la curva.')

PROJECTS['customs'] = dict(name='Brújula aduanera', cat='Consulta del arancel egipcio',
  short='Escribe un código, pega un enlace de producto o describe la mercancía, y lee el tipo de importación publicado.',
  eyebrow='Comercio y aduanas', h1='Brújula aduanera',
  lede='Escribe un código de mercancía, pega un enlace de producto o describe la mercancía con tus palabras: la página lee lo que le des, muestra el tipo publicado con su editor y la fecha de lectura, y calcula el valor en aduana a partir de la factura, el transporte y el seguro. Añade las líneas de un envío a una hoja de trabajo y llévatela en CSV. Los derechos y el total se calculan solo para Egipto; sin cobro.',
  tags=['Datos oficiales', 'Sin estimaciones'],
  t=dict(comp_title='Lo que cobra la frontera', demo_title='Hoja de trabajo arancelaria', src='customs.gov.eg',
     code_label='Código de mercancía', code_ph='Elige un código verificado', code_hint='Solo líneas leídas del arancel publicado.',
        ask_label='¿Qué vas a importar?',
        ask_ph='Un código, un enlace o el producto con tus palabras',
        ask_go='Léelo',
        ask_photo='Subir una foto',
        ask_photo_hint='Una foto no puede mostrar de qué están hechos los productos.',
        ask_photo_confirm='Si estos son los productos, confirma y el importe se calcula para esta línea.',
        ask_photo_line='Reconocido en una foto: {code} — {desc}.',
        ask_photo_yes='Son estos productos',
        ask_photo_no='No es este',
        ask_photo_pick='Elige la línea que corresponde a los productos, o escribe de qué están hechos.',
        ask_photo_fail='No se pudo leer ese archivo. Prueba con otra foto.',
        ask_hint='Una sola casilla — un código, un enlace de producto o una descripción — y «Léelo» muestra el tipo publicado de esa línea y, para Egipto, el valor en aduana de lo que introduces; los derechos los fija la declaración y la valoración, no esta página.',
        ask_line='Línea arancelaria',
        ask_desc='Descripción publicada',
        ask_estimate='Lo que cobra la aduana',
        ask_reading='Leyendo…',
        ask_nolink='No se pudo leer ese enlace: la tienda no responde a una petición desde un servidor. Pega el título o la descripción que ves en la página.',
        ask_noanswer='No se pudo leer como producto. Descríbelo con palabras, con el material o el uso.',
        ask_choice='Varias líneas publicadas encajan. Elige una:',
        ask_offline='El servicio de lectura no respondió. La búsqueda por código sigue funcionando.',
     inv='Valor de la factura', frt='Transporte', ins='Seguro',
     fx_label='Moneda',
     fx_reading='Leyendo el tipo de cambio…',
     fx_read='leído {time}',
     fx_cif='Valor en aduana = {v} EGP, convertido a 1 {base} = {rate} EGP.',
     fx_caveat='Es un tipo de referencia. La declaración usa el tipo que fija la autoridad el día en que se declara, así que el valor declarado puede diferir.',
     fx_fail='No se pudo leer el tipo de cambio en vivo, así que el valor no se convirtió. Inténtalo otra vez o escribe el valor en EGP.',
     ask_country_ready='Este país todavía no tiene precio calculado. Sus tipos publicados están abajo; el importe es solo para Egipto por ahora, porque solo Egipto tiene todos los componentes que necesita un total.',
     rate_title='Tipo publicado para este código', r_code='Código', r_desc='Descripción', r_rate='Tipo de importación ordinario',
     r_eff='Boletín vigente desde', r_seen='Tipo leído el',
     value_title='Valor en aduana (CIF)', value_note='factura, transporte, seguro',
     v_inv='Factura', v_frt='Transporte', v_ins='Seguro', v_cif='Valor en aduana',
     no_duty='Solo Egipto. Los derechos y el total se calculan con los componentes publicados de la línea. Australia, la Unión Europea y Estados Unidos muestran sus tipos publicados y ningún importe.',
     missing_title='Lo que todavía necesita una declaración',
     m1='Factura comercial con los datos del exportador', m2='Conocimiento de embarque o guía aérea', m3='Lista de empaque con cantidades y pesos',
     m4='Certificado de origen para cualquier tipo preferencial', m5='Una clasificación que puedas defender, no solo una partida',
     download='Descargar la hoja de trabajo', add_line='Añadir esta línea', sheet_title='Hoja de trabajo',
     s_total='Valor en aduana total', s_count='Líneas',
     sheet_note='Solo el valor en aduana. Los derechos y el total se calculan para Egipto; los demás países muestran sus tipos publicados y ningún importe.',
     s_csv='Descargar CSV', s_clear='Vaciar la hoja'),
  notes=[
    ('Qué hace esta página', [
        'Lee el tipo de importación publicado de un código de mercancía en los cuatro aranceles cargados aquí: Egipto, 8.868 códigos con 19.303 tipos publicados en 97 capítulos; Estados Unidos, 14.415 códigos con 37.295 tipos publicados en 98 capítulos; Australia, 7.654 códigos con 9.992 tipos publicados en 96 capítulos; y la Unión Europea, 9.439 tipos de derecho convencional en 97 capítulos. Cada tipo lleva su ámbito de origen, su estado y su fecha de vigencia, con el editor y la licencia. Cuando un arancel imprime varias columnas para un código, cada una aparece con su nombre: en una línea estadounidense el tipo ordinario es la columna General (NMF), el tipo de acuerdo es Special y la columna 2 es el tipo para relaciones comerciales no normales.',
        'Suma factura, transporte y seguro para dar el valor en aduana, y muestra la aritmética que usó.',
        'Mantiene en pantalla la lista de lo que todavía necesita una declaración real mientras rellenas las cifras.',
        'Reúne varias líneas en una hoja de trabajo con el valor en aduana total y la descarga en un CSV que abre cualquier hoja de cálculo.'
    ]),
    ('Qué no hace', [
        'El dinero se calcula solo para Egipto: derechos de importación, IVA, impuesto de tabla, cargos fijos y la tasa de desarrollo de recursos del Estado, cada uno sobre la base que la línea declara, y la página dice qué no cubre ese total. Australia, la Unión Europea y Estados Unidos muestran sus tipos publicados y ningún importe.',
        'Sin paso de pago y sin caja de pago simulada.',
        'No está afiliada a la Autoridad Aduanera Egipcia, a la Comisión de Comercio Internacional de Estados Unidos ni a ningún organismo público, y no es un dictamen de clasificación.'
    ]),
    ('De dónde vienen los datos', [
        'Egipto: arancel de la Autoridad Aduanera Egipcia, <a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>, recuperado el 17 de diciembre de 2026, 8.868 líneas en 97 capítulos, con 19.303 tipos publicados. Un documento oficial según la Ley de Propiedad Intelectual egipcia n.º 82 de 2002, artículo 141, republicado entero, en el orden de la propia autoridad, sin selección nuestra y sin reclamar derechos sobre él. 28 líneas solo traen IVA y 8 no traen ni derechos ni IVA, y para esas no se afirma ninguna tasa. Las tasas de acuerdo, el impuesto de tabla y las líneas de tasas impresas junto a una línea no están cargadas. Consulta oficial en árabe e inglés: <a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>.',
        'Estados Unidos: Arancel Armonizado de Estados Unidos, revisión 24 de 2026, en vigor desde el 1 de enero de 2026, 14.415 líneas en 98 capítulos, con 37.295 tipos publicados (columna 2, MFN y preferenciales por separado), de la Comisión de Comercio Internacional de Estados Unidos. Una publicación del gobierno federal, sin derechos de autor reclamados en Estados Unidos según 17 U.S.C. 105. Las líneas del capítulo 99 sin tasa propia se cuentan y no se publican, y los sufijos estadísticos heredan la tasa de su línea principal.',
        'Australia: Australian Border Force Working Tariff, Schedule 3, consultado el 17 de diciembre de 2026, 7.654 códigos con 9.992 tipos publicados en 96 capítulos (el capítulo 77 está reservado). Publicado por el Department of Home Affairs y reutilizado bajo CC BY 3.0 AU, con mención de Australian Government Department of Home Affairs.',
        'Unión Europea: Nomenclatura Combinada 2026, derecho convencional, Reglamento de Ejecución (UE) 2025/1926 (DO L 2025/1926, 31 de octubre de 2025), en vigor desde el 1 de enero de 2026, 9.439 tipos publicados en 97 capítulos, de la Comisión Europea (DG de Fiscalidad y Unión Aduanera). Reutilizado conforme a la Decisión 2011/833/UE, CC BY 4.0, con mención de la fuente. El IVA y los impuestos especiales nacionales no forman parte del arancel.'
    ])])

I18N['customs'] = dict(r_desc_store='Descripción (tal como la publica la Autoridad Aduanera Egipcia, en árabe)', pick='Elige un código para leer su tipo publicado.',
   cif='Valor en aduana = factura + transporte + seguro = {v} EGP.',
   partial='Rellena factura, transporte y seguro para ver el valor en aduana.',
   missing='{n} puntos todavía abiertos', allset='Todos los puntos de la lista están marcados.',
   egp='{v} EGP', nomatch='Ninguna línea del conjunto registrado coincide.', count='{n} líneas registradas',
   picked='{code} seleccionado.', show_all='Ver las {n} líneas', matches='{n} líneas coincidentes',
   download='Nota de la línea descargada.', downloadname='atlas-linea-arancelaria.txt',
   added='Línea añadida a la hoja de trabajo.', added_after_reprice='Añadido por {v} EGP, el importe que escribiste al final.', removed='Línea quitada.',
   csvdone='Hoja de trabajo descargada en CSV.', csvname='atlas-hoja-arancelaria.csv', remove='Quitar')

SOURCES = dict(h1='De dónde vienen los datos',
  lede='Cada cifra en vivo de este sitio sale de uno de estos registros. Las fechas de lectura son las fechas en que se comprobaron las páginas, no la fecha en que el registro cambió por última vez.',
  th=['Fuente', 'Se usa para', 'Acceso', 'Comprobada'],
  rows=[
   ('API REST de Crossref', 'Búsqueda de artículos en Innovator', 'api.crossref.org/works, sin clave', '15 dic 2026'),
   ('API REST de UniProt', 'Registros de proteínas humanas en GenoPedia', 'rest.uniprot.org/uniprotkb, sin clave', '15 dic 2026'),
   ('Arancel de la Aduana egipcia', 'Tipos de importación publicados en la Brújula aduanera', 'customs.gov.eg/Services/Tarif, sin API', '12 dic 2026'),
   ('Consulta del arancel en Nafeza', 'Enlace oficial de consulta, en árabe e inglés', 'nafeza.gov.eg/ar/tariff, sin API', '12 dic 2026'),
   ('Servidor de publicaciones de la EPO', 'Consulta de patentes por número de publicación', 'Público, sin clave; enlazado para una consulta manual, no consultado', '15 dic 2026'),
  ],
  note_h='Lo que falta a propósito',
  notes=['Hay dos funciones de servidor: el servicio de casos clínicos y un relé de consulta de aranceles que usa la página de referencia de derechos. La búsqueda de aduanas no usa ninguna de las dos: tu navegador lee directamente los archivos publicados en /data/tariffs/, así que ningún relé ve el código que consultas.',
    'Los registros de patentes piden una clave registrada, y los gratuitos rechazan las consultas automatizadas. En vez de fingir una búsqueda, la página de Innovator enlaza al registro público.'],
  back='Todos los proyectos')

BRIEF = dict(title='Atlas Workbench · informe para inversores',
  desc='Qué hacen hoy los seis proyectos, las cifras medidas el 15 y el 16 de diciembre de 2026, y lo que falta.',
  eyebrow='Informe para inversores',
  h1='Qué hacen hoy los seis proyectos, medido',
  lede='Cinco demos que funcionan en un navegador y un sexto proyecto que entrena con vídeo quirúrgico público: la cifra que produjo cada uno el 15 y el 16 de diciembre de 2026, y lo que falta, dicho sin adornos.',
  how='Cómo leer esto',
  how_items=[
   'Cada cifra de abajo se midió, no se estimó. Las cinco demos se midieron en el sitio en vivo, atlasworkbench.pages.dev, el 15 y el 16 de diciembre de 2026 con un ancho de móvil de 390 píxeles; las cifras de cirugía robótica salen de los entrenamientos registrados en el repositorio de ese proyecto el 16 de diciembre de 2026. Donde algo no se verificó, la página dice qué parte.',
   'Los enunciados del problema están escritos desde el lado del usuario. No son transcripciones de entrevistas: todavía no se ha hecho ninguna entrevista, y esta página no finge lo contrario.',
   'Aquí no hay tamaño de mercado, ni modelo de ingresos, ni precios, ni plan de producto, porque ninguno de ellos existe todavía.',
   'Las cinco herramientas de navegador funcionan dentro de la página, en {LANGS}, sin iniciar sesión. La página de revisión clínica es la excepción: guarda una cuenta de médico y los casos que se le envían en el servidor del sitio, y los casos caducan a los 120 días. La sexta, cirugía robótica, no es una página ni una demo: sus resultados salen de entrenamientos registrados en un repositorio aparte, no hay nada que pulsar en esa sección y nada de ella mueve hardware.',
   'Los archivos de una página de proyecto, el HTML con su CSS y su script, suman de 14 a 18 KB comprimidos (medido sobre el paquete construido el 15 de diciembre de 2026), y ninguno carga un framework ni una fuente web.',
   'Las 20 páginas en inglés y árabe se abrieron con un ancho de móvil de 390 píxeles el 16 de diciembre de 2026 sin un solo error de consola y sin desplazamiento lateral; la más lenta terminó de cargar en 0,7 segundos. Las páginas de los demás idiomas se abrieron a 390 y a 1280 píxeles el mismo día, también sin errores de consola y sin desplazamiento lateral.',
   'El texto de las 20 páginas en inglés y árabe mide al menos 4,8 a 1 contra su fondo en el tema claro y 5,9 a 1 en el oscuro, comprobado elemento por elemento el 16 de diciembre de 2026; el umbral AA para el texto corrido es 4,5 a 1.',
   'Los 228 botones, enlaces y campos de las siete páginas principales llevan todos un nombre que un lector de pantalla puede leer (comprobado el 16 de diciembre de 2026).'],
  labels=dict(problem='El problema, desde el lado del usuario',
    does='Qué hace hoy',
    measured='Qué se midió el 15 y el 16 de diciembre de 2026',
    missing='Qué falta'),
  items=[
   dict(name='Innovator', kind='Búsqueda de estado de la técnica sobre el registro Crossref',
    problem='Antes de dedicar meses a una idea necesito saber qué existe ya. El registro es gratis pero incómodo, y lo que guardo es una carpeta de PDF que no puedo volver a buscar. Lo que necesito es una búsqueda que pueda acotar por fecha y por tipo, y una lista de los artículos que elegí con una nota de cómo los encontré.',
    does=['Busca en todo el registro Crossref desde la página, 189.934.018 registros cuando se comprobó el 16 de diciembre de 2026, con un rango de fecha de publicación, un tipo de registro, un orden (más reciente, más antiguo, más relevante, más citado) y 20, 50 o 100 resultados por búsqueda.',
     'Muestra cuántas veces se ha citado cada registro y abre un solo registro a partir de un DOI pegado.',
     'Mantiene un expediente entre visitas, con borrado línea a línea, y anota cada búsqueda en un registro que va en la descarga .txt junto al expediente; cualquier línea del registro se vuelve a ejecutar con un toque.',
     'Descarga el expediente como texto plano, como CSV o como un archivo .ris que abre un gestor de referencias.',
     'Vuelve a ejecutar una búsqueda desde su enlace y la lee otra vez al abrir el enlace.'],
    measured=['20 registros devueltos en 448 ms en inglés y 235 ms en árabe; 50 registros en 698 ms.',
     'En una búsqueda ordenada por citas, 20 de 20 resultados traían recuento de citas, y los tres primeros tenían 5.994, 4.474 y 3.693 citas.',
     'Un DOI pegado se resolvió a su único registro; un DOI que no existe devolvió un mensaje de error y dejó la búsqueda usable.',
     'Un enlace de búsqueda volvió a ejecutar la misma consulta después de abrir la página desde otra página.',
     'En una muestra de 50 registros, del más reciente al más antiguo, todos traían DOI, 2 traían resumen de Crossref y 1 tenía recuento de citas: los resúmenes y las citas aparecen donde el registro los tiene, no en todas partes.'],
    missing=['Ningún registro de patentes. Piden una clave registrada y los gratuitos rechazan las consultas automatizadas, así que la página enlaza al público en vez de fingir una búsqueda.',
     'Sin texto completo y sin comparación de reivindicaciones, así que no puede dar un dictamen de novedad. Solo lee metadatos de Crossref.',
     'Hasta 100 resultados por búsqueda y sin paginación más allá; sin listas guardadas y sin sincronización entre dispositivos.']),
   dict(name='GenoPedia', kind='Registros de proteínas humanas de UniProt',
    problem='Necesito saber qué hace una proteína, dónde está y cómo es su secuencia, y lo necesito en un solo sitio en vez de en seis pestañas. El registro es la fuente autorizada; leerlo es la parte lenta.',
    does=['Busca registros revisados de proteínas humanas en UniProt, con un interruptor para incluir entradas sin revisar y 10, 25 o 50 resultados por búsqueda.',
     'Lee un registro dentro de la página: función, subunidad, localización, enfermedades asociadas, tejido, cofactor, inducción, modificaciones, familia, la advertencia propia de UniProt, palabras clave, la secuencia numerada, estructuras PDB, AlphaFold y referencias principales.',
     'Copia la secuencia y la descarga en FASTA, copia el registro entero como texto plano, abre un registro directamente desde un identificador y guarda los últimos seis registros abiertos como fichas.',
     'Compara el registro abierto con un segundo identificador, campo por campo: gen, longitud, peso molecular, estado de revisión, función, dónde se encuentra, enfermedades asociadas y estructuras conocidas.'],
    measured=['El registro de p53 mostró 13 secciones, 6 referencias con título, 161 enlaces a PubMed, 8 estructuras PDB y 1 entrada de AlphaFold, para una secuencia de 393 aminoácidos.',
     'El registro de la hemoglobina beta mostró 11 secciones etiquetadas en la página árabe.',
     'Una búsqueda de «hemoglobin» devolvió 10 registros humanos; un identificador escrito en la casilla abrió su registro en unos tres segundos.',
     'Comparar la hemoglobina alfa (P69905) con la beta (P68871) rellenó ocho filas de una vez: HBA1, HBA2 frente a HBB; 142 frente a 147 aminoácidos; 15.258 frente a 15.998 Da; 356 estructuras PDB frente a 350, con un modelo AlphaFold para cada una; y las enfermedades asociadas listadas para las dos.'],
    missing=['Sin interpretación de variantes, sin visor de estructura, sin referencias cruzadas de rutas metabólicas y sin ninguna afirmación clínica.',
     'El texto del registro sigue en inglés porque así lo publica UniProt; las etiquetas están traducidas.',
     'Hasta 50 resultados por búsqueda y sin paginación más allá; sin listas guardadas.']),
   dict(name='HomzDoctor', kind='Una ficha estructurada que termina en una página para el médico',
    problem='Yo sé mi historia, pero no sé contarla en el orden que el médico necesita, así que los primeros minutos de la consulta se van en preguntas que podría haber respondido antes de llegar.',
    does=['Pregunta los campos que pregunta un médico: franja de edad, sexo, motivo principal, duración, inicio, intensidad, qué lo empeora o lo mejora, otros síntomas, medicamentos, alergias, enfermedades crónicas y lo que el paciente ya tiene.',
     'Construye un resumen ordenado y lo imprime en una sola página; el borrador vuelve después de cerrar la página, y hasta diez casos quedan guardados en el navegador y se descargan como un solo archivo de texto.'],
    measured=['Una ficha rellenada produjo un resumen de 27 líneas en inglés y de 27 líneas en árabe.',
     'El borrador volvió tras recargar la página con la franja de edad y el motivo intactos.',
     'El resumen lleva ocho partes y termina con tres preguntas para llevar a la consulta.'],
    missing=['Sin diagnóstico, sin triaje y sin puntuación de gravedad; la página lo dice en cada pantalla.',
     'Sin directorio de médicos en el formulario; diez casos como máximo, y se quedan en este navegador hasta que descargas el archivo tú mismo. Enviar un caso a la página de revisión es el único paso que lo guarda en el servidor, y los casos caducan a los 120 días.',
     'El botón de imprimir está conectado y todos los selectores de la hoja de estilos de impresión coinciden con el resumen cuando se construye (comprobado en la página en vivo el 15 de diciembre de 2026); la maquetación en papel no se ha visto en una vista previa de impresión.']),
   dict(name='ProCAD', kind='Medición y seccionado de una malla dental en el navegador',
    problem='Cuando alguien me manda un archivo de corona necesito sus dimensiones, su volumen y una sección a la altura que yo elija. Un visor me enseña la forma y se detiene ahí.',
    does=['Abre tu propio .stl (binario o ASCII) o .obj y mide extensión, volumen, área de superficie y número de triángulos a partir del archivo.',
     'Dice si la malla está cerrada, porque una malla abierta solo tiene un volumen aproximado.',
     'Corta a cualquier altura, informa del área, el perímetro, el ancho y la profundidad del corte, dibuja el corte sobre la malla y otra vez desde arriba a escala, descarga las cifras como archivo de texto y el contorno como SVG 1:1 en milímetros.',
     'Comprueba su propia aritmética contra un cubo y una esfera, cuyas respuestas se conocen de forma exacta, y muestra cuánto se desvía.'],
    measured=['La corona de ejemplo midió 9,3 × 8,6 × 9,3 mm, 2.944 triángulos, 425 mm³ y 288 mm², sobre una malla cerrada sin bordes abiertos.',
     'Un corte a 2,1 mm dio 56,5 mm² de área y 26,7 mm de perímetro; al 30 por ciento de la altura, 59,5 mm² y 27,4 mm.',
     'Un STL binario subido se midió en 4 triángulos y 167 mm³; un archivo que no es una malla se rechazó con un mensaje y la malla anterior siguió en pantalla.',
     'Un STL de 51.200 triángulos de una esfera de 10 mm (2,5 MB) se abrió y se midió en 393 ms: volumen 4.187 mm³ frente a 4.189 de la esfera exacta, superficie 1.256 mm² frente a 1.257, corte medio 314,1 mm² frente a 314,2. La comprobación de malla cerrada marcó los cuatro bordes abiertos que tiene la esfera generada, y la página llamó aproximado al volumen.',
     'La comprobación dentro de la página midió un cubo de 20 mm en exactamente 8.000 mm³ y 2.400 mm², y una esfera de 3.968 triángulos y 10 mm de radio en 4.132 mm³ frente a 4.189 de la esfera exacta (1,4 % por debajo), 1.254 mm² frente a 1.257.',
     'El corte más ancho se exportó como SVG 1:1: 11,3 mm de lado con 1 mm de margen (el corte de 9,3 mm más 2), 129 puntos, y un área de contorno que coincidió con los 62,8 mm² que la página informó para el mismo corte hasta el 0,01 %.'],
    missing=['Sin edición, sin operaciones booleanas, sin exportación STL y sin biblioteca de dientes. El SVG lleva el contorno de un corte, no el sólido.',
     'Sin ajuste ni valoración clínica: las medidas están en milímetros del modelo, y la página dice que no son una medida clínica.',
     'Sin escáner y sin datos de pacientes.']),
   dict(name='Brújula aduanera', kind='Tipos arancelarios egipcios publicados, con hoja de trabajo',
    problem='Antes de cotizar un envío necesito el tipo publicado para el código correcto, con la página del boletín de la que sale, y necesito mantener juntas las líneas de un envío. No necesito otro número que no pueda defender.',
    does=['Busca en un conjunto registrado de líneas arancelarias por código, en árabe e inglés, y muestra el tipo con su página del boletín, su fecha de vigencia y la fecha en que se leyó el tipo.',
     'Calcula el valor en aduana a partir de factura, transporte y seguro, y muestra la aritmética.',
     'Reúne líneas en una hoja de trabajo con el valor en aduana total y la descarga en CSV.'],
    measured=['21 líneas arancelarias registradas, cada una con su página del boletín y su fecha de vigencia; los tipos se leyeron del arancel el 12 de diciembre de 2026.',
     'En la página árabe, «قهوة» devolvió las seis líneas de café, «٠٩٠١» devolvió la partida 09.01 y «شاشة» devolvió el portátil y las dos líneas de módulos de pantalla.',
     'Una hoja de dos líneas sumó 37.000,00 EGP de valor en aduana y se descargó como CSV.'],
    missing=['Sin derechos, IVA ni coste final, por diseño: el importe debido sale de la declaración y de la valoración.',
     '21 líneas registradas, no el arancel completo, y sin consulta en vivo a Nafeza porque no hay API pública.',
     'Sin asesoramiento de clasificación y sin vínculo con la Autoridad Aduanera Egipcia ni con ningún organismo público.']),
   dict(name='Cirugía robótica', kind='Segmentación de tejido e instrumentos, entrenada con vídeo quirúrgico público y medida',
    problem='Tengo una base de código de seguridad y simulación sin la mitad que aprende: los adaptadores no leían ningún archivo, el preentrenador calculaba una estadística y nunca optimizaba, y la tubería puntuaba 0,0 contra su propio umbral de 0,60. No puedo saber si algo de eso vale algo hasta que un modelo se entrene con vídeo quirúrgico real y haya una cifra que lo acompañe, y una distancia.',
    does=['Entrena una red de segmentación pequeña, una U-Net de 535.997 parámetros en la que cada capa es una convolución, un pooling o un sobremuestreo por vecino más cercano, sobre tres conjuntos públicos bajo sus licencias registradas: 8.080 fotogramas laparoscópicos de 17 vídeos de colecistectomía con máscaras de 13 clases (CholecSeg8k, CC BY-NC-SA 4.0), 590 fotogramas de endoscopia digestiva con máscaras de instrumentos (Kvasir-Instrument) y 598 radiografías dentales panorámicas con polígonos por diente (CC0).',
     'Divide por vídeo en el conjunto laparoscópico, así que los dos vídeos de prueba nunca se vieron en el entrenamiento, y por imagen en los dos conjuntos de una sola fuente.',
     'Exporta el modelo entrenado como pesos int8 y lo vuelve a ejecutar en NumPy sin ningún framework, y luego comprueba que los dos caminos dan la misma respuesta.',
     'Entrena una política de alcance por aprendizaje por refuerzo sobre un brazo plano de dos eslabones en simulación, porque el único conjunto público con cinemática real de robot exige una declaración firmada de uso académico.'],
    measured=['Todo ello registrado en el repositorio del proyecto el 16 de diciembre de 2026, desde una sola Tesla T4: la ejecución de referencia tardó 1 hora 35 minutos para 4.240 fotogramas de entrenamiento a 320 por 320 durante 60 épocas.',
     'Segmentación laparoscópica de 13 clases en los dos vídeos reservados: IoU medio 0,2209, exactitud por píxel 0,6215. Etiquetar fondo en todas partes puntuaría 0,8524 de exactitud por píxel, así que en esa medida el modelo es peor que no hacer nada; su IoU medio está por encima del del predictor trivial (unos 0,07), que es la cifra que dice que aprendió algo. Ninguna de las dos cifras es buena.',
     'Tres ejecuciones con la misma división: 1.430 fotogramas a 160 píxeles puntuaron 0,1608; 3.250 fotogramas a 160 puntuaron 0,1979; 4.240 fotogramas a 320 con muestreo equilibrado por clase puntuaron 0,2209. La resolución y el muestreo lo movieron; la duración del entrenamiento no. La dispersión entre ejecuciones es de unas más menos 0,01.',
     'Instrumento en endoscopia digestiva: IoU 0,473 y Dice 0,642. Dientes: IoU 0,507 y Dice 0,673.',
     'Torch frente al camino int8 en NumPy sobre cuatro fotogramas reservados: el 95,0 %, el 95,2 %, el 95,9 % y el 95,1 % de los píxeles obtienen la clase idéntica, media 95,32 %. Los pesos ocupan 720.215 bytes en 36 tensores, y la comprobación de hash se ejecutó en un contenedor limpio con todos los sockets desactivados.',
     'Aprendizaje por refuerzo en 200 episodios de evaluación: la política aprendida alcanza el objetivo en el 3,5 % de los episodios frente al 2,0 % de acciones aleatorias, obtiene un retorno medio de -79,1 frente a -123,7 y reduce la distancia final al objetivo un 35 %. Con 200 episodios la diferencia en tasa de éxito no es estadísticamente significativa.'],
    missing=['La distancia a un quirófano, en una frase: un modelo de segmentación que informe a un cirujano tiene que acertar en los noventa altos y no en una quinta parte del camino, y nada de esto se ha puntuado nunca contra un objetivo clínico, solo contra solapamiento de píxeles en vídeos reservados.',
     'Dos huecos declarados en vez de filas rellenadas: no existe un corpus quirúrgico veterinario público y etiquetado de tamaño usable, y JIGSAWS, el único conjunto público con cinemática real de da Vinci, exige una declaración de uso académico firmada por el investigador, y por eso la mitad de aprender a moverse entrena con un brazo de juguete sin tejido, sin fuerza y sin modelo de contacto.',
     'Nada de esto mueve hardware, y el modelo aprendido queda fuera de cualquier bucle de control por diseño: un robot necesitaría una capa de movimiento determinista con límites duros y un controlador de seguridad independiente capaz de parar el brazo sin preguntar al modelo.',
     'Sin datos de varios centros, sin consentimiento ni aprobación ética, sin acuerdo entre anotadores y sin expediente regulatorio. Los conjuntos quirúrgicos son no comerciales o están en manos de sus autores, y los pesos viven en un repositorio privado porque no se ha decidido nada sobre publicarlos.'])])

BRIEF_CLOSING = dict(title='Lo que esta página no muestra',
  items=['Ninguna entrevista con usuarios. Los enunciados del problema son nuestra lectura del lado del usuario, y la página lo dice en vez de presentarlos como investigación.',
   'Sin tamaño de mercado, sin precios, sin modelo de ingresos y sin plan de producto.',
   'Sin base de datos de clientes y sin seguimiento de uso. Un pequeño almacén guarda la cuenta de médico y los casos enviados a revisión, y los casos caducan a los 120 días.',
   'Sin ninguna afirmación clínica. Las cifras de cirugía robótica son solapamiento de píxeles en vídeo público reservado y una tarea de alcance simulada, y la página dice a qué distancia está eso de un quirófano en vez de insinuar que está cerca.'])


# Labels added after this module was written (the customs rewrite and the
# medicine list). Each key goes where the English copy keeps it, label or demo
# string, sorted so every module appends in the same order.
PROJECTS['customs']['t'].update(dict(
    chapter_not_covered="El capítulo {chapter} no está en este almacén, que contiene {n} líneas de los capítulos {chapters}. Eso es nuestra cobertura, no una afirmación sobre el arancel: un código fuera de ella no está cubierto aquí y no se sustituye ninguna tasa.",
    cite_label="Cita",
    comp_duty="Arancel de importación",
    comp_vat="IVA",
    dest_label="País importador",
    drug_list_label="Sugerencias de nombre de medicamento",
    drug_none="Ningún nombre del diccionario empieza así. Escríbelo como texto libre; que un producto falte en el diccionario no prueba que no exista.",
    drug_note="Solo nombres. Un diccionario de productos del directorio de medicamentos <bdi dir=\"ltr\">openFDA</bdi> de la FDA de EE. UU., instantánea <bdi dir=\"ltr\">{coverage}</bdi>. Esto no es orientación clínica: sin dosis, sin indicaciones, sin interacciones, sin consejo, y nada de esto se comprueba contra este caso. Los nombres comerciales son estadounidenses; los egipcios difieren, así que lee la caja. <bdi dir=\"ltr\">openFDA</bdi> declara que sus datos no están validados para decisiones clínicas. Los datos de <bdi dir=\"ltr\">openFDA</bdi> son de dominio público bajo <bdi dir=\"ltr\">CC0 1.0</bdi>, que es lo que nos permite publicarlos. Códigos <bdi dir=\"ltr\">RxCUI</bdi> por cortesía de la U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> no es responsable de este producto y no lo respalda.",
    eg_note='Egipto: el arancel publicado completo, 8.868 líneas en 97 capítulos, con 17.700 tipos publicados, de la Autoridad Aduanera Egipcia, recuperado el 17 de diciembre de 2026. Una consulta abre la página de la propia autoridad.',
    extract_chapters="Capítulos cubiertos: {list}",
    extract_dated="Extracto del arancel publicado tomado el {date} a las {time}",
    extract_headings="Partidas cubiertas: {list}",
    extract_named="Extracto publicado: {tag}",
    in_force="En vigor",
    loaded_note="Cargado: {n} en {chapters}. Publicación efectiva desde {eff}. {extract}. Cada tasa de abajo lleva su propio origen, fecha de efecto y estado, con el editor y la licencia.",
    loaded_partial_note="Cargado hasta ahora: {n} en {chapters}, y el resto del arancel aún no se ha leído. Publicación efectiva desde {eff}. {extract}. Cada tasa de abajo lleva su propio origen, fecha de efecto y estado, con el editor y la licencia.",
    no_desc="Sin descripción para esta línea en este extracto; el código es el identificador del editor.",
    not_found="Ese código no está en el capítulo cargado. No se sustituye ninguna tasa.",
    not_in_force="Todavía no en vigor, desde el {date}",
    not_loaded_body="Aún no hemos cargado un arancel oficial de {country}, y no mostramos una tasa HS6 que quizá no podamos publicar.",
    not_loaded_title="Sin arancel cargado para este país",
    origin_all="Todos los orígenes",
    origin_only="Solo {scope}",
    prefix_note="El arancel se fija en la línea de ocho dígitos {code}; esa es la tasa mostrada.",
    r_eff_store="Efectiva desde",
    r_origin="Ámbito de origen",
    r_rate_pref="Tasa preferencial",
    total_all_markets="(todos los mercados)",
    confirm_q="Escribiste palabras, así que esta línea se ha emparejado por ti: {code} — {desc}. ¿Es lo que vas a importar?",
    confirm_yes="Sí, esa es la línea",
    confirm_no='No, esa no es la línea',
    download_btn='Descargar la nota de esta línea (.txt)',
    excl_title="Lo que esta estimación no cubre",
    estimate_kind="Una estimación a partir de la línea publicada. No es una declaración ni un criterio.",
    sheet_local="Guardado solo en este navegador, en este dispositivo. Bórralo con el botón de abajo al terminar.",
    sheet_unknown="Mercado desconocido (guardado antes de que la hoja registrara mercados)",
    save_failed="Este navegador no ha querido guardar la hoja, así que la línea solo está en esta pantalla. Descargue el CSV para conservarla.",
    cleared_all="Hoja borrada en este dispositivo.",
    bad_number="Ese no es un número que pueda usar: escriba un importe en dígitos, con dos decimales como máximo y no negativo.",
    r_rate_col2="Tasa de la columna 2 (relaciones comerciales no normales)",
    regime_mfn="General (NMF)",
    regime_col2="Columna 2 (relaciones comerciales no normales)",
    regime_pref="Preferencial",
    regime_add="Derecho adicional",
    rates_one="tasa publicada",
    rates_many="tasas publicadas",
    r_status="Estado",
    scope_as_published="según publicación",
    scope_most_favoured_nation="nación más favorecida",
    source_tag="Etiqueta de origen <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Escribe un código, o describe la mercancía y pulsa «Léelo».",
))
I18N['customs'].update(dict(
    chapter_not_covered="El capítulo {chapter} no está en este almacén, que contiene {n} líneas de los capítulos {chapters}. Eso es nuestra cobertura, no una afirmación sobre el arancel: un código fuera de ella no está cubierto aquí y no se sustituye ninguna tasa.",
    comp_duty="Arancel de importación",
    comp_vat="IVA",
    dest_label="País importador",
    drug_list_label="Sugerencias de nombre de medicamento",
    drug_none="Ningún nombre del diccionario empieza así. Escríbelo como texto libre; que un producto falte en el diccionario no prueba que no exista.",
    drug_note="Solo nombres. Un diccionario de productos del directorio de medicamentos <bdi dir=\"ltr\">openFDA</bdi> de la FDA de EE. UU., instantánea <bdi dir=\"ltr\">{coverage}</bdi>. Esto no es orientación clínica: sin dosis, sin indicaciones, sin interacciones, sin consejo, y nada de esto se comprueba contra este caso. Los nombres comerciales son estadounidenses; los egipcios difieren, así que lee la caja. <bdi dir=\"ltr\">openFDA</bdi> declara que sus datos no están validados para decisiones clínicas. Los datos de <bdi dir=\"ltr\">openFDA</bdi> son de dominio público bajo <bdi dir=\"ltr\">CC0 1.0</bdi>, que es lo que nos permite publicarlos. Códigos <bdi dir=\"ltr\">RxCUI</bdi> por cortesía de la U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> no es responsable de este producto y no lo respalda.",
    eg_note='Egipto: el arancel publicado completo, 8.868 líneas en 97 capítulos, con 17.700 tipos publicados, de la Autoridad Aduanera Egipcia, recuperado el 17 de diciembre de 2026. Una consulta abre la página de la propia autoridad.',
    extract_chapters="Capítulos cubiertos: {list}",
    extract_dated="Extracto del arancel publicado tomado el {date} a las {time}",
    extract_headings="Partidas cubiertas: {list}",
    extract_named="Extracto publicado: {tag}",
    in_force="En vigor",
    loaded_note="Cargado: {n} en {chapters}. Publicación efectiva desde {eff}. {extract}. Cada tasa de abajo lleva su propio origen, fecha de efecto y estado, con el editor y la licencia.",
    loaded_partial_note="Cargado hasta ahora: {n} en {chapters}, y el resto del arancel aún no se ha leído. Publicación efectiva desde {eff}. {extract}. Cada tasa de abajo lleva su propio origen, fecha de efecto y estado, con el editor y la licencia.",
    no_desc="Sin descripción para esta línea en este extracto; el código es el identificador del editor.",
    not_found="Ese código no está en el capítulo cargado. No se sustituye ninguna tasa.",
    not_in_force="Todavía no en vigor, desde el {date}",
    not_loaded_body="Aún no hemos cargado un arancel oficial de {country}, y no mostramos una tasa HS6 que quizá no podamos publicar.",
    not_loaded_title="Sin arancel cargado para este país",
    origin_all="Todos los orígenes",
    origin_only="Solo {scope}",
    prefix_note="El arancel se fija en la línea de ocho dígitos {code}; esa es la tasa mostrada.",
    r_eff_store="Efectiva desde",
    r_origin="Ámbito de origen",
    r_rate_pref="Tasa preferencial",
    total_all_markets="(todos los mercados)",
    confirm_q="Escribiste palabras, así que esta línea se ha emparejado por ti: {code} — {desc}. ¿Es lo que vas a importar?",
    confirm_yes="Sí, esa es la línea",
    confirm_no='No, esa no es la línea',
    excl_title="Lo que esta estimación no cubre",
    estimate_kind="Una estimación a partir de la línea publicada. No es una declaración ni un criterio.",
    sheet_local="Guardado solo en este navegador, en este dispositivo. Bórralo con el botón de abajo al terminar.",
    sheet_unknown="Mercado desconocido (guardado antes de que la hoja registrara mercados)",
    save_failed="Este navegador no ha querido guardar la hoja, así que la línea solo está en esta pantalla. Descargue el CSV para conservarla.",
    cleared_all="Hoja borrada en este dispositivo.",
    bad_number="Ese no es un número que pueda usar: escriba un importe en dígitos, con dos decimales como máximo y no negativo.",
    r_rate_col2="Tasa de la columna 2 (relaciones comerciales no normales)",
    regime_mfn="General (NMF)",
    regime_col2="Columna 2 (relaciones comerciales no normales)",
    regime_pref="Preferencial",
    regime_add="Derecho adicional",
    rates_one="tasa publicada",
    rates_many="tasas publicadas",
    r_status="Estado",
    scope_as_published="según publicación",
    source_tag="Etiqueta de origen <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Escribe un código, o describe la mercancía y pulsa «Léelo».",
))
PROJECTS['homzdoctor']['t'].update(dict(
    drug_list_label="Sugerencias de nombre de medicamento",
    drug_note="Solo nombres. Un diccionario de productos del directorio de medicamentos <bdi dir=\"ltr\">openFDA</bdi> de la FDA de EE. UU., instantánea <bdi dir=\"ltr\">{coverage}</bdi>. Esto no es orientación clínica: sin dosis, sin indicaciones, sin interacciones, sin consejo, y nada de esto se comprueba contra este caso. Los nombres comerciales son estadounidenses; los egipcios difieren, así que lee la caja. <bdi dir=\"ltr\">openFDA</bdi> declara que sus datos no están validados para decisiones clínicas. Los datos de <bdi dir=\"ltr\">openFDA</bdi> son de dominio público bajo <bdi dir=\"ltr\">CC0 1.0</bdi>, que es lo que nos permite publicarlos. Códigos <bdi dir=\"ltr\">RxCUI</bdi> por cortesía de la U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> no es responsable de este producto y no lo respalda.",
))
I18N['homzdoctor'].update(dict(
    drug_list_label="Sugerencias de nombre de medicamento",
    drug_none="Ningún nombre del diccionario empieza así. Escríbelo como texto libre; que un producto falte en el diccionario no prueba que no exista.",
    drug_note="Solo nombres. Un diccionario de productos del directorio de medicamentos <bdi dir=\"ltr\">openFDA</bdi> de la FDA de EE. UU., instantánea <bdi dir=\"ltr\">{coverage}</bdi>. Esto no es orientación clínica: sin dosis, sin indicaciones, sin interacciones, sin consejo, y nada de esto se comprueba contra este caso. Los nombres comerciales son estadounidenses; los egipcios difieren, así que lee la caja. <bdi dir=\"ltr\">openFDA</bdi> declara que sus datos no están validados para decisiones clínicas. Los datos de <bdi dir=\"ltr\">openFDA</bdi> son de dominio público bajo <bdi dir=\"ltr\">CC0 1.0</bdi>, que es lo que nos permite publicarlos. Códigos <bdi dir=\"ltr\">RxCUI</bdi> por cortesía de la U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> no es responsable de este producto y no lo respalda.",
))

# The hub names the sixth project and says what it is: an early shell.
HOME.update(dict(sixth="Un sexto proyecto, DentaLoop, es un armazón temprano y lo dice: el render es real, la canalización aún no está construida. <a href=\"/es/dentaloop/\">Abrir DentaLoop</a>."))

# The Innovator claims panel is built on feat/innovator-groq. Its strings sit in
# the same dict as the rest of the page, so the panel is translated the day it lands.
I18N['innovator'].update(dict(
    cl_title='Reivindicaciones a partir de un resumen',
    cl_note='Escribe el resumen, lee las partes que nombra, revisa y corrige esa lista, y después escribe las reivindicaciones a partir de ella. No se reivindica nada de una parte que no esté en la lista.',
    cl_rule='Solo en inglés: el modelo lee inglés y las reivindicaciones vuelven en inglés para que una persona las revise.',
    cl_limit='Plan gratuito: unas 50 ejecuciones al día y después se detiene hasta las 00:00 UTC.',
    cl_label='El resumen (escríbelo en inglés)',
    cl_ph='Un secador solar con un canal de aire pasivo y una chimenea que fija el caudal',
    cl_read='Leer las partes',
    cl_clear='Borrar',
    cl_features='Partes que nombra el resumen',
    cl_features_hint='Cada parte lleva las palabras de las que salió. Corrige un nombre, quita una parte que el resumen no nombra, añade una que se le pasó y después escribe las reivindicaciones.',
    cl_write='Escribir reivindicaciones desde esta lista',
    cl_claims='Reivindicaciones',
    cl_checks='Comprobaciones',
    cl_legal='Un borrador para que lo revise una persona. No es una solicitud, ni una búsqueda de novedad, ni asesoramiento jurídico.',
    cl_need='Escribe primero el resumen.',
    cl_short='Es demasiado corto para leer partes. Describe el dispositivo en unas frases.',
    cl_reading='Leyendo las partes...',
    cl_refused='No se escribió ninguna reivindicación. {r}',
    cl_noparts='No se leyó ninguna parte de este resumen, así que no se escribió ninguna reivindicación.',
    cl_failed='El modelo no respondió, así que no se escribió nada. Inténtalo otra vez.',
    cl_writing='Escribiendo reivindicaciones desde tu lista...',
    cl_ready='Reivindicaciones escritas en {n} s.',
    cl_unchecked='Algunas comprobaciones no pasaron, y lo que falló está marcado abajo.',
    cl_unsourced='nombrado en las reivindicaciones pero no en el resumen: {l}',
    cl_truncated='se corta antes del final',
    cl_covers='recitado en la reivindicación {l}',
    cl_recites='recita: {l}',
    cl_nocover='no recitado en ninguna reivindicación',
    cl_allgood='Todas las partes de la lista están recitadas y nada de las reivindicaciones queda fuera del resumen.',
    cl_src_title='Investigación relacionada',
    cl_src_note='Busca en bases de datos públicas con unas pocas palabras públicas. No pegues el resumen: una invención no presentada no es pública, y un buscador es una divulgación.',
    cl_src_label='Palabras de búsqueda (públicas)',
    cl_src_ph='limpieza de polvo en paneles fotovoltaicos cepillo giratorio',
    cl_src_run='Buscar en fuentes',
    cl_src_busy='Buscando...',
    cl_src_patents='Patentes concedidas',
    cl_src_papers='Artículos',
    cl_src_sources='Fuentes',
    cl_src_nopatents='Ninguna coincidencia en el piloto local. Contiene {n} concesiones de limpieza de paneles fotovoltaicos, de {a} a {b}, y no es una búsqueda en todas las patentes.',
    cl_src_nopapers='Ningún artículo coincidió con esas palabras.',
    cl_src_papersfail='Las fuentes de artículos no respondieron, así que esto no es un resultado cero.',
    cl_src_ok='respondió',
    cl_src_failed='no respondió: {r}',
    cl_src_notconf='aún sin configurar',
    cl_src_coverage='{n} registros, de {a} a {b}',
    cl_src_needed='Escribe primero unas pocas palabras públicas de búsqueda.',
    cl_src_short='Usa de dos a ocho palabras cortas, no una descripción de la invención.',
    cl_src_fail='La consulta a las fuentes no respondió, así que no se añadió nada.',
))

# The defaults these pages fall back to when a dictionary is short. They are the
# same words the page already shows, so the fallback can never disagree with it.
I18N['customs'].update(dict(r_desc='Descripción', r_eff='Boletín vigente desde', r_rate='Tipo ordinario de importación', s_cif='Valor en aduana'))
I18N['homzdoctor'].update(dict(cases_title='Casos guardados'))
I18N['procad'].update(dict(svg_title='Sección de ProCAD', svg_desc='Contorno del corte, 1 mm = 1 unidad, visto desde arriba.'))

# The customs store prints five components; these name them for the reader.
I18N['customs'].update(dict(
    comp_title='Lo que cobra la frontera',
    comp_pref='Derecho preferencial',
    comp_table='Impuesto de tabla',
    comp_fixed='Cargo fijo',
    comp_safeguard='Derecho de salvaguardia',
    comp_excluded='El tipo de esta línea no está en el arancel que tenemos, así que no hay total. Excluido: ',
    comp_needs='Esta línea necesita {v} antes de dar cualquier cifra.',
))
I18N['customs'].update(dict(comp_outside='fuera de la base del impuesto y del IVA', comp_why='Por qué esta cifra'))
I18N['customs'].update(dict(comp_needs_cc='depende de la cilindrada (cc)'))
I18N['customs'].update(dict(
    ask_label='¿Qué vas a importar?',
    ask_ph='Un código, un enlace o el producto con tus palabras — por ejemplo: auriculares inalámbricos, 40 dólares, de China',
    ask_go='Léelo',
    ask_photo='Subir una foto',
    ask_photo_hint='Una foto no puede mostrar de qué están hechos los productos.',
    ask_photo_confirm='Si estos son los productos, confirma y el importe se calcula para esta línea.',
    ask_photo_line='Reconocido en una foto: {code} — {desc}.',
    ask_photo_yes='Son estos productos',
    ask_photo_no='No es este',
    ask_photo_pick='Elige la línea que corresponde a los productos, o escribe de qué están hechos.',
    ask_photo_fail='No se pudo leer ese archivo. Prueba con otra foto.',
    ask_hint='Una sola casilla — un código, un enlace de producto o una descripción — y «Léelo» muestra el tipo publicado de esa línea y, para Egipto, el valor en aduana de lo que introduces; los derechos los fija la declaración y la valoración, no esta página. Lee lo que escribiste y muestra el tipo publicado de esa línea y, para Egipto, el valor en aduana de lo que introduces. Los derechos los fija la declaración y la valoración, no esta página.',
    ask_line='Línea arancelaria',
    ask_desc='Descripción publicada',
    ask_estimate='Lo que cobra la aduana',
    ask_reading='Leyendo…',
    ask_nolink='No se pudo leer ese enlace: la tienda no responde a una petición desde un servidor, y eso pasa con AliExpress y Temu. Pega el título o la descripción del producto que ves en la página y leerá eso.',
    ask_noanswer='No se pudo leer como producto. Descríbelo con palabras, con el material o el uso, y lo intentará otra vez.',
    ask_choice='Varias líneas publicadas encajan. Elige una:',
    ask_offline='El servicio de lectura no respondió. La búsqueda por código de abajo sigue funcionando.',
))

I18N['customs'].update(dict(comp_input_cc='la cilindrada (cc)', comp_brackets='Tramos según la cilindrada: {v}'))
I18N['customs'].update(dict(ask_total='{total} sobre un valor en aduana de {value} ({pct}%)'))
I18N['customs'].update(dict(ask_partial='Algunos cargos de esta línea no se pudieron calcular, así que esto es lo calculado hasta ahora.'))
I18N['customs'].update(dict(ask_charges_total='Cargos totales'))
I18N['customs'].update(dict(ask_not_priced='sin precio en esta respuesta'))
I18N['customs'].update(dict(ask_landed_total='Valor en aduana mas cargos'))
I18N['customs'].update(dict(origin_under='tasa según'))

I18N['customs'].update(dict(
    fx_reading='Leyendo el tipo de cambio…', fx_read='leído {time}',
    fx_cif='Valor en aduana = {v} EGP, convertido a 1 {base} = {rate} EGP.',
    fx_caveat='Es un tipo de referencia. La declaración usa el tipo que fija la autoridad el día en que se declara, así que el valor declarado puede diferir.',
    fx_fail='No se pudo leer el tipo de cambio en vivo, así que el valor no se convirtió. Inténtalo otra vez o escribe el valor en EGP.'))

I18N['customs'].update(dict(ask_country_ready='Este país todavía no tiene precio calculado. Sus tipos publicados están abajo; el importe es solo para Egipto por ahora, porque solo Egipto tiene todos los componentes que necesita un total.'))


# A reading that fails says so in this language, from the code the engine sends.
I18N['customs'].update(dict(
    ask_photo_bad='Ese archivo no es una imagen que esta página pueda leer. Use una foto JPEG, PNG o WebP de 2 MiB o menos, o describa el producto con palabras.',
    ask_photo_none='La foto no mostraba un producto, así que no se buscó ninguna línea. Descríbalo con palabras.',
    ask_invalid_code="Ese código arancelario no es válido. Revise los dígitos e inténtelo de nuevo.",
    ask_chapter_unavailable="No se pudo cargar el capítulo de ese código. No se aplicó ningún tipo sustitutivo.",
    ask_read_failed="No se pudo leer esta solicitud. Revise lo introducido o busque por código más abajo.",
    ask_photo_off="La lectura de fotos no está disponible ahora. Pruebe a describir el producto con palabras."))

# Innovator: the concept panel, its labels, and the retired patent-draft keys.

PROJECTS['innovator']['t'].update(dict(
    cc_abs='solo resumen',
    cc_based='Construido a partir de la técnica anterior de arriba',
    cc_chars='{n} caracteres',
    cc_clear='Borrar selección',
    cc_dropped='Se descartaron {n} conceptos porque no citaban ninguno de los registros marcados o estaban incompletos.',
    cc_failed='Los conceptos no llegaron. Inténtalo de nuevo.',
    cc_field_label='Qué vas a construir y para qué',
    cc_field_ph='Un cepillo de limpieza de paneles que un taller pueda fabricar',
    cc_fig_open='abrir figura',
    cc_figs='Figuras del artículo original',
    cc_full='texto completo',
    cc_no_model='El modelo no está vinculado a esta implementación, así que no se escribió ningún concepto.',
    cc_no_text='Ninguno de los registros marcados tiene texto completo o resumen gratuito que podamos leer, así que no se escribió ningún concepto.',
    cc_none='sin texto',
    cc_note='Marca hasta ocho registros arriba y combínalos. Cada concepto se construye a partir de esos registros, los cita y dice dónde se usaría. No es una búsqueda de novedad ni una solicitud de patente. Los conceptos vuelven en inglés.',
    cc_novelty='Novedad no evaluada. Libertad de explotación no evaluada.',
    cc_parts='Piezas',
    cc_ready='{n} conceptos, construidos a partir de la técnica anterior marcada.',
    cc_run='Combinar los registros marcados en conceptos',
    cc_running='Leyendo {n} registros y escribiendo los conceptos…',
    cc_cost='Al pulsar se envían {n} registros y {chars} caracteres a un modelo, que escribe de tres a cinco conceptos en una sola llamada. Esa llamada sale del cupo gratuito de modelos de este sitio, que es compartido y se renueva una vez al día a las 02:00 de El Cairo. Esta página no puede leer cuánto queda. Si se ha agotado, la respuesta lo dice y no se escribe nada.',
    cc_send_preview='Se envían {n} registros y {chars} caracteres de texto; {k} de ellos son más largos de lo que un registro puede enviar, así que se omite su final.',
    iv_doi_outside='Este registro es de {d}, fuera del rango que fijaste. Se muestra porque lo pediste por su número.',
    cc_sch_alt='Esquema de las piezas nombradas en este concepto',
    cc_schematic='Esquema ilustrativo. No a escala. No es un plano de fabricación.',
    cc_sources='Qué leyó el modelo',
    cc_steps='Pasos de montaje',
    cc_title='Conceptos a partir de los registros que marques',
    cc_use='Dónde se usa',
    cc_warn='Este concepto usa lenguaje de novedad. No es una conclusión de novedad.',
    more='Mostrar más',
    oa='copia de acceso abierto',
    pick='Elegir',
    date_conflict_line='los registros no coinciden en esta fecha, así que no se imprime ninguna como acordada', prec_day='día', prec_month='mes', prec_year='año', prec_label='precisión', date_conflict='los registros no coinciden en esta fecha', date_unknown='no hay fecha de publicación en el registro', state_retracted='retirada: el registro indica que este hallazgo fue retirado', state_corrected='corregida: el registro indica una corrección de esta entrada', ris_note='En el archivo RIS, M3 (tipo de documento) queda vacío cuando el registro no envía el tipo; el tipo suele ser la última parte del número de publicación, como B1 en EP0328049B1.', src_answered='respondió', src_no_answer='no respondió', src_line='Registros en esta búsqueda', pick_meta='Solo metadatos: no hay texto legible, así que no se puede seleccionar', pick_retracted='Retirada, así que no se puede seleccionar', pick_one='Elegir {s}',
    results_source_one='1 fuente respondió',
    results_sources='{n} fuentes respondieron',
    sel_count='{n} elegidos',
    sel_max='Ocho registros a la vez. Desmarca uno primero.',
    sel_none='Marca resultados para combinarlos.',
    src_failed='no respondió ({s})',
    src_matches='{n} coincidencias',
    src_returned='{n} en esta página',
))
I18N['innovator'].update(dict(
    cc_abs='solo resumen',
    cc_based='Construido a partir de la técnica anterior de arriba',
    cc_chars='{n} caracteres',
    cc_dropped='Se descartaron {n} conceptos porque no citaban ninguno de los registros marcados o estaban incompletos.',
    cc_failed='Los conceptos no llegaron. Inténtalo de nuevo.',
    cc_fig_open='abrir figura',
    cc_figs='Figuras del artículo original',
    cc_full='texto completo',
    cc_img_allowance='La cuota gratuita de imágenes de hoy está agotada. Se muestra el esquema rotulado.',
    cc_img_alt='Ilustración de {s}',
    cc_img_loading='Dibujando una ilustración de este concepto…',
    cc_img_note='Una ilustración del concepto, no un plano de ingeniería, y no a escala.',
    cc_img_unavailable='El servicio de imágenes no está disponible hoy. Se muestra el esquema rotulado.',
    cc_no_model='El modelo no está vinculado a esta implementación, así que no se escribió ningún concepto.',
    cc_no_text='Ninguno de los registros marcados tiene texto completo o resumen gratuito que podamos leer, así que no se escribió ningún concepto.',
    cc_none='sin texto',
    cc_novelty='Novedad no evaluada. Libertad de explotación no evaluada.',
    cc_parts='Piezas',
    cc_ready='{n} conceptos, construidos a partir de la técnica anterior marcada.',
    cc_running='Leyendo {n} registros y escribiendo los conceptos…',
    cc_cost='Al pulsar se envían {n} registros y {chars} caracteres a un modelo, que escribe de tres a cinco conceptos en una sola llamada. Esa llamada sale del cupo gratuito de modelos de este sitio, que es compartido y se renueva una vez al día a las 02:00 de El Cairo. Esta página no puede leer cuánto queda. Si se ha agotado, la respuesta lo dice y no se escribe nada.',
    cc_send_preview='Se envían {n} registros y {chars} caracteres de texto; {k} de ellos son más largos de lo que un registro puede enviar, así que se omite su final.',
    iv_doi_outside='Este registro es de {d}, fuera del rango que fijaste. Se muestra porque lo pediste por su número.',
    cc_sch_alt='Esquema de las piezas nombradas en este concepto',
    cc_schematic='Esquema ilustrativo. No a escala. No es un plano de fabricación.',
    cc_sources='Qué leyó el modelo',
    cc_steps='Pasos de montaje',
    cc_use='Dónde se usa',
    cc_warn='Este concepto usa lenguaje de novedad. No es una conclusión de novedad.',
    more='Mostrar más',
    oa='copia de acceso abierto',
    pick='Elegir',
    date_conflict_line='los registros no coinciden en esta fecha, así que no se imprime ninguna como acordada', prec_day='día', prec_month='mes', prec_year='año', prec_label='precisión', date_conflict='los registros no coinciden en esta fecha', date_unknown='no hay fecha de publicación en el registro', state_retracted='retirada: el registro indica que este hallazgo fue retirado', state_corrected='corregida: el registro indica una corrección de esta entrada', ris_note='En el archivo RIS, M3 (tipo de documento) queda vacío cuando el registro no envía el tipo; el tipo suele ser la última parte del número de publicación, como B1 en EP0328049B1.', src_answered='respondió', src_no_answer='no respondió', src_line='Registros en esta búsqueda', pick_meta='Solo metadatos: no hay texto legible, así que no se puede seleccionar', pick_retracted='Retirada, así que no se puede seleccionar', pick_one='Elegir {s}',
    results_source_one='1 fuente respondió',
    results_sources='{n} fuentes respondieron',
    sel_count='{n} elegidos',
    sel_max='Ocho registros a la vez. Desmarca uno primero.',
    sel_none='Marca resultados para combinarlos.',
    src_failed='no respondió ({s})',
    src_matches='{n} coincidencias',
    src_returned='{n} en esta página',
))
for _d in (PROJECTS['innovator']['t'], I18N['innovator']):
    for _k in [k for k in list(_d) if k.startswith(('pd_', 'cl_'))]:
        del _d[_k]
PROJECTS['innovator']['notes'][1][1].append('Los conceptos vuelven solo en inglés, también en la página en español: el modelo lee y escribe inglés, así que los resúmenes, los pasos de montaje y las frases de uso están en inglés mientras la página que los rodea sigue en su idioma.')

# Innovator notes: the bullets the English list gained, and the two that still
# described the old Crossref-only page.
_inn_notes = PROJECTS['innovator']['notes']
_inn_notes[0][1][0] = 'Busca en Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar y Europe PMC desde un solo campo y muestra los resultados que declara cada fuente.'
_inn_sentence = 'Marcar registros los combina en tres a cinco conceptos, cada uno con un resumen, una secuencia de montaje ordenada y una frase de uso. Cada concepto nombra los registros de los que salió.'
if len(_inn_notes[0][1]) == 4:
    _inn_notes[0][1][3] = _inn_sentence
elif _inn_sentence not in _inn_notes[0][1]:
    _inn_notes[0][1].append(_inn_sentence)
_inn_notes[1][1].extend(['El esquema de un concepto es ilustrativo: no a escala y no es un plano de fabricación. Las cotas y tolerancias no se pueden recuperar del texto de la técnica anterior.', 'Las figuras se muestran como referencias exactas al artículo original, con su pie, no como copias.'])
_inn_notes[2][1][0] = 'API REST de Crossref, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, y OpenAlex, <a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>. Ninguna pide clave ni tarjeta.'
_inn_notes[2][1].append('El texto completo viene de la API de texto completo de Europe PMC cuando existe una copia de acceso abierto; si no, solo se lee el resumen, y la página dice cuál leyó.')
I18N['innovator'].update(dict(
    iv_interp='Buscando: {s}', iv_interp_done='Buscado: {s}',
    iv_from_sentence='las palabras con significado de lo que escribiste',
    iv_doi='Eso es un DOI. Abriendo su registro: {s}',
    iv_link_unread_short='no se pudo leer el enlace, así que se buscaron sus palabras',
    iv_index_checked='Comprobado a las {t}; el registro de la OEP no tiene nada con estas palabras.', iv_index_pending='El registro necesita cerca de un minuto para estas palabras, porque no las ha leído antes, así que no se guardó nada de esta visita. Prueba con menos palabras o vuelve más tarde.',
    doi_missing='Ningún registro contiene el DOI {s}. Compruebe el número o pegue el enlace del artículo.',
    reason_not_found='ningún registro con este DOI',
    iv_patent='Eso parece un número de patente. Aquí no se buscan patentes; ábrelo en el registro.',
    iv_patent_short='No se ejecutó ninguna búsqueda: aquí no se buscan patentes.',
))
I18N['innovator'].update(dict(
    cc_img_note='Ilustración generada. No a escala. No es un dibujo del dispositivo real.',
    cc_img_alt='Ilustración generada de {s}',
    cc_no_text='Estos registros no tienen texto completo abierto ni resumen que esta página pueda leer, así que no se escribió ningún concepto. Marca registros con texto completo o busca de nuevo.',
))
I18N['innovator'].update(dict(iv_future='{n} registros se dejaron fuera porque el registro les da una fecha de publicación en el futuro.'))
I18N['innovator'].update(dict(
     tk_h='Hablarlo',
     tk_lede='Di la idea con tus palabras, escribiendo o hablando. Pregunta lo que falta, tú respondes, y cuando la idea está clara escribe el invento completo con una imagen.',
     tk_ph='Describe la idea o responde a su pregunta',
     tk_send='Enviar',
     tk_mic='Hablar',
     tk_compose='Escribir el invento completo',
     tk_thinking='Pensando...',
))
PROJECTS['innovator']['t'].update(dict(
    tk_h='Hablarlo',
    tk_lede='Di la idea con tus palabras, escribiendo o hablando. Pregunta lo que falta, tú respondes, y cuando la idea está clara escribe el invento completo con una imagen.',
    tk_ph='Describe la idea o responde a su pregunta',
    tk_send='Enviar',
    tk_mic='Hablar',
    tk_compose='Escribir el invento completo',
    tk_thinking='Pensando...',
))
I18N['innovator'].update(dict(
    tk_you='Tú',
    tk_it='Él',
    tk_ready='La idea ya tiene lo que necesita. Escríbela cuando quieras.',
    tk_still='Falta: ',
    tk_err='No respondió. Inténtalo otra vez.',
    tk_measure='Medir o elegir antes de construir',
    tk_limits='Lo que esto no resuelve',
    tk_label='Escrito a partir de tu descripción. No es una búsqueda de novedad.',
    tk_incomplete='Todavía no pudo escribir el invento completo. Responde una pregunta más.',
    tk_listening='Escuchando...',
    tk_mic_err='El micrófono no respondió. Escribe en su lugar.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_you='Tú',
    tk_it='Él',
    tk_ready='La idea ya tiene lo que necesita. Escríbela cuando quieras.',
    tk_still='Falta: ',
    tk_err='No respondió. Inténtalo otra vez.',
    tk_measure='Medir o elegir antes de construir',
    tk_limits='Lo que esto no resuelve',
    tk_label='Escrito a partir de tu descripción. No es una búsqueda de novedad.',
    tk_incomplete='Todavía no pudo escribir el invento completo. Responde una pregunta más.',
    tk_listening='Escuchando...',
    tk_mic_err='El micrófono no respondió. Escribe en su lugar.',
))
I18N['innovator'].update(dict(
    tk_changed='Cambiado: ',
    tk_revised='Revisado.',
    tk_written='Escrito. Dinos qué cambiar y cambia.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_changed='Cambiado: ',
    tk_revised='Revisado.',
    tk_written='Escrito. Dinos qué cambiar y cambia.',
))
I18N['innovator'].update(dict(cc_secs='{n} s'))
I18N['innovator'].update(dict(ai_fail='El modelo no respondió. No se escribió nada.'))
I18N['innovator'].update(dict(cc_too_few='Solo {n} conceptos citaron los registros que marcaste y hacen falta tres. Marca registros con texto completo y vuelve a intentarlo.'))
I18N['innovator'].update(dict(cc_model_failed='La llamada al modelo falló, así que no se escribió ningún concepto. Inténtalo en un momento.'))


I18N['customs'].update(dict(
    store_loading='Leyendo el capítulo…',
    total_excl_unknown='· {n} sin mercado, no contadas',
    not_in_total='no está en el total',
    rows_one='fila',
    rows_many='filas',
    in_force_short='Aún no vigente',
    ask_head_line='Línea {code}: {list}.',
    ask_head_none='Línea {code}. Ninguna tasa de ella puede expresarse como porcentaje del valor.',
    ask_other_code='{country}: la tasa publicada de este código se lee abajo. Los cargos y el total se calculan solo para Egipto.',
    ask_other_words='{country} lee un código en esta casilla, y también palabras o un enlace. Las palabras y los enlaces se leen para {words}: escriba el código, pegue un enlace de producto o describa la mercancía.',
    confirm_no_done='No se aceptó nada. Escriba el código si lo sabe, o describa el producto otra vez con otras palabras.',
    csv_total='TOTAL valor en aduana (los derechos no se suman aquí; las filas sin mercado no están en este total)',
))
I18N['innovator'].update(dict(cc_too_few='Solo {n} conceptos citaron los registros que marcaste y hacen falta tres. Marca registros con texto completo y vuelve a intentarlo.'))
I18N['innovator'].update(dict(cc_model_failed='La llamada al modelo falló, así que no se escribió ningún concepto. Inténtalo en un momento.'))

I18N['innovator'].update(dict(
    retry='Reintentar',
    searching='Buscando en fuentes de publicaciones…',
    search_slow='Sin respuesta en {n} segundos. Las fuentes de publicaciones no respondieron a tiempo; no se muestra nada.',
    search_failed='Las fuentes de publicaciones no respondieron. Vuelve a intentarlo.',
))

I18N['innovator'].update(dict(
    cc_img_retry='Dibujar esta imagen',
    cc_img_queue='El servicio gratuito de imágenes dibuja una imagen cada vez, así que esta conserva el esquema etiquetado. Pídesela sola cuando el servicio se libere.',
    cc_img_waiting='El servicio gratuito de imágenes está ocupado. Volveremos a preguntar en {s} segundos.',
    iv_searched_on='El registro se buscó por {w}.',
    iv_index_fetched='Estas filas se leyeron del registro el {d}; se guardan para que la próxima búsqueda de este tema sea instantánea.',
    iv_also_published='También publicado como',
    iv_families='Las familias están agrupadas: una fila por invención, con los demás números de publicación en la fila.',
    iv_src_all='Todos',
    iv_src_epo='EPO Linked Open Data',
    iv_src_uspto='USPTO Open Data Portal',
    iv_src_needs_key='Este registro espera una clave gratuita del USPTO: el titular del sitio tiene que configurarla con una verificación de identidad. Hasta entonces no devuelve nada aquí.',
    iv_src_waiting='esperando una clave gratuita, que el titular del sitio configura con una verificación de identidad',
    iv_src_none='sin respuesta',
    iv_src_timeout='Este registro no respondió a tiempo.',
    iv_src_failed='Este registro no respondió.',
))

I18N['customs'].update(dict(
    csv_subtotal='Subtotal',
    csv_market_note='{market} únicamente',
    csv_span_note='abarca {list}',
    csv_nomarket='Filas sin mercado, fuera de todo total',
    csv_total='TOTAL valor en aduana (los derechos no se suman aquí)',
))

I18N['customs'].update(dict(dup_line='Esa línea ya está en la hoja con el mismo valor, así que no se añadió dos veces. Cambie el valor o borre la fila antigua.'))

I18N['customs'].update(dict(dup_line='Esa línea ya está en la hoja con {v} EGP, así que no se añadió otra vez. Cambie el valor de esa fila o bórrela.'))

I18N['innovator'].update(dict(cc_unused='{n} de los {total} registros marcados no tenían texto legible y no se usaron: {list}. Los conceptos de abajo se basan solo en los registros que se leyeron.'))
I18N['innovator'].update(dict(tk_no_model='El modelo no está vinculado a este despliegue, así que no se escribió nada.', tk_model_failed='La llamada al modelo falló, así que no se escribió nada.', tk_incomplete_detail='La respuesta llegó corta: {parts} piezas y {steps} pasos de montaje, y se necesitan al menos 3 piezas y 6 pasos.', tk_unreadable='El modelo respondió en una forma que esta página no puede leer.'))
I18N['innovator'].update(dict(cc_img_placeholder='El servicio gratuito de imágenes respondió con un aviso de límite en lugar de una imagen, así que esta conserva el esquema etiquetado. Inténtalo de nuevo en un minuto.'))
I18N['customs'].update(dict(
    total_not_added='no se suman: {list} tienen precios en monedas distintas. El subtotal de cada mercado está sobre sus filas.',
    total_stale='sin actualizar: un valor de arriba no es un número',
    csv_not_added='Sin total general: {list} tienen precios en monedas distintas. Los subtotales de arriba son por mercado.',
))

I18N['customs'].update(dict(confirm_gate='Nada se añade a la hoja hasta que responda.'))

I18N['innovator'].update(dict(iv_window='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste; {m} no tenían fecha y no se pudieron situar.'))
I18N['innovator'].update(dict(cc_unused='{n} de los {total} registros marcados no tenían texto legible y no se usaron: {list}. Los conceptos de abajo se basan solo en los registros que se leyeron.'))

I18N['innovator'].update(dict(tk_no_model='El modelo no está vinculado a este despliegue, así que no se escribió nada.', tk_model_failed='La llamada al modelo falló, así que no se escribió nada.', tk_incomplete_detail='La respuesta llegó corta: {parts} piezas y {steps} pasos de montaje, y se necesitan al menos 3 piezas y 6 pasos.', tk_unreadable='El modelo respondió en una forma que esta página no puede leer.'))

I18N['innovator'].update(dict(cc_img_placeholder='El servicio gratuito de imágenes respondió con un aviso de límite en lugar de una imagen, así que esta conserva el esquema etiquetado. Inténtalo de nuevo en un minuto.'))

I18N['innovator'].update(dict(none_but_failed='No volvió ningún registro, y {n} de las fuentes no respondieron: {list}. Esto no significa que no exista nada.', reason_rate_limited='sin cupo diario gratuito', reason_shared_pool='su cupo gratuito compartido está agotado; no dice cuándo se repone', reason_timeout='demasiado lenta para responder', reason_upstream='respondió con un error', reason_request='no se pudo alcanzar', iv_relevance='Se dejaron fuera {n} registros porque tenían muy pocas de tus palabras; lo que se ve responde a tu pregunta.', reason_unknown='sin respuesta', cc_model_failed_named='{p} no escribió los conceptos, así que no se mostró nada. Vuelve a intentarlo o lee su respuesta en el aviso de arriba.', cc_model_unknown='el modelo'))

I18N['innovator'].update(dict(tk_clear='Borrar', tk_cleared='Borrado. Empieza otra vez con tus palabras.'))

I18N['innovator'].update(dict(tk_cited='De los registros que marcaste: '))

I18N['innovator'].update(dict(tk_grounded='Basado en los {n} registros que marcaste ({s}).', tk_general='Conversación general: no hay registros marcados, así que nada aquí se basa en una fuente. Marca registros en Fuentes para basarla.', tk_no_register='registro no indicado', type_journal='Artículo de revista', type_proc='Ponencia de congreso', type_chapter='Capítulo de libro', type_preprint='Preprint'))

I18N['innovator'].update(dict(tk_grounded_one='Basado en el único registro que marcaste ({s}).', tk_render_failed='La respuesta llegó pero no se pudo mostrar. Inténtalo otra vez.'))

I18N['innovator'].update(dict(iv_window='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste; {m} no tenían fecha y no se pudieron situar.'))


I18N['innovator'].update(dict(iv_patents_head='Patentes', iv_state_linked='El registro tiene esta entrada; el enlace abre su documento. Su texto no se leyó aquí.', iv_state_present='El registro tiene esta entrada y su texto se pudo leer.', iv_state_unreadable='El registro tiene esta entrada, pero sus reivindicaciones o su resumen no se pudieron leer.', iv_state_withdrawn='Esta publicación fue retirada, así que no dice nada sobre el estado de la técnica.', iv_state_number_unused='Este número nunca se utilizó, así que no hay publicación detrás.', iv_state_document_missing='El registro tiene esta entrada pero no su documento, así que no se pudo leer nada.', iv_state_snapshot_miss='Esta instantánea fechada no contiene la entrada: es una ausencia en la instantánea, no del registro.', iv_state_timeout='El registro no respondió para esta entrada, así que no se sabe nada de ella.'))

I18N['innovator'].update(dict(cc_evidence_none='Marca un registro para ver la evidencia que usaría el Estudio.'))

I18N['innovator'].update(dict(iv_disclose_short='No se ha enviado nada. Lee arriba qué saldría de esta página y luego marca la casilla.'))

I18N['innovator'].update(dict(cc_model_busy='El modelo esta ocupado un momento, asi que no se escribio nada. Tus registros siguen marcados; vuelve a ejecutarlo en un minuto.', cc_model_busy_quota='El modelo estaba ocupado un momento y el limite gratuito de hoy esta agotado, asi que no se escribio nada. Vuelve a ejecutarlo en un minuto, o mas tarde hoy despues de medianoche UTC.', cc_model_quota='El limite gratuito de hoy esta agotado, asi que no se escribio nada. Vuelve despues de medianoche UTC.'))
I18N['innovator'].update(dict(cc_model_timeout='El modelo no respondio a tiempo, asi que no se escribio nada. Tus registros siguen marcados; vuelve a ejecutarlo.', cc_model_failed='El modelo fallo al escribir, asi que no se escribio nada. Vuelve a ejecutarlo.'))
I18N['innovator'].update(dict(tk_need_text='Escribe una pregunta primero y luego envíala.'))

# Fewer than three concepts is shown, not refused, so the page says how many came back.
I18N['innovator'].update(dict(cc_partial='Volvieron {n} de {need} conceptos y se muestran abajo. Ejecútalo otra vez para conseguir más.'))

I18N['innovator'].update(dict(iv_no_abstract='{n} de los {m} registros de esta página llegaron sin resumen; las fuentes que lo llevan no lo tenían para esos.', iv_no_venue='{n} de los {m} registros de esta página llegaron sin revista o lugar de publicación.'))

I18N['innovator'].update(dict(cc_patents_head='Patentes en el expediente', cc_patents_not_sent='Las patentes se listan con su número y su estado. No se envían al modelo: los conceptos se construyen con las publicaciones que marcas.'))

I18N['innovator'].update(dict(
    iv_future_few='Se dejaron fuera {n} registros porque el registro les da una fecha de publicación en el futuro.',
    iv_future_many='Se dejaron fuera {n} registros porque el registro les da una fecha de publicación en el futuro.',
    iv_future_one='Se dejó fuera 1 registro porque el registro le da una fecha de publicación en el futuro.',
    iv_future_other='Se dejaron fuera {n} registros porque el registro les da una fecha de publicación en el futuro.',
    iv_future_two='Se dejaron fuera {n} registros porque el registro les da una fecha de publicación en el futuro.',
    iv_future_zero='Se dejaron fuera {n} registros porque el registro les da una fecha de publicación en el futuro.',
    iv_no_abstract='Sin resumen: {n} de {m} en esta página.',
    iv_no_venue='Sin revista ni lugar: {n} de {m} en esta página.',
    iv_nodate_few='{n} registros no tenían fecha y no se pudieron situar.',
    iv_nodate_many='{n} registros no tenían fecha y no se pudieron situar.',
    iv_nodate_one='1 registro no tenía fecha y no se pudo situar.',
    iv_nodate_other='{n} registros no tenían fecha y no se pudieron situar.',
    iv_nodate_two='{n} registros no tenían fecha y no se pudieron situar.',
    iv_nodate_zero='{n} registros no tenían fecha y no se pudieron situar.',
    iv_relevance_few='Se dejaron fuera {n} registros porque traían muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_relevance_many='Se dejaron fuera {n} registros porque traían muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_relevance_one='Se dejó fuera 1 registro porque traía muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_relevance_other='Se dejaron fuera {n} registros porque traían muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_relevance_two='Se dejaron fuera {n} registros porque traían muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_relevance_zero='Se dejaron fuera {n} registros porque traían muy pocas de tus palabras, así que lo mostrado responde a la pregunta que hiciste.',
    iv_window_few='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste.',
    iv_window_many='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste.',
    iv_window_one='Se dejó fuera 1 registro porque su fecha queda fuera de las fechas que elegiste.',
    iv_window_other='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste.',
    iv_window_two='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste.',
    iv_window_zero='Se dejaron fuera {n} registros porque su fecha queda fuera de las fechas que elegiste.',
    none_but_failed='No volvió ningún registro, y estas fuentes no respondieron: {list}. Esto no significa que no exista nada.'))

I18N['innovator'].update(dict(
    reason_rate_limited='limitado por el cupo compartido sin clave; responde cuando puede',
    iv_pool_note='{name} está limitado por el cupo compartido sin clave, así que sus resultados faltan ahora mismo. Lo que muestra esta página viene de las fuentes que respondieron, y {name} responde cuando puede.'))

I18N['innovator'].update(dict(
    only_readable='Solo los registros que el estudio puede usar',
    iv_read_yes='texto que esta página puede leer',
    iv_read_no='solo metadatos, sin texto que leer'))

I18N['innovator'].update(dict(
    cc_no_text_named='Ninguno de los registros que marcaste tiene texto que esta página pueda leer, así que no se escribió ningún concepto. Estos son solo metadatos: {list}. Usa «{only}» para ver los registros que funcionarán.',
    cc_filter_on='La lista ahora muestra solo los registros que esta página puede leer. Marca tres y vuelve a ejecutarlo.'))
PROJECTS['innovator']['t']['only_readable']='Solo los registros que el estudio puede usar'

I18N['innovator'].update(dict(iv_read_nocite='texto que esta página puede leer, sin DOI que citar'))

I18N['innovator'].update(dict(iv_read_unknown='sin texto en esta ficha; la copia abierta puede tenerlo, se sabrá al enviarla', cc_no_usable='No se envió nada: ninguno de los registros marcados se puede usar, y cada uno dice por qué: {list}. Usa «{only}» para ver los que sí.'))

I18N['innovator'].update(dict(cc_not_sent='{n} de los registros marcados no se enviaron: {list}. A cada uno le falta un DOI o un número de arXiv, o el texto que esta página puede leer.'))

I18N['innovator'].update(dict(cc_not_sent_one='Uno de los registros marcados no se envió: {list}. Le falta un DOI o un número de arXiv, o el texto que esta página puede leer.', cc_not_sent_other='{n} de los registros marcados no se enviaron: {list}. A cada uno le falta un DOI o un número de arXiv, o el texto que esta página puede leer.'))

I18N['innovator'].update(dict(cc_ready_read='{n} conceptos, construidos a partir de los registros que se leyeron.'))


# Claim pass, 23 Dec: the sentences that make each page's own numbers usable.
PROJECTS['homzdoctor']['notes'][1][1][0] = 'No diagnostica, no gradúa la gravedad ni recomienda tratamiento. Señala signos de alarma de una lista fija y prepara el caso para un profesional: apoyo a la decisión, no un diagnóstico ni un servicio de triaje.'
PROJECTS['genopedia']['notes'][1][1].insert(0, 'pLDDT es la confianza del propio modelo en cada residuo, no un error medido: un valor alto significa que AlphaFold está seguro, no que la estructura sea correcta.')

PROJECTS['innovator']['notes'][1][1].insert(0, 'Los conceptos los escribe un modelo de lenguaje a partir de los registros que marcaste. Puede afirmar cosas que esos registros no respaldan; conviene comprobar cada afirmación en el registro citado antes de fiarse de ella.')

I18N['innovator'].update(dict(
    iv_usable='{n} se pueden usar (texto que esta página puede leer)',
    iv_none_usable_one='El único registro encontrado no se puede usar: no tiene texto que esta página pueda leer. Pruebe un tema más amplio.',
    iv_none_usable_other='Se encontraron {n} registros y ninguno se puede usar: ninguno tiene texto que esta página pueda leer. Pruebe un tema más amplio o más fuentes.',
    iv_order_note='Los registros con texto legible van primero; el resto sigue debajo en el mismo orden.'))
I18N['innovator'].update(dict(cc_capacity_out='El paso de componer se ha quedado sin capacidad gratuita. Vuelve a las {at}. Los registros que marcaste siguen aqui.', cc_model_busy_quota_at='El modelo estuvo ocupado un momento y la capacidad gratuita de hoy esta agotada, asi que no se escribio nada. Vuelve a intentarlo en un minuto o a las {at} (hora de El Cairo).', cc_model_quota_at='La capacidad gratuita de hoy esta agotada, asi que no se escribio nada. Vuelve a las {at} (hora de El Cairo).'))
I18N['innovator'].update(dict(cc_img_capacity_out='La capacidad gratuita de imagenes de hoy esta agotada. Vuelve a las {at} (hora de El Cairo). Los esquemas etiquetados siguen en la pagina.'))
I18N['customs'].update(dict(desc_lang_en='la descripción publicada está en inglés', desc_missing='no hay descripción publicada para esta línea'))
I18N['customs'].update(dict(desc_lang_ar='publicada en árabe'))

I18N['innovator'].update(dict(iv_sources_note='Antes de buscar: sus palabras, o un enlace que pegue, salen de este sitio hacia los registros que consulta: Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar, Europe PMC, los Datos Enlazados Abiertos de la Oficina Europea de Patentes, la Oficina Eurasiática de Patentes y la Oficina de Patentes y Marcas de los Estados Unidos. Un enlace solo lo abre el servidor de este sitio, y no su navegador, cuando pertenece a una de esas fuentes; un enlace de cualquier otro sitio no se abre, y la página le pide su DOI o su título en su lugar. Cuando se abre un enlace, el sitio al que pertenece ve el servidor de este sitio y no su navegador, y recibe la dirección tal como la pegó, incluido todo lo que vaya después de un signo de interrogación. Lo que sale de esta página es el término de búsqueda o el enlace; ninguna búsqueda se guarda aquí.'))

I18N['innovator'].update(dict(press_search='Pulse Buscar para ejecutar la búsqueda del campo.'))

I18N['innovator'].update(dict(link_unsupported='Ese enlace no es una de las fuentes que busca esta página, así que no se abrió. Pegue su DOI o su título y pulse Buscar, o abra el enlace usted mismo en una pestaña nueva.'))
