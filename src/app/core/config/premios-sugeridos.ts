import { Reward } from '../models/reward.model';

/**
 * Catálogo de arranque, con los costos en créditos que pidió el cliente (ver
 * club-rules.ts para la relación puntos/créditos y la escala de niveles que los
 * justifica).
 *
 * Son provisorios: el dueño todavía puede ajustarlos, se cargan una sola vez desde el
 * panel y a partir de ahí se editan desde ahí mismo.
 */
export const PREMIOS_SUGERIDOS: Omit<Reward, 'id'>[] = [
  {
    nombre: 'Par de medias técnicas Sharks',
    descripcion: 'Medias técnicas deportivas con la marca del club. Alcanzable desde nivel Silver.',
    costoPuntos: 10_000,
    stock: null,
    activo: true,
    orden: 0,
  },
  {
    nombre: 'Shaker / Botella deportiva Sharks',
    descripcion: 'Botella deportiva con la marca del club.',
    costoPuntos: 20_000,
    stock: null,
    activo: true,
    orden: 1,
  },
  {
    nombre: 'Gorra oficial Sharks',
    descripcion: 'Gorra Sharks, talle único.',
    costoPuntos: 40_000,
    stock: null,
    activo: true,
    orden: 2,
  },
  {
    nombre: 'Remera técnica deportiva',
    descripcion: 'Remera técnica de entrenamiento. Pensada para socios mayoristas Gold.',
    costoPuntos: 80_000,
    stock: null,
    activo: true,
    orden: 3,
  },
  {
    nombre: 'Mochila deportiva / Bolso Sharks',
    descripcion: 'Mochila o bolso Sharks para entrenar o viajar.',
    costoPuntos: 150_000,
    stock: null,
    activo: true,
    orden: 4,
  },
  {
    nombre: 'Campera rompeviento / Conjunto térmico Sharks',
    descripcion: 'Campera rompeviento o conjunto térmico de la marca. Exclusivo para altos volúmenes Elite.',
    costoPuntos: 250_000,
    stock: null,
    activo: true,
    orden: 5,
  },
];
