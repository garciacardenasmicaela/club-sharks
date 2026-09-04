import {
  inicioVentanaVigencia,
  puntosParaSiguienteTier,
  puntosPorCompra,
  siguienteTier,
  tierDef,
  tierPorPuntos,
} from './club-rules';

describe('puntosPorCompra', () => {
  it('otorga 100 puntos cada $1.000, el 10% de la compra', () => {
    expect(puntosPorCompra(1000)).toBe(100);
    expect(puntosPorCompra(50000)).toBe(5000);
  });

  it('redondea hacia abajo cuando el monto no es múltiplo del bloque', () => {
    expect(puntosPorCompra(1999)).toBe(199);
  });

  it('no otorga puntos por montos inválidos', () => {
    expect(puntosPorCompra(0)).toBe(0);
    expect(puntosPorCompra(-500)).toBe(0);
    expect(puntosPorCompra(NaN)).toBe(0);
  });
});

describe('tierPorPuntos', () => {
  it('arranca en cobre con cero puntos', () => {
    expect(tierPorPuntos(0)).toBe('cobre');
  });

  it('sube de nivel justo al llegar al umbral, no antes', () => {
    expect(tierPorPuntos(49_999)).toBe('cobre');
    expect(tierPorPuntos(50_000)).toBe('silver');
    expect(tierPorPuntos(299_999)).toBe('silver');
    expect(tierPorPuntos(300_000)).toBe('gold');
    expect(tierPorPuntos(599_999)).toBe('gold');
    expect(tierPorPuntos(600_000)).toBe('elite');
  });

  it('se queda en elite aunque haya muchos más puntos', () => {
    expect(tierPorPuntos(5_000_000)).toBe('elite');
  });
});

describe('siguienteTier / puntosParaSiguienteTier', () => {
  it('da el próximo nivel en orden', () => {
    expect(siguienteTier('cobre')?.id).toBe('silver');
    expect(siguienteTier('silver')?.id).toBe('gold');
    expect(siguienteTier('gold')?.id).toBe('elite');
  });

  it('no hay próximo nivel después de elite', () => {
    expect(siguienteTier('elite')).toBeNull();
  });

  it('calcula cuánto falta para el próximo nivel', () => {
    expect(puntosParaSiguienteTier(45_000)).toBe(5_000);
    expect(puntosParaSiguienteTier(50_000)).toBe(250_000);
  });

  it('no falta nada en el nivel más alto', () => {
    expect(puntosParaSiguienteTier(700_000)).toBe(0);
  });
});

describe('tierDef', () => {
  it('devuelve la definición correcta para cada nivel', () => {
    expect(tierDef('cobre').puntosRequeridos).toBe(0);
    expect(tierDef('silver').puntosRequeridos).toBe(50_000);
    expect(tierDef('gold').puntosRequeridos).toBe(300_000);
    expect(tierDef('elite').puntosRequeridos).toBe(600_000);
  });

  it('el 5% de descuento es fijo en los cuatro niveles', () => {
    expect(tierDef('cobre').descuento).toBe(5);
    expect(tierDef('silver').descuento).toBe(5);
    expect(tierDef('gold').descuento).toBe(5);
    expect(tierDef('elite').descuento).toBe(5);
  });

  it('el descuento no tiene tope en Cobre/Silver, y sí en Gold/Elite', () => {
    expect(tierDef('cobre').descuentoTopeMonto).toBeNull();
    expect(tierDef('silver').descuentoTopeMonto).toBeNull();
    expect(tierDef('gold').descuentoTopeMonto).toBe(500_000);
    expect(tierDef('elite').descuentoTopeMonto).toBe(500_000);
  });

  it('la ventana de permanencia es de 6 meses en Cobre/Silver y de 3 en Gold/Elite', () => {
    expect(tierDef('cobre').mesesVigencia).toBe(6);
    expect(tierDef('silver').mesesVigencia).toBe(6);
    expect(tierDef('gold').mesesVigencia).toBe(3);
    expect(tierDef('elite').mesesVigencia).toBe(3);
  });
});

