import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { db } from './admin.js';
import { tierPorPuntos } from './config.js';
import { sumarPuntosVigentes } from './puntos.js';
import { AppUser } from './types.js';

/**
 * Corrida diaria que aplica la regla de los 6 meses: recalcula la ventana de vigencia de
 * cada socio activo y reacomoda su nivel si dejó de comprar.
 *
 * Reemplaza el botón manual "Recalcular" del panel de Socios, que sigue disponible para
 * forzar un recálculo puntual.
 *
 * `timeoutSeconds`/`memory` explícitos (el default de una función programada es 60s): el
 * loop hace una consulta a Firestore por cada socio activo, una por una — con el club
 * chico entra de sobra en el default, pero si la base de socios crece, 60s se queda corto
 * y la corrida se corta a mitad de camino SIN avisar (quedan algunos socios recalculados y
 * otros no, hasta el otro día). Mismo criterio que ya usa `cerrarAnio` en historial.ts.
 */
export const recalcularVigenciaDiaria = onSchedule(
  { schedule: '30 5 * * *', timeZone: 'America/Argentina/Buenos_Aires', memory: '512MiB', timeoutSeconds: 300 },
  async () => {
    const ahora = new Date();
    const socios = await db.collection('users').where('activo', '==', true).get();

    let actualizados = 0;
    for (const doc of socios.docs) {
      const socio = doc.data() as AppUser;
      const vigentes = await sumarPuntosVigentes(socio.uid, socio.tier, ahora);
      const tier = tierPorPuntos(vigentes);

      if (vigentes !== socio.puntosVigentes || tier !== socio.tier) {
        await doc.ref.update({ puntosVigentes: vigentes, tier });
        actualizados++;
      }
    }

    logger.info(`recalcularVigenciaDiaria: ${actualizados}/${socios.size} socios actualizados.`);
  },
);
