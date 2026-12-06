// Pantalla principal: los expedientes de servicio, cada uno como una hoja con su pestaña (equipo y fecha).
import { reportesOrdenados } from '../almacen.js';
import { diaSemana, cifras, horaBonita, numero, gruposDe, CONTEOS } from '../modelo.js';
import { leerEquipos } from '../equipos.js';
import { esc, ir, lleno, aviso } from '../util.js';
import { exportarRespaldo, importarRespaldo } from '../respaldo.js';
import { descargarWordUnificado } from '../word.js';

const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
// Color de la pestaña de cada equipo
const COLOR_EQUIPO = { 'Equipo 1': 'terracota', 'Equipo 2': 'azul', 'Equipo 3': 'verde' };

function textoBusqueda(r) {
  return [r.fecha, r.equipo, r.evento, r.tema, r.turno, r.supervision, diaSemana(r.fecha), r.doctoras,
    ...r.pacientes.map(p => p.nombre), ...r.traslados.map(t => t.nombre), ...r.puestos.map(p => p.persona),
    ...r.asistencia.map(s => s.nombre)].join(' ').toLowerCase();
}

function hoja(r) {
  const [, m, d] = r.fecha.split('-');
  const c = cifras(r);
  const horario = [horaBonita(r.inicio), horaBonita(r.fin)].filter(lleno).join(' a ');
  return `
    <button class="hoja" data-id="${esc(r.id)}" data-equipo="${esc(r.equipo || '')}" data-riesgo="${c.riesgos > 0}" data-semana="${lunesDe(r.fecha)}">
      <span class="tilde" aria-hidden="true">✓</span>
      <span class="pestana ${COLOR_EQUIPO[r.equipo] || 'gris'}">${esc(r.equipo || 'Sin equipo')} · ${Number(d)} ${MES[Number(m) - 1]}</span>
      <span class="papel">
        <h3>${esc(diaSemana(r.fecha))}${r.turno ? ' ' + esc(r.turno.toLowerCase()) : ''} — ${esc(r.evento || 'Servicio')}</h3>
        <p>${[lleno(r.supervision) && 'Supervisó ' + esc(r.supervision), horario].filter(Boolean).join(' · ') || 'Sin datos de supervisión'}</p>
        <span class="secciones">
          <span>🩺 Pacientes <b>${c.pacientes}</b></span>
          <span>♿ Traslados <b>${c.traslados}</b></span>
          <span>🔧 Hallazgos <b>${c.hallazgos}</b>${c.pendientes ? `<i>${c.pendientes} pend.</i>` : ''}</span>
          <span>🙋 Servidores <b>${c.servidoresAnotados ? c.servidores : '—'}</b></span>
        </span>
        <span class="hoja-pie">
          <span class="marca total">🤝 ${c.asistencias} asistencia${c.asistencias === 1 ? '' : 's'}</span>
          ${c.riesgos ? `<span class="marca riesgo">⚠ ${c.riesgos} con riesgo</span>` : ''}
          ${r.cierre.foto ? '<span class="marca ok">✓ Estación entregada</span>' : '<span class="marca falta">Sin foto de cierre</span>'}
        </span>
      </span>
    </button>`;
}

// Semana de lunes a domingo a la que pertenece una fecha (sirve para juntar los días de una conferencia)
function lunesDe(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d);
  dia.setDate(d - ((dia.getDay() + 6) % 7));
  return `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`;
}
function nombreSemana(lunes) {
  const [a, m, d] = lunes.split('-').map(Number);
  const fin = new Date(a, m - 1, d + 6);
  const mesIni = MES[m - 1].toLowerCase();
  const mesFin = MES[fin.getMonth()].toLowerCase();
  return `Semana del ${d}${mesIni === mesFin ? '' : ' ' + mesIni} al ${fin.getDate()} ${mesFin}`;
}

// Detalle de las asistencias sumadas de todos los expedientes, por grupo
function detalleAsistencias(suma, conMedicamentos) {
  return gruposDe({ medicamentosActivos: conMedicamentos }).map(g => {
    const sub = g.items.reduce((s, [k]) => s + suma[k], 0);
    return `
      <div class="libro-grupo">
        <div class="libro-fila cabeza"><span>${esc(g.titulo)}</span><b>${sub}</b></div>
        ${g.items.map(([k, t]) => `<div class="libro-fila"><span>${esc(t)}</span><b>${suma[k]}</b></div>`).join('')}
      </div>`;
  }).join('');
}

