// Reportes hechos en otro aparato que se dejan en la PC del ministerio (datos-locales/reportes-por-cargar.json,
// con el mismo formato del respaldo): el programa los carga solo al abrirse, una sola vez por archivo.
// En la copia publicada en internet ese archivo no existe y no pasa nada.
import { leerMeta, guardarMeta } from './almacen.js';
import { importarRespaldo } from './respaldo.js';

export async function cargarReportesPendientes() {
  let resp;
  try {
    resp = await fetch('datos-locales/reportes-por-cargar.json', { cache: 'no-store' });
  } catch {
    return;
  }
  if (!resp.ok) return;
  const texto = await resp.text();
  let datos;
  try { datos = JSON.parse(texto); } catch { return; }
  const firma = 'por-cargar:' + (datos.reportes || []).map(r => r.id + '@' + r.actualizado).join(',');
  if (await leerMeta(firma)) return;
  if (await importarRespaldo(new Blob([texto]))) await guardarMeta(firma, true);
}
