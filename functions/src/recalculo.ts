import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { db } from './admin.js';
import { tierPorPuntos } from './config.js';
import { sumarPuntosVigentes } from './puntos.js';
import { AppUser } from './types.js';

/** Cuántos socios se procesan en paralelo por tanda. Ni uno por uno (lento: con muchos
 *  socios, 300s no alcanza) ni todos de una (una base grande dispara miles de conexiones
 *  simultáneas a Firestore de golpe, arriesgando cuotas/contención) — un tamaño de tanda
 *  moderado consigue la mayor parte de la ganancia de paralelizar sin ese riesgo. */
const TAMANO_TANDA = 25;

/**
 * Recalcula la ventana de vigencia (regla de los 6 meses) y el nivel de un socio. Devuelve
 * `true` si algo cambió (para el conteo del log), `false` si ya estaba al día.
 */
async function recalcularVigenciaDeSocio(socio: AppUser): Promise<boolean> {
  const vigentes = await sumarPuntosVigentes(socio.uid, socio.tier);
  const tier = tierPorPuntos(vigentes);

  if (vigentes === socio.puntosVigentes && tier === socio.tier) return false;

  await db.collection('users').doc(socio.uid).update({ puntosVigentes: vigentes, tier });
  return true;
}

/**
 * Recalcula todos los socios activos, en tandas de `TAMANO_TANDA` en paralelo (no uno por
 * uno): cada socio es completamente independiente del resto (su propia lectura de
 * `transactions`, su propio `users/{uid}`), así que no hay nada que se pueda pisar entre
 * ellos al procesarlos juntos.
 *
 * Separada del `onSchedule` de más abajo para poder testearla directo con el fake de
 * Firestore — mismo patrón que `ajustarPuntos`/`registrarSesionCore`.
 */
export async function recalcularVigenciaTodos(): Promise<{ total: number; actualizados: number }> {
  const socios = await db.collection('users').where('activo', '==', true).get();
  const todos = socios.docs.map((d) => d.data() as AppUser);

  let actualizados = 0;
  for (let i = 0; i < todos.length; i += TAMANO_TANDA) {
    const tanda = todos.slice(i, i + TAMANO_TANDA);
    const resultados = await Promise.all(tanda.map((socio) => recalcularVigenciaDeSocio(socio)));
    actualizados += resultados.filter(Boolean).length;
  }

  return { total: todos.length, actualizados };
}

/**
 * Corrida diaria que aplica la regla de los 6 meses: recalcula la ventana de vigencia de
 * cada socio activo y reacomoda su nivel si dejó de comprar.
 *
 * Reemplaza el botón manual "Recalcular" del panel de Socios, que sigue disponible para
 * forzar un recálculo puntual.
 *
 * `timeoutSeconds`/`memory` explícitos (el default de una función programada es 60s): aun
 * procesando de a `TAMANO_TANDA` en paralelo, una base de socios muy grande puede necesitar
 * más que el default — si igual llegara a cortarse a mitad de camino, no pasa nada grave:
 * mañana vuelve a correr sobre TODOS los socios activos (no es incremental), así que
 * cualquiera que se haya salteado hoy queda al día mañana. Mismo criterio que ya usa
 * `cerrarAnio` en historial.ts.
 */
export const recalcularVigenciaDiaria = onSchedule(
  { schedule: '30 5 * * *', timeZone: 'America/Argentina/Buenos_Aires', memory: '512MiB', timeoutSeconds: 300 },
  async () => {
    const { total, actualizados } = await recalcularVigenciaTodos();
    logger.info(`recalcularVigenciaDiaria: ${actualizados}/${total} socios actualizados.`);
  },
);
