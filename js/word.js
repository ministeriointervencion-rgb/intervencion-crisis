// Crea el reporte en Word (.docx) dentro del propio equipo, sin internet. Sigue el formato del Word
// del ministerio: portada azul con el logo, Visión y Misión, una hoja de síntesis para los líderes,
// resumen con el cartel, tablas con rayas, el recorrido del día y al final todas las fotos en un collage
// numerado. Hoja A4, márgenes de 3 cm, letra Aptos.
// Hay dos formas: un reporte solo (descargarWord) o varios servicios unidos en un solo documento, por
// ejemplo los días de una conferencia (descargarWordUnificado): portada, Visión y Misión y una síntesis
// general una sola vez, y después cada día completo (síntesis, detalle y fotos) antes de empezar el siguiente.
import { leer } from './almacen.js';
import { nombreArchivo, datosTraslado, tratamiento, sintesis, fotosDelReporte, referenciaFotos, estacion } from './contenido.js';
import { cartelPng } from './cartel.js';
import {
  IGLESIA, MINISTERIO, VISION, MISION, ASISTENCIA, CORRECCIONES,
  diaSemana, fechaCorta, horaBonita, gruposDe, numero, totalAsistencias, cifras,
} from './modelo.js';
import { descargar, lleno } from './util.js';

const AZUL = '156082';
const LETRA = 'Aptos';
const LETRA_PORTADA = 'Aptos Display';
const CM3 = 1701; // 3 cm en veinteavos de punto
const ANCHO_TEXTO = 11906 - 2 * CM3; // A4 menos los márgenes
const MARGEN_PORTADA = { top: 760, bottom: 600 };
const MARGEN_NORMAL = { top: 1200, bottom: 1134 };

// Renglones de cada tabla, en el orden del Word del ministerio
const TABLA_GENERAL = [
  ['trauma', 'Traumas'], ['clinicos', 'Clínicos'], ['medicamentos', 'Solicitud de medicamentos'],
  ['sillaRuedas', 'Acompañamiento de personal con discapacidad sillas de ruedas'],
  ['baston', 'Acompañamiento de personal con discapacidad bastones'],
  ['muletas', 'Acompañamiento de personal con discapacidad muletas'],
  ['acompanamientos', 'Acompañamientos'], ['psicomotriz', 'Asistencia a personas con discapacidad psicomotrices'],
  ['curas', 'Curas'], ['inmovilizaciones', 'Inmovilizaciones'], ['presion', 'Toma tensión arterial'],
  ['sanidad', 'Sanidad'], ['ministracion', 'Ministración'], ['oraciones', 'Oración'],
  ['ninos', 'Niños extraviados'],
];
const TABLA_ESTACION = [
  ['trauma', 'Traumas'], ['clinicos', 'Clínicos'], ['curas', 'Curas'], ['inmovilizaciones', 'Inmovilizaciones'],
  ['presion', 'Toma tensión arterial'], ['sanidad', 'Sanidad'],
  ['ministracion', 'Ministración'], ['oraciones', 'Oración'], ['medicamentos', 'Solicitud de medicamentos'],
  ['ninos', 'Niños extraviados'],
];
const TABLA_TEMPLO = [
  ['acompanamientos', 'Acompañamientos'], ['baston', 'Asistencia a personas con bastón'],
  ['muletas', 'Asistencia a personas con muletas'], ['psicomotriz', 'Asistencia a personas con discapacidad psicomotrices'],
  ['sillaRuedas', 'Traslado en silla de ruedas'],
];

const ETIQUETA_ASISTENCIA = Object.fromEntries(ASISTENCIA);
const ETIQUETA_CORRECCION = Object.fromEntries(CORRECCIONES);

// Cómo se nombra cada servicio
const diaCorto = r => `${diaSemana(r.fecha)} ${Number(r.fecha.slice(8))}`; // «Sábado 21»
const columnaDe = r => (r.turno ? `${diaCorto(r)}\n${r.turno}` : diaCorto(r)); // encabezado de columna
const servicioDe = r => `${diaSemana(r.fecha)} ${fechaCorta(r.fecha)}${r.turno ? ' · ' + r.turno : ''}`;
const sinRepetir = valores => [...new Set(valores.filter(lleno).map(v => String(v).trim()))];
const enOrden = reportes => [...reportes].sort((a, b) => (a.fecha + a.turno).localeCompare(b.fecha + b.turno) || a.creado - b.creado);

let cargando;
function cargarLibreria() {
  if (window.docx) return Promise.resolve(window.docx);
  cargando ??= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'js/lib/docx.umd.js';
    s.onload = () => ok(window.docx);
    s.onerror = mal;
    document.head.append(s);
  });
  return cargando;
}

