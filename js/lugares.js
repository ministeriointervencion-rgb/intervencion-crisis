// Listas de puestos y de áreas del recorrido. El ministerio las puede renombrar, ampliar y ordenar;
// se guardan en el equipo y las usan los reportes nuevos.
import { leerMeta, guardarMeta } from './almacen.js';
import { LUGARES_DE_PARTIDA, estacionNueva } from './modelo.js';

const CLAVE = 'lugares';

export async function leerLugares() {
  const lugares = { ...structuredClone(LUGARES_DE_PARTIDA), ...((await leerMeta(CLAVE)) || {}) };
  for (const k of Object.keys(lugares)) lugares[k] = lugares[k].map(estacionNueva);
  return lugares;
}

export const guardarLugares = lugares => guardarMeta(CLAVE, lugares);
