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
    expect(tierPorPuntos(19_999)).toBe('cobre');
    expect(tierPorPuntos(20_000)).toBe('silver');
    expect(tierPorPuntos(59_999)).toBe('silver');
    expect(tierPorPuntos(60_000)).toBe('gold');
    expect(tierPorPuntos(149_999)).toBe('gold');
    expect(tierPorPuntos(150_000)).toBe('elite');
  });

  it('se queda en elite aunque haya muchos más puntos', () => {
    expect(tierPorPuntos(1_000_000)).toBe('elite');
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
    expect(puntosParaSiguienteTier(15_000)).toBe(5_000);
    expect(puntosParaSiguienteTier(20_000)).toBe(40_000);
  });

  it('no falta nada en el nivel más alto', () => {
    expect(puntosParaSiguienteTier(200_000)).toBe(0);
  });
});

describe('tierDef', () => {
  it('devuelve la definición correcta para cada nivel', () => {
    expect(tierDef('gold').descuento).toBe(10);
    expect(tierDef('elite').descuento).toBe(15);
    expect(tierDef('cobre').descuento).toBe(0);
  });
});

describe('inicioVentanaVigencia', () => {
  it('retrocede 6 meses desde la fecha dada', () => {
    const inicio = inicioVentanaVigencia(new Date('2026-08-22T00:00:00.000Z'));
    expect(inicio.toISOString().slice(0, 10)).toBe('2026-02-22');
  });
});