// El logo tal cual, dentro de un recuadro blanco para que se vea sobre el azul de la portada
async function logoEnRecuadro() {
  const img = new Image();
  img.src = 'icons/logo-completo.png';
  await img.decode();
  const borde = 40;
  const lienzo = document.createElement('canvas');
  lienzo.width = img.naturalWidth + 2 * borde;
  lienzo.height = img.naturalHeight + 2 * borde;
  const c = lienzo.getContext('2d');
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.roundRect(0, 0, lienzo.width, lienzo.height, 36);
  c.fill();
  c.drawImage(img, borde, borde);
  const blob = await new Promise(ok => lienzo.toBlob(ok, 'image/png'));
  return { datos: await blob.arrayBuffer(), ancho: lienzo.width, alto: lienzo.height };
}

// Una foto recortada justo al tamaño de su casilla del collage (al doble, para que se vea nítida),
// con su número y de qué es pegados abajo, como un rótulo
async function fotoDelCollage(blob, f, ancho, alto) {
  const bmp = await createImageBitmap(blob);
  const W = ancho * 2;
  const H = alto * 2;
  const lienzo = document.createElement('canvas');
  lienzo.width = W;
  lienzo.height = H;
  const c = lienzo.getContext('2d');
  const escala = Math.max(W / bmp.width, H / bmp.height);
  c.drawImage(bmp, (W - bmp.width * escala) / 2, (H - bmp.height * escala) / 2, bmp.width * escala, bmp.height * escala);
  bmp.close();

  const letra = Math.round(Math.max(20, Math.min(30, W / 16)));
  const franja = letra * 2.8;
  const sombra = c.createLinearGradient(0, H - franja, 0, H);
  sombra.addColorStop(0, 'rgba(0,0,0,0)');
  sombra.addColorStop(1, 'rgba(0,0,0,.75)');
  c.fillStyle = sombra;
  c.fillRect(0, H - franja, W, franja);

  const y = H - letra;
  const x = letra * 0.5;
  c.font = `bold ${letra}px Arial, sans-serif`;
  const anchoNumero = Math.max(letra * 1.5, c.measureText(String(f.n)).width + letra * 0.8);
  c.fillStyle = '#' + AZUL;
  c.beginPath();
  c.roundRect(x, y - letra * 0.75, anchoNumero, letra * 1.5, letra * 0.75);
  c.fill();
  c.fillStyle = '#FFFFFF';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(f.n), x + anchoNumero / 2, y);

  c.textAlign = 'left';
  c.font = `${letra}px Arial, sans-serif`;
  const libre = W - x - anchoNumero - letra;
  let pie = f.pie;
  while (pie.length > 1 && c.measureText(pie).width > libre) pie = pie.slice(0, -2) + '…';
  c.fillText(pie, x + anchoNumero + letra * 0.5, y);

  const jpg = await new Promise(ok => lienzo.toBlob(ok, 'image/jpeg', 0.85));
  return jpg.arrayBuffer();
}

