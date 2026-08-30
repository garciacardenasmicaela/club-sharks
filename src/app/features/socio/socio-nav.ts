import { SubNavLink } from '../../shared/components/sub-nav/sub-nav.component';

/** Secciones del panel del socio. */
export const SOCIO_LINKS: SubNavLink[] = [
  { label: 'Dashboard', path: '/socio', exact: true },
  { label: 'Premios', path: '/socio/premios' },
  { label: 'Mis cupones', path: '/socio/cupones' },
  { label: 'Movimientos', path: '/socio/movimientos' },
  { label: 'Mi carnet', path: '/socio/carnet' },
  { label: 'Comercios', path: '/socio/comercios' },
  { label: 'Soporte', path: '/soporte' },
];
