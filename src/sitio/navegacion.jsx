/*
 * SECCIONES DEL SITIO a las que se puede ir. Las usan el menú ☰ (Cabecera.jsx) y los accesos
 * de la portada (Secciones.jsx): al agregar o renombrar una acá, cambia en los dos lugares.
 */
import {
  IconoEstrella,
  IconoPersonas,
  IconoSurtidor,
  IconoTicket,
  IconoTienda
} from '../componentes/Iconos.jsx';

/** id = sección de la página · portada = aparece también en los accesos de la portada. */
const SECCIONES = [
  {
    id: 'mercado',
    nombre: 'Mini-Mercado',
    detalle: 'Hielo, bebidas y más',
    Icono: IconoTienda,
    portada: true
  },
  {
    id: 'playa',
    nombre: 'Playa de combustibles',
    detalle: 'Carga y lubricantes',
    Icono: IconoSurtidor,
    portada: true
  },
  {
    id: 'promos',
    nombre: 'Promociones y vouchers',
    detalle: 'Ahorra en cada carga',
    Icono: IconoTicket,
    portada: true
  },
  {
    id: 'club',
    nombre: 'La Cecilia Club',
    detalle: 'Suma puntos y canjéalos',
    Icono: IconoEstrella,
    portada: true
  },
  { id: 'nosotros', nombre: 'Nosotros', Icono: IconoPersonas }
];

/** Secciones disponibles. Si el club no está activo en la base (disponible === false), no aparece. */
export const seccionesDelSitio = clubDisponible =>
  SECCIONES.filter(s => s.id !== 'club' || clubDisponible !== false);