export async function vistaLista(raiz) {
  const reportes = await reportesOrdenados();
  const equipos = (await leerEquipos()).map(e => e.nombre);
  const total = reportes.reduce((s, r) => {
    const c = cifras(r);
    return { pacientes: s.pacientes + c.pacientes, hallazgos: s.hallazgos + c.hallazgos, traslados: s.traslados + c.traslados, asistencias: s.asistencias + c.asistencias };
  }, { pacientes: 0, hallazgos: 0, traslados: 0, asistencias: 0 });
  // Los medicamentos solo cuentan en los expedientes donde la doctora los habilitó
  const cuenta = (r, k) => (k === 'medicamentos' && !r.medicamentosActivos ? 0 : numero(r.conteos[k]));
  const suma = Object.fromEntries(CONTEOS.map(([k]) => [k, reportes.reduce((s, r) => s + cuenta(r, k), 0)]));
  const conMedicamentos = reportes.some(r => r.medicamentosActivos);

  raiz.innerHTML = `
    <header class="portada-lista">
      <h1>Expedientes de servicio</h1>
      <p class="gran-total"><b>${total.asistencias}</b> asistencias en total</p>
      <p class="tira">
        <span><b>${reportes.length}</b> expedientes</span>
        <span><b>${total.pacientes}</b> pacientes</span>
        <span><b>${total.traslados}</b> traslados</span>
        <span><b>${total.hallazgos}</b> hallazgos</span>
      </p>
    </header>
    <details class="libro-asistencias">
      <summary>Detalle de las asistencias <span class="tenue">(todos los expedientes)</span></summary>
      ${detalleAsistencias(suma, conMedicamentos)}
    </details>
    ${reportes.length ? `
      <div class="filtros">
        <input class="buscar" id="buscar" type="search" placeholder="Buscar día, paciente o servidor">
        ${reportes.length > 1 ? '<div class="acciones"><button type="button" class="boton chico" id="unir">📑 Unir reportes en un Word</button></div>' : ''}
        <div class="panel-unir" id="panel-unir" hidden>
          <h3>Unir reportes en un solo Word</h3>
          <p class="tenue">Ya quedan marcados los de la semana más reciente. Toca un reporte para quitarlo o agregarlo, o escoge otra semana.</p>
          <div class="chips" id="semanas"></div>
          <label class="campo-evento">Nombre del evento en la portada
            <input id="evento-unido" type="text" placeholder="Ejemplo: Conferencia Déboras 2026">
          </label>
          <div class="acciones">
            <button type="button" class="boton principal" id="descargar-unido">Descargar Word unificado</button>
            <button type="button" class="boton" id="cancelar-unir">Cancelar</button>
          </div>
        </div>
        <div class="chips chips-filtro" id="filtro">
          <button type="button" class="chip activo" data-filtro="">Todos</button>
          ${equipos.map(e => `<button type="button" class="chip" data-filtro="${esc(e)}">${esc(e)}</button>`).join('')}
          <button type="button" class="chip" data-filtro="riesgo">⚠ Con riesgo</button>
        </div>
      </div>
      <div class="pila" id="pila">${reportes.map(hoja).join('')}</div>
      <p class="tenue" id="sin-resultados" hidden>No hay expedientes que coincidan.</p>`
    : `
      <div class="vacio">
        <h3>Todavía no hay expedientes</h3>
        <p>Toca <b>Abrir expediente nuevo</b> para llenar el primero.</p>
      </div>`}
    <div class="respaldo">
      <p>Para pasar los expedientes a otro equipo (por ejemplo, de la PC al teléfono), guarda un respaldo aquí y ábrelo allá.</p>
      <div class="acciones">
        <button class="boton chico" id="exportar">Guardar respaldo</button>
        <button class="boton chico" id="importar">Cargar respaldo</button>
        <input type="file" id="archivo-respaldo" accept=".json,application/json" hidden>
      </div>
    </div>
    <button class="flotante" id="nuevo">✎ Abrir expediente nuevo</button>`;

  raiz.querySelector('#nuevo').onclick = () => ir('#/nuevo');
  // Al unir, tocar un reporte lo marca o lo desmarca; si no, lo abre
  let uniendo = false;
  const marcados = new Set();
  raiz.querySelectorAll('.hoja').forEach(b => {
    b.onclick = () => {
      if (!uniendo) { ir('#/ver/' + b.dataset.id); return; }
      marcados.has(b.dataset.id) ? marcados.delete(b.dataset.id) : marcados.add(b.dataset.id);
      pintarMarcados();
    };
  });
  if (reportes.length > 1) prepararUnir();

  function pintarMarcados() {
    raiz.querySelectorAll('.hoja').forEach(b => {
      b.classList.toggle('marcada', marcados.has(b.dataset.id));
      b.setAttribute('aria-pressed', marcados.has(b.dataset.id));
    });
    const elegidos = reportes.filter(r => marcados.has(r.id));
    const boton = raiz.querySelector('#descargar-unido');
    boton.disabled = elegidos.length < 2;
    boton.textContent = `Descargar Word unificado (${elegidos.length})`;
    // El nombre del evento sale del primer día marcado, mientras no se haya escrito otro a mano
    const evento = raiz.querySelector('#evento-unido');
    const primero = [...elegidos].sort((a, b) => (a.fecha + a.turno).localeCompare(b.fecha + b.turno))[0];
    if (!evento.dataset.escrito) evento.value = primero?.evento || '';
    raiz.querySelectorAll('#semanas .chip').forEach(ch => {
      const deSemana = reportes.filter(r => lunesDe(r.fecha) === ch.dataset.semana);
      ch.classList.toggle('activo', deSemana.length === elegidos.length && deSemana.every(r => marcados.has(r.id)));
    });
  }

  function prepararUnir() {
    const panel = raiz.querySelector('#panel-unir');
    const botonUnir = raiz.querySelector('#unir');
    const flotante = raiz.querySelector('#nuevo');
    const semanas = [...new Set(reportes.map(r => lunesDe(r.fecha)))]; // de la más reciente a la más vieja
    const marcarSemana = lunes => {
      marcados.clear();
      reportes.filter(r => lunesDe(r.fecha) === lunes).forEach(r => marcados.add(r.id));
      pintarMarcados();
    };
    raiz.querySelector('#semanas').innerHTML = semanas.slice(0, 6).map(s => {
      const n = reportes.filter(r => lunesDe(r.fecha) === s).length;
      return `<button type="button" class="chip" data-semana="${s}">${esc(nombreSemana(s))} (${n})</button>`;
    }).join('');
    raiz.querySelector('#semanas').onclick = e => {
      const chip = e.target.closest('.chip');
      if (chip) marcarSemana(chip.dataset.semana);
    };
    const evento = raiz.querySelector('#evento-unido');
    evento.oninput = () => { evento.dataset.escrito = evento.value.trim() ? '1' : ''; };

    const cambiarModo = activo => {
      uniendo = activo;
      panel.hidden = !activo;
      botonUnir.hidden = activo;
      flotante.hidden = activo;
      raiz.querySelector('#pila').classList.toggle('uniendo', activo);
      if (activo) marcarSemana(semanas[0]);
      else { marcados.clear(); pintarMarcados(); }
    };
    botonUnir.onclick = () => cambiarModo(true);
    raiz.querySelector('#cancelar-unir').onclick = () => cambiarModo(false);

    raiz.querySelector('#descargar-unido').onclick = async e => {
      const boton = e.currentTarget;
      const elegidos = reportes.filter(r => marcados.has(r.id));
      if (elegidos.length < 2) return;
      boton.disabled = true;
      boton.textContent = 'Preparando Word…';
      try {
        await descargarWordUnificado(elegidos, evento.value.trim());
        aviso('Word unificado guardado en Descargas');
      } catch (err) {
        console.error(err);
        aviso('No se pudo crear el Word. Intenta de nuevo.');
      }
      pintarMarcados();
    };
  }

  if (reportes.length) {
    const textos = new Map(reportes.map(r => [r.id, textoBusqueda(r)]));
    const buscar = raiz.querySelector('#buscar');
    const filtro = raiz.querySelector('#filtro');
    let elegido = '';
    const aplicar = () => {
      const q = buscar.value.trim().toLowerCase();
      let visibles = 0;
      raiz.querySelectorAll('.hoja').forEach(b => {
        const pasaFiltro = !elegido || (elegido === 'riesgo' ? b.dataset.riesgo === 'true' : b.dataset.equipo === elegido);
        const ver = pasaFiltro && (!q || textos.get(b.dataset.id).includes(q));
        b.hidden = !ver;
        visibles += ver;
      });
      raiz.querySelector('#sin-resultados').hidden = visibles > 0;
    };
    buscar.oninput = aplicar;
    filtro.onclick = e => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      elegido = chip.dataset.filtro;
      filtro.querySelectorAll('.chip').forEach(x => x.classList.toggle('activo', x === chip));
      aplicar();
    };
  }

  raiz.querySelector('#exportar').onclick = exportarRespaldo;
  const archivo = raiz.querySelector('#archivo-respaldo');
  raiz.querySelector('#importar').onclick = () => archivo.click();
  archivo.onchange = async () => {
    if (archivo.files[0] && await importarRespaldo(archivo.files[0])) vistaLista(raiz);
  };
}