// Las piezas con que se arma cualquier Word del ministerio (párrafos, tablas, portada, collage…)
function piezas(d) {
  const {
    Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, AlignmentType,
    BorderStyle, ShadingType, HeightRule, VerticalAlign, TableLayoutType, TabStopType,
  } = d;
  const p = {};

  // ---------- texto ----------
  p.corridas = (texto, opciones = {}) => String(texto).split('\n')
    .map((linea, i) => new TextRun({ text: linea, break: i ? 1 : 0, ...opciones }));
  p.parrafo = (hijos, { justificado = false, despues = 160, antes = 0, pegado = false } = {}) => new Paragraph({
    alignment: justificado ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
    spacing: { before: antes, after: despues, line: 276 },
    keepNext: pegado,
    children: hijos,
  });
  // Los títulos en negrita van siempre en la misma hoja que lo que tienen debajo
  p.negrita = (texto, opciones) => p.parrafo(p.corridas(texto, { bold: true }), { pegado: true, ...opciones });
  p.texto = (t, opciones) => p.parrafo(p.corridas(t), opciones);
  // «Etiqueta: valor», con la etiqueta en negrita
  p.par = (k, v, opciones) => p.parrafo([new TextRun({ text: k + ': ', bold: true }), ...p.corridas(v)], opciones);
  // Lista numerada a mano (1., 2., …) con sangría francesa; cada elemento puede tener varias líneas
  p.numerada = (items, despues = 120) => items.map((lineasItem, i) => new Paragraph({
    spacing: { after: despues, line: 276 },
    indent: { left: 720, hanging: 360 },
    tabStops: [{ type: TabStopType.LEFT, position: 720 }],
    children: [new TextRun({ text: `${i + 1}.\t` }), ...p.corridas([].concat(lineasItem).filter(lleno).join('\n'))],
  }));
  p.espacio = () => p.parrafo([], { despues: 120 });
  p.chico = (t, opciones = {}) => new TextRun({ text: t, size: 20, ...opciones });
  p.encabezado = (t, tamano = 36, despues = 40) => new Paragraph({
    spacing: { after: despues }, keepNext: true,
    children: [new TextRun({ text: t, font: LETRA_PORTADA, bold: true, size: tamano, color: AZUL })],
  });
  p.gris = (t, opciones = {}, despues = 40) => p.parrafo([new TextRun({ text: t, color: '595959', ...opciones })], { despues });

  // ---------- tablas con rayas, como en el Word del ministerio ----------
  const raya = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const sinRaya = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  p.sinRayas = { top: sinRaya, bottom: sinRaya, left: sinRaya, right: sinRaya, insideHorizontal: sinRaya, insideVertical: sinRaya };
  const celda = (t, { negrita: n = false, centro = false, ancho } = {}) => new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    margins: { top: 20, bottom: 20, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({
      alignment: centro ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: p.corridas(t, { bold: n, size: 20 }),
    })],
  });
  // La primera columna lleva el nombre; las demás, los valores (una por servicio y, si hay, el total)
  p.tabla = (encabezado, filas, anchos) => {
    if (!anchos) {
      const primera = encabezado.length > 2 ? 3900 : 5900;
      const resto = Math.floor((ANCHO_TEXTO - primera) / (encabezado.length - 1));
      anchos = [ANCHO_TEXTO - resto * (encabezado.length - 1), ...Array(encabezado.length - 1).fill(resto)];
    }
    const fila = (valores, esEncabezado, resaltada) => new TableRow({
      tableHeader: esEncabezado,
      cantSplit: true,
      children: valores.map((v, i) => celda(v, { negrita: esEncabezado || resaltada, centro: esEncabezado || i > 0, ancho: anchos[i] })),
    });
    return new Table({
      width: { size: ANCHO_TEXTO, type: WidthType.DXA },
      columnWidths: anchos,
      layout: TableLayoutType.FIXED,
      borders: { top: raya, bottom: raya, left: raya, right: raya, insideHorizontal: raya, insideVertical: raya },
      rows: [fila(encabezado, true), ...filas.map(f => fila(f, false, f.resaltada))],
    });
  };

  // ---------- imágenes ----------
  p.imagen = (img, anchoPx) => new ImageRun({
    data: img.datos,
    transformation: { width: anchoPx, height: Math.round(anchoPx * img.alto / img.ancho) },
  });
  p.cartel = async (r, tipo) => new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 240 },
    children: [p.imagen(await cartelPng(r, tipo), 567)],
  });

  // ---------- collage de fotos ----------
  // En cada grupo de seis: una grande con dos chicas al lado y debajo tres medianas. Si sobran menos
  // de seis, van de dos en dos o de tres en tres para que no queden huecos.
  const MARGEN_FOTO = 30; // separación blanca entre fotos, en veinteavos de punto
  const pixeles = twips => Math.floor(twips / 15) - 4;
  const parrafoFoto = (datos, ancho, alto, despues = 0) => new Paragraph({
    spacing: { before: 0, after: despues },
    children: [new ImageRun({ data: datos, transformation: { width: ancho, height: alto } })],
  });
  const filaFotos = (anchos, celdas) => new Table({
    width: { size: ANCHO_TEXTO, type: WidthType.DXA },
    columnWidths: anchos,
    layout: TableLayoutType.FIXED,
    borders: p.sinRayas,
    rows: [new TableRow({ cantSplit: true, children: celdas.map((hijos, i) => new TableCell({
      width: { size: anchos[i], type: WidthType.DXA },
      margins: { top: MARGEN_FOTO, bottom: MARGEN_FOTO, left: MARGEN_FOTO, right: MARGEN_FOTO },
      children: hijos,
    })) })],
  });
  // Fotos del mismo tamaño en una fila: 1 a lo ancho, 2 a la mitad o 3 a un tercio
  async function filaIgual(grupo) {
    const proporcion = [0, 0.58, 0.75, 0.8][grupo.length];
    const columna = Math.floor(ANCHO_TEXTO / grupo.length);
    const ancho = pixeles(columna);
    const alto = Math.round(ancho * proporcion);
    return filaFotos(grupo.map(() => columna),
      await Promise.all(grupo.map(async ({ f, blob }) => [parrafoFoto(await fotoDelCollage(blob, f, ancho, alto), ancho, alto)])));
  }
  // Una grande a la izquierda y dos chicas una encima de otra a la derecha
  async function filaGrande([g, a, b]) {
    const anchos = [Math.round(ANCHO_TEXTO * 2 / 3), ANCHO_TEXTO - Math.round(ANCHO_TEXTO * 2 / 3)];
    const chica = pixeles(anchos[1]);
    const altoChica = Math.round(chica * 0.75);
    const grande = pixeles(anchos[0]);
    const altoGrande = altoChica * 2 + 4;
    return filaFotos(anchos, [
      [parrafoFoto(await fotoDelCollage(g.blob, g.f, grande, altoGrande), grande, altoGrande)],
      [parrafoFoto(await fotoDelCollage(a.blob, a.f, chica, altoChica), chica, altoChica, 60),
        parrafoFoto(await fotoDelCollage(b.blob, b.f, chica, altoChica), chica, altoChica)],
    ]);
  }
  p.collage = async fotos => {
    let resto = [];
    for (const f of fotos) {
      const dato = await leer('fotos', f.id);
      if (dato) resto.push({ f, blob: dato.blob });
    }
    if (!resto.length) return [p.texto('No se subieron fotos.')];
    const filas = [];
    while (resto.length) {
      if (resto.length >= 5) { filas.push(await filaGrande(resto.slice(0, 3))); resto = resto.slice(3); }
      const n = resto.length >= 6 || resto.length === 3 ? 3 : resto.length === 1 ? 1 : 2;
      if (resto.length) { filas.push(await filaIgual(resto.slice(0, n))); resto = resto.slice(n); }
    }
    // Un renglón mínimo entre filas para que Word no las junte en una sola tabla
    return filas.flatMap(f => [f, new Paragraph({ spacing: { before: 0, after: 0, line: 60, lineRule: 'exact' }, children: [] })]);
  };

  // ---------- portada ----------
  // Los bloques azules salen de orilla a orilla como en el original (más anchos que los márgenes)
  const anchoBloque = 10500;
  const sangriaBloque = (11906 - anchoBloque) / 2 - CM3;
  const bloque = (alto, hijos, alinear = VerticalAlign.CENTER) => new Table({
    width: { size: anchoBloque, type: WidthType.DXA },
    columnWidths: [anchoBloque],
    indent: { size: sangriaBloque, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: p.sinRayas,
    rows: [new TableRow({
      height: { value: alto, rule: HeightRule.EXACT },
      children: [new TableCell({
        width: { size: anchoBloque, type: WidthType.DXA },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: AZUL },
        verticalAlign: alinear,
        margins: { bottom: alinear === VerticalAlign.BOTTOM ? 900 : 0 },
        children: hijos,
      })],
    })],
  });
  const tituloPortada = (t, tamano = 52, despues = 0) => new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: despues },
    children: [new TextRun({ text: t.toUpperCase(), font: LETRA_PORTADA, bold: true, size: tamano, color: AZUL })],
  });
  const blanco = t => new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 60 },
    children: [new TextRun({ text: t, color: 'FFFFFF' })],
  });
  p.portada = async ({ evento, servicio, autores, equipos }) => [
    bloque(2160, [new Paragraph({ alignment: AlignmentType.CENTER, children: [p.imagen(await logoEnRecuadro(), 280)] })]),
    new Paragraph({ spacing: { before: 280 }, children: [] }),
    tituloPortada(`${IGLESIA} reporte del ${MINISTERIO}`, 52, 360),
    ...(lleno(evento) ? [tituloPortada(evento)] : []),
    tituloPortada(servicio, 36, 280),
    bloque(6800, [
      ...autores.filter(lleno).map(blanco),
      blanco(MINISTERIO.toUpperCase()),
      ...equipos.filter(lleno).map(blanco),
    ], VerticalAlign.BOTTOM),
    new Paragraph({ spacing: { after: 0, line: 240 }, children: [new TextRun({ text: '', size: 2 })] }),
  ];

  // ---------- Visión y Misión, en su propia hoja antes de la síntesis ----------
  p.hojaMision = () => [
    p.negrita('Visión'), p.texto(VISION, { justificado: true }), p.negrita('Misión'),
    ...MISION.flatMap(([nombre, t]) => [p.negrita(nombre), p.texto(t, { justificado: true })]),
  ];

  // ---------- síntesis: recuadro «Requiere atención» y un renglón por tema ----------
  const rayaSuave = { style: BorderStyle.SINGLE, size: 4, color: 'BFBFBF' };
  p.cuadroAtencion = lineas => new Table({
    width: { size: ANCHO_TEXTO, type: WidthType.DXA },
    columnWidths: [ANCHO_TEXTO],
    layout: TableLayoutType.FIXED,
    borders: { ...p.sinRayas, left: { style: BorderStyle.SINGLE, size: 24, color: 'A3392B' } },
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO_TEXTO, type: WidthType.DXA },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FBEAE7' },
      margins: { top: 100, bottom: 100, left: 200, right: 160 },
      children: [
        new Paragraph({ spacing: { after: 60 }, children: [p.chico('Requiere atención', { bold: true, color: 'A3392B' })] }),
        ...lineas.map(t => new Paragraph({
          spacing: { after: 40 },
          indent: { left: 240, hanging: 240 },
          tabStops: [{ type: TabStopType.LEFT, position: 240 }],
          children: [p.chico('•\t' + t)],
        })),
      ],
    })] })],
  });
  const anchoTema = 2300;
  p.tablaTemas = temas => new Table({
    width: { size: ANCHO_TEXTO, type: WidthType.DXA },
    columnWidths: [anchoTema, ANCHO_TEXTO - anchoTema],
    layout: TableLayoutType.FIXED,
    borders: { ...p.sinRayas, top: rayaSuave, bottom: rayaSuave, insideHorizontal: rayaSuave },
    rows: temas.map(t => new TableRow({ cantSplit: true, children: [
      new TableCell({
        width: { size: anchoTema, type: WidthType.DXA },
        margins: { top: 80, bottom: 80, left: 0, right: 120 },
        children: [new Paragraph({ children: [p.chico(t.nombre, { bold: true, color: AZUL })] })],
      }),
      new TableCell({
        width: { size: ANCHO_TEXTO - anchoTema, type: WidthType.DXA },
        margins: { top: 80, bottom: 80, left: 0, right: 0 },
        children: t.lineas.map(l => new Paragraph({ spacing: { after: 30 }, children: [p.chico(l)] })),
      }),
    ] })),
  });

  // Franja azul que abre cada día en el documento unificado: «DÍA 2 DE 3 · SÁBADO 21/11/26 · MATUTINA»
  p.franjaDia = (titulo, detalle) => new Table({
    width: { size: ANCHO_TEXTO, type: WidthType.DXA },
    columnWidths: [ANCHO_TEXTO],
    layout: TableLayoutType.FIXED,
    borders: p.sinRayas,
    rows: [new TableRow({ cantSplit: true, children: [new TableCell({
      width: { size: ANCHO_TEXTO, type: WidthType.DXA },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: AZUL },
      margins: { top: 160, bottom: 160, left: 240, right: 240 },
      children: [
        new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: titulo.toUpperCase(), font: LETRA_PORTADA, bold: true, size: 32, color: 'FFFFFF' })] }),
        ...(lleno(detalle) ? [new Paragraph({ children: [new TextRun({ text: detalle, size: 20, color: 'FFFFFF' })] })] : []),
      ],
    })] })],
  });

  // Cada parte empieza en hoja nueva
  p.hoja = (margen, children) => ({
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { ...margen, left: CM3, right: CM3 } } },
    children,
  });
  p.documento = (titulo, sections) => new d.Document({
    creator: MINISTERIO,
    title: titulo,
    styles: { default: { document: { run: { font: LETRA, size: 22 } } } },
    sections,
  });
  return p;
}