/**
 * `inicioVentanaVigencia` trabaja con getters/setters LOCALES (getMonth, getDate, etc.),
 * a propósito: corre tanto en el navegador de quien esté mirando (admin) como, del lado
 * de functions/, en el huso UTC de Cloud Functions. Para que estos tests den lo mismo sin
 * importar en qué huso corra la máquina que los ejecuta, se arman las fechas de entrada
 * con el constructor local de Date (año, mes, día — no un string ISO con 'Z') y se leen
 * los resultados con los mismos getters locales, en vez de con toISOString(): así no hay
 * ninguna conversión UTC de por medio que pueda mover el día de un lado y no del otro.
 */
function fechaLocal(anio: number, mes1indexado: number, dia: number, hora = 0, min = 0, seg = 0, ms = 0): Date {
  return new Date(anio, mes1indexado - 1, dia, hora, min, seg, ms);
}

function comoYMD(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses para un socio Cobre o Silver (o sin especificar nivel)', () => {
    const fecha = fechaLocal(2026, 8, 22);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2026-02-22');
    expect(comoYMD(inicioVentanaVigencia(fecha, 'cobre'))).toBe('2026-02-22');
    expect(comoYMD(inicioVentanaVigencia(fecha, 'silver'))).toBe('2026-02-22');
  });

  it('retrocede solo 3 meses para un socio Gold o Elite', () => {
    const fecha = fechaLocal(2026, 8, 22);
    expect(comoYMD(inicioVentanaVigencia(fecha, 'gold'))).toBe('2026-05-22');
    expect(comoYMD(inicioVentanaVigencia(fecha, 'elite'))).toBe('2026-05-22');
  });

  // Bug real: `setMonth(getMonth() - meses)` sin más no rechaza un día que el mes destino
  // no tiene, lo desborda al mes siguiente. Como esto corre todos los días (recálculo
  // diario + cada compra nueva), esos días de desborde afectaban a TODOS los socios de
  // golpe. El criterio correcto (igual que date-fns/Luxon) es recortar al último día real
  // del mes destino, no dejarlo pasarse.
  it('31 de agosto menos 6 meses es el 28 de febrero, no el 3 de marzo (el mes no tiene 31 días)', () => {
    const fecha = fechaLocal(2026, 8, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2026-02-28');
  });

  it('en año bisiesto, el mismo caso cae el 29 de febrero', () => {
    const fecha = fechaLocal(2024, 8, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2024-02-29');
  });

  it('31 de octubre menos 3 meses (Gold/Elite) es el 31 de julio, sin desborde (ese mes sí tiene 31 días)', () => {
    const fecha = fechaLocal(2026, 10, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha, 'gold'))).toBe('2026-07-31');
  });

  it('31 de mayo menos 3 meses (Gold/Elite) es el 28 de febrero, no desborda a marzo', () => {
    const fecha = fechaLocal(2026, 5, 31);
    expect(comoYMD(inicioVentanaVigencia(fecha, 'gold'))).toBe('2026-02-28');
  });

  it('cruza de año correctamente: 15 de febrero menos 6 meses es 15 de agosto del año anterior', () => {
    const fecha = fechaLocal(2026, 2, 15);
    expect(comoYMD(inicioVentanaVigencia(fecha))).toBe('2025-08-15');
  });

  it('conserva la hora del día, no solo la fecha', () => {
    const fecha = fechaLocal(2026, 8, 31, 14, 35, 22, 123);
    const resultado = inicioVentanaVigencia(fecha);
    expect(comoYMD(resultado)).toBe('2026-02-28');
    expect([resultado.getHours(), resultado.getMinutes(), resultado.getSeconds(), resultado.getMilliseconds()]).toEqual([
      14, 35, 22, 123,
    ]);
  });

  it('usa la fecha actual si no se pasa ninguna', () => {
    const esperado = new Date();
    esperado.setMonth(esperado.getMonth() - 6);

    const inicio = inicioVentanaVigencia();

    expect(Math.abs(inicio.getTime() - esperado.getTime())).toBeLessThan(5_000);
  });
});
