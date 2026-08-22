import { Reward } from '../models/reward.model';

/**
 * Catálogo de arranque, tomado de los ejemplos del pliego.
 *
 * Son provisorios: el dueño todavía tiene que definir los premios y los puntos reales.
 * Se cargan una sola vez desde el panel y a partir de ahí se editan desde ahí mismo.
 */
export const PREMIOS_SUGERIDOS: Omit<Reward, 'id'>[] = [
  {
    nombre: 'Cupón de $2.500 OFF',
    descripcion: 'Descuento de $2.500 en tu próxima compra.',
    costoPuntos: 2_500,
    stock: null,
    activo: true,
    orden: 0,
  },
  {
    nombre: 'Botella / Shaker Sharks',
    descripcion: 'Botella deportiva con la marca del club.',
    costoPuntos: 5_000,
    stock: null,
    activo: true,
    orden: 1,
  },
  {
    nombre: 'Gorra de la marca',
    descripcion: 'Gorra Sharks, talle único.',
    costoPuntos: 10_000,
    stock: null,
    activo: true,
    orden: 2,
  },
  {
    nombre: 'Remera técnica deportiva',
    descripcion: 'Remera técnica de entrenamiento.',
    costoPuntos: 20_000,
    stock: null,
    activo: true,
    orden: 3,
  },
  {
    nombre: 'Mochila deportiva',
    descripcion: 'Mochila Sharks para entrenar o viajar.',
    costoPuntos: 40_000,
    stock: null,
    activo: true,
    orden: 4,
  },
  {
    nombre: 'Voucher de $75.000 OFF',
    descripcion: 'Descuento de $75.000 en compras mayoristas.',
    costoPuntos: 75_000,
    stock: null,
    activo: true,
    orden: 5,
  },
];