// Lo propio de un servicio: su síntesis, su reporte detallado y sus fotos, cada parte en hojas aparte.
// «abre» va arriba de la síntesis (en el unificado, la franja del día) y «dondeFotos» dice dónde está el collage.
async function partesDelReporte(p, r, { abre = [], dondeFotos = 'al final', tituloFotos = 'FOTOS DEL SERVICIO' } = {}) {
  const enUso = new Set(gruposDe(r).flatMap(g => g.items.map(([k]) => k)));
  const renglones = lista => lista.filter(([k]) => enUso.has(k));
  const columnaDia = columnaDe(r);
  const tablaConteo = (lista, conTotal) => p.tabla(['Asistencia', columnaDia], [
    ...renglones(lista).map(([k, t]) => [t, String(numero(r.conteos[k]))]),
    ...(conTotal ? [[conTotal[0], String(conTotal[1])]] : []),
  ]);
  const servicio = servicioDe(r);

  // ---------- síntesis para los líderes ----------
  const { atencion, temas } = sintesis(r);
  const hojaSintesis = [
    ...abre,
    p.encabezado('SÍNTESIS DEL SERVICIO'),
    p.gris([servicio, r.equipo].filter(lleno).join(' · ')),
    p.gris(`Lo relevante de cada tema. El reporte detallado sigue en las páginas siguientes y las fotos están ${dondeFotos}.`, { italics: true, size: 18 }, 200),
    ...(atencion.length ? [p.cuadroAtencion(atencion), p.espacio()] : []),
    p.tablaTemas(temas),
  ];

  // ---------- cuerpo ----------
  const fotos = fotosDelReporte(r);
  const verFotos = referenciaFotos(fotos, dondeFotos);
  const cuerpo = [];
  const poner = (...piezasNuevas) => cuerpo.push(...piezasNuevas.flat());
  const { negrita, texto, par, numerada, tabla, espacio } = p;

  poner(negrita(`Resumen ejecutivo ${[r.evento, r.tema].filter(lleno).join(' - ').toUpperCase()} - ${fechaCorta(r.fecha)}`.replace(/\s+/g, ' ')));
  if (lleno(r.tema)) poner(negrita('Tema: ' + r.tema.toUpperCase()));
  poner(await p.cartel(r, 'general'));

  poner(tablaConteo(TABLA_GENERAL, ['Total asistencias', totalAsistencias(r)]), espacio());
  poner(tabla(['Desarrollo', columnaDia], [
    ['Inicio', horaBonita(r.inicio) || '---'],
    ['Finalización', horaBonita(r.fin) || '---'],
    ['Rendimiento', r.rendimiento || '---'],
    ['Estación 1 al recibirla', estacion(r.apertura, verFotos) || '---'],
    ['Estación 1 al entregarla', estacion(r.cierre, verFotos) || '---'],
  ]), espacio());

  poner(par('Supervisión General', r.supervision || '---'));
  poner(tabla(['Equipo de Servicio', columnaDia], [
    ['Estación 1', r.doctoras || '---'],
    ...r.puestos.map(x => [x.nombre, x.persona || '---']),
  ]), espacio());

  const marcados = r.asistencia.filter(s => s.estado);
  if (marcados.length) {
    poner(negrita('Presencia de los servidores:'));
    poner(tabla(['Servidor', 'Presencia'], marcados.map(s => [
      s.nombre,
      ETIQUETA_ASISTENCIA[s.estado] + (s.estado === 'tarde' && lleno(s.hora) ? ` (${horaBonita(s.hora)})` : ''),
    ])), espacio());
  }

  const totalEstacion = renglones(TABLA_ESTACION).reduce((s, [k]) => s + numero(r.conteos[k]), 0);
  poner(negrita('Pacientes asistidos en la estación 1:'), tablaConteo(TABLA_ESTACION, ['Total', totalEstacion]), espacio());

  poner(negrita('Asistencias dentro del templo:'), await p.cartel(r, 'templo'), tablaConteo(TABLA_TEMPLO), espacio());

  // El día: recorrido, personas atendidas, mejoras, logros y versículos
  poner(negrita(`${diaSemana(r.fecha).toUpperCase()} ${fechaCorta(r.fecha)}${r.turno ? ' — ' + r.turno.toUpperCase() : ''}`, { antes: 240 }));

  const area = a => {
    const nota = lleno(a.nota) ? a.nota : 'Sin eventos';
    if (a.estado !== 'hallazgo') return par(a.nombre, nota);
    const detalle = [
      a.riesgo ? 'Riesgo' : '',
      lleno(a.revisor) ? 'Lo encontró: ' + a.revisor : '',
      a.correccion ? 'Corrección: ' + ETIQUETA_CORRECCION[a.correccion] + (lleno(a.queSeHizo) ? ' — ' + a.queSeHizo : '') : '',
      verFotos(a.fotos) ? 'Fotos de lo encontrado: ' + verFotos(a.fotos) : '',
      verFotos(a.fotosCorreccion) ? 'Fotos de la corrección: ' + verFotos(a.fotosCorreccion) : '',
    ].filter(Boolean);
    return par(a.nombre, [nota, ...detalle].join('\n'));
  };
  const revisadas = lista => lista.filter(a => a.estado);
  poner(negrita('Áreas externas del templo supervisadas'));
  poner(revisadas(r.areasExternas).length ? revisadas(r.areasExternas).map(area) : [texto('Sin revisar.')]);
  poner(negrita('Áreas internas al templo supervisadas:'));
  poner(revisadas(r.areasInternas).length ? revisadas(r.areasInternas).map(area) : [texto('Sin revisar.')]);

  poner(negrita('Datos de las personas asistidos, que se animaron a compartir sus datos:'));
  poner(r.pacientes.length ? numerada(r.pacientes.map(x => [
    x.nombre || 'Paciente sin nombre',
    lleno(x.edad) ? x.edad + ' años' : '',
    lleno(x.telefono) ? 'Tel: ' + x.telefono : '',
    lleno(x.hora) ? 'Hora: ' + horaBonita(x.hora) : '',
    lleno(x.doctora) ? 'Atendió: ' + x.doctora : '',
    lleno(x.llegada) ? 'Cómo llegó: ' + x.llegada : '',
    lleno(x.px) ? 'Px: ' + x.px : '',
    lleno(x.dx) ? 'DX: ' + x.dx : '',
    lleno(tratamiento(r, x.tx)) ? 'TX: ' + tratamiento(r, x.tx) : '',
    lleno(x.evolucion) ? 'Evolución: ' + x.evolucion : '',
    lleno(x.ministracion) ? 'Ministración: ' + x.ministracion : '',
    lleno(x.ministradoPor) ? 'Le ministró: ' + x.ministradoPor : '',
    lleno(x.ministracionNota) ? 'Cómo se le ministró: ' + x.ministracionNota : '',
    verFotos(x.fotos) ? 'Fotos: ' + verFotos(x.fotos) : '',
  ]), 200) : [texto('Ninguna.')]);

  poner(negrita('Datos de personas con limitación psicomotriz y/o asistencia por bastón o sillas de ruedas que se animaron a compartir sus datos:'));
  poner(r.traslados.length ? numerada(r.traslados.map(t => [
    t.nombre || 'Persona sin nombre',
    ...datosTraslado({ ...t, hora: horaBonita(t.hora), verFotos: verFotos(t.fotos) }).map(([k, v]) => `${k}: ${v}`),
    t.nota,
  ]), 200) : [texto('Ninguna.')]);

  if (r.medicamentosActivos) {
    const medicamentos = r.medicamentos.filter(x => lleno(x.nombre) || lleno(x.detalle));
    poner(par('Personas que solicitaron medicamentos en la estación 1', String(medicamentos.length)));
    poner(numerada(medicamentos.map(x => [x.nombre, x.detalle].filter(lleno).join(' — '))));
  }
  poner(par('Datos de niños extraviados', lleno(r.ninosDatos) ? r.ninosDatos : '0'));

  poner(negrita('Plan propuesto de mejoras para próximos eventos:'));
  poner(r.mejoras.some(lleno) ? numerada(r.mejoras.filter(lleno)) : [texto('Ninguno.')]);
  poner(negrita('Logros:'));
  poner(r.logros.some(lleno) ? numerada(r.logros.filter(lleno)) : [texto('Ninguno.')]);

  const versiculos = r.versiculos.filter(v => lleno(v.cita) || lleno(v.texto) || lleno(v.comentario));
  if (versiculos.length) {
    poner(negrita('Versículos del día que ministraron nuestro servicio:'));
    for (const v of versiculos) {
      if (lleno(v.cita)) poner(negrita(v.cita));
      if (lleno(v.texto)) poner(texto(`"${v.texto.trim()}"`, { justificado: true }));
      if (lleno(v.comentario)) poner(texto(v.comentario, { justificado: true }));
    }
  }

  // ---------- fotos del servicio: todas juntas en hojas aparte ----------
  const hojasFotos = [p.encabezado(tituloFotos, 32, 160), ...await p.collage(fotos)];

  return [
    p.hoja(MARGEN_NORMAL, hojaSintesis),
    p.hoja(MARGEN_NORMAL, cuerpo),
    p.hoja(MARGEN_NORMAL, hojasFotos),
  ];
}

