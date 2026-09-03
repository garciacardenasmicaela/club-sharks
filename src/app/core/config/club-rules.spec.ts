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

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses para un socio Cobre o Silver (o sin especificar nivel)', () => {
    const fecha = new Date('2026-08-22T00:00:00.000Z');
    expect(inicioVentanaVigencia(fecha).toISOString().slice(0, 10)).toBe('2026-02-22');
    expect(inicioVentanaVigencia(fecha, 'cobre').toISOString().slice(0, 10)).toBe('2026-02-22');
    expect(inicioVentanaVigencia(fecha, 'silver').toISOString().slice(0, 10)).toBe('2026-02-22');
  });

  it('retrocede solo 3 meses para un socio Gold o Elite', () => {
    const fecha = new Date('2026-08-22T00:00:00.000Z');
    expect(inicioVentanaVigencia(fecha, 'gold').toISOString().slice(0, 10)).toBe('2026-05-22');
    expect(inicioVentanaVigencia(fecha, 'elite').toISOString().slice(0, 10)).toBe('2026-05-22');
  });
});
