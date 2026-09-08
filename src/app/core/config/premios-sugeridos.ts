import { Reward } from '../models/reward.model';

/**
 * Catálogo de arranque, con los costos en créditos que pidió el cliente (ver
 * club-rules.ts para la relación puntos/créditos y la escala de niveles que los
 * justifica).
 *
 * Son provisorios: el dueño todavía puede ajustarlos, se cargan una sola vez desde el
 * panel y a partir de ahí se editan desde ahí mismo. Van de más barato a más caro porque
 * así se muestran en el catálogo (RewardService.listar ordena por costoPuntos), no porque
 * el orden acá importe.
 */
export const PREMIOS_SUGERIDOS: Omit<Reward, 'id'>[] = [
  {
    nombre: 'Par de medias técnicas Sharks',
    descripcion: 'Medias técnicas deportivas con la marca del club. Alcanzable desde nivel Silver.',
    costoPuntos: 10_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
  {
    nombre: 'Shaker / Botella deportiva Sharks',
    descripcion: 'Botella deportiva con la marca del club.',
    costoPuntos: 20_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
  {
    nombre: 'Gorra oficial Sharks',
    descripcion: 'Gorra Sharks, talle único.',
    costoPuntos: 40_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
  {
    nombre: 'Remera técnica deportiva',
    descripcion: 'Remera técnica de entrenamiento. Pensada para socios mayoristas Gold.',
    costoPuntos: 80_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
  {
    nombre: 'Mochila deportiva / Bolso Sharks',
    descripcion: 'Mochila o bolso Sharks para entrenar o viajar.',
    costoPuntos: 150_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
  {
    nombre: 'Campera rompeviento / Conjunto térmico Sharks',
    descripcion: 'Campera rompeviento o conjunto térmico de la marca. Exclusivo para altos volúmenes Elite.',
    costoPuntos: 250_000,
    stock: null,
    activo: true,
    fotoUrl: null,
  },
];