// ---------- Un reporte solo ----------
// Orden fijo: portada, Visión y Misión, síntesis, reporte detallado y fotos
export async function descargarWord(r) {
  const p = piezas(await cargarLibreria());
  const documento = p.documento(nombreArchivo(r), [
    p.hoja(MARGEN_PORTADA, await p.portada({
      evento: [r.evento, r.tema].filter(lleno).join(' '),
      servicio: servicioDe(r),
      autores: [r.autor],
      equipos: [r.equipo],
    })),
    p.hoja(MARGEN_NORMAL, p.hojaMision()),
    ...await partesDelReporte(p, r),
  ]);
  descargar(await window.docx.Packer.toBlob(documento), nombreArchivo(r) + '.docx');
}

// ---------- Varios servicios en un solo documento (por ejemplo, los días de una conferencia) ----------
export function nombreUnificado(reportes, evento) {
  const lista = enOrden(reportes);
  const fechas = lista[0].fecha === lista.at(-1).fecha ? lista[0].fecha : `${lista[0].fecha} al ${lista.at(-1).fecha}`;
  return `Reporte unificado ${lleno(evento) ? evento.trim() + ' ' : ''}${fechas}`.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ');
}

// Portada, Visión y Misión y síntesis general una sola vez; después cada día completo, en orden de fecha
export async function descargarWordUnificado(reportes, evento) {
  const lista = enOrden(reportes);
  const p = piezas(await cargarLibreria());
  const primero = lista[0];
  const ultimo = lista.at(-1);
  const rango = primero.fecha === ultimo.fecha
    ? `${diaSemana(primero.fecha)} ${fechaCorta(primero.fecha)}`
    : `Del ${diaSemana(primero.fecha)} ${fechaCorta(primero.fecha)} al ${diaSemana(ultimo.fecha)} ${fechaCorta(ultimo.fecha)}`;
  const cuantosServicios = `${lista.length} servicio${lista.length === 1 ? '' : 's'}`;

  // ---------- síntesis general: los números de todos los días juntos y lo que requiere atención ----------
  const enUso = new Set(lista.flatMap(r => gruposDe(r).flatMap(g => g.items.map(([k]) => k))));
  const conteo = (r, k) => (k === 'medicamentos' && !r.medicamentosActivos ? 0 : numero(r.conteos[k]));
  const filas = TABLA_GENERAL.filter(([k]) => enUso.has(k)).map(([k, t]) => {
    const valores = lista.map(r => conteo(r, k));
    return [t, ...valores.map(String), String(valores.reduce((a, b) => a + b, 0))];
  });
  const totales = lista.map(totalAsistencias);
  const filaTotal = Object.assign(['Total asistencias', ...totales.map(String), String(totales.reduce((a, b) => a + b, 0))], { resaltada: true });
  const etiqueta = r => (r.turno ? `${diaCorto(r)} (${r.turno.toLowerCase()})` : diaCorto(r));

  const atencion = lista.flatMap(r => sintesis(r).atencion.map(t => `${etiqueta(r)}: ${t}`));
  const porDia = lista.map(r => {
    const c = cifras(r);
    return {
      nombre: etiqueta(r),
      lineas: [
        [r.evento, lleno(r.tema) ? 'Tema: ' + r.tema : ''].filter(lleno).join(' — '),
        `${c.asistencias} asistencias · ${c.pacientes} pacientes con ficha · ${c.traslados} traslados · ${c.hallazgos} hallazgos`,
        [lleno(r.supervision) ? 'Supervisión: ' + r.supervision : '', r.equipo ? 'Reporta: ' + r.equipo : ''].filter(Boolean).join(' · '),
      ].filter(lleno),
    };
  });
  const hojaGeneral = [
    p.encabezado('SÍNTESIS GENERAL'),
    p.gris([evento, rango, cuantosServicios].filter(lleno).join(' · ')),
    p.gris('Los números de todos los servicios juntos. Después sigue cada día completo: su síntesis, su reporte detallado y sus fotos.', { italics: true, size: 18 }, 200),
    p.tabla(['Asistencia', ...lista.map(columnaDe), 'Total'], [...filas, filaTotal]),
    p.espacio(),
    ...(atencion.length ? [p.cuadroAtencion(atencion), p.espacio()] : []),
    p.tablaTemas(porDia),
  ];

  // ---------- cada día, uno detrás de otro ----------
  const dias = [];
  for (const [i, r] of lista.entries()) {
    dias.push(...await partesDelReporte(p, r, {
      abre: [p.franjaDia(`Día ${i + 1} de ${lista.length} · ${servicioDe(r)}`,
        [r.evento, r.tema].filter(lleno).join(' — ')), p.espacio()],
      dondeFotos: `al final del ${diaCorto(r).toLowerCase()}`,
      tituloFotos: `FOTOS DEL ${servicioDe(r).toUpperCase()}`,
    }));
  }

  const titulo = nombreUnificado(lista, evento);
  const documento = p.documento(titulo, [
    p.hoja(MARGEN_PORTADA, await p.portada({
      evento,
      servicio: rango,
      autores: [sinRepetir(lista.map(r => r.autor)).join(', ')],
      equipos: [sinRepetir(lista.map(r => r.equipo)).join(' · ')],
    })),
    p.hoja(MARGEN_NORMAL, p.hojaMision()),
    p.hoja(MARGEN_NORMAL, hojaGeneral),
    ...dias,
  ]);
  descargar(await window.docx.Packer.toBlob(documento), titulo + '.docx');
}
