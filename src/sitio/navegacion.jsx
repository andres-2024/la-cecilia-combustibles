/*
 * SECCIONES DEL SITIO que aparecen en el menú (MenuModulo.jsx), en el orden de la página.
 * Para agregar una, alcanza con sumarla acá: id (el de la sección), nombre e ícono.
 */
import {
  IconoEstrella,
  IconoPersonas,
  IconoSurtidor,
  IconoTicket,
  IconoTienda
} from '../componentes/Iconos.jsx';

const SECCIONES = [
  { id: 'mercado', nombre: 'Mini-Mercado', Icono: IconoTienda },
  { id: 'playa', nombre: 'Playa de combustibles', Icono: IconoSurtidor },
  { id: 'promos', nombre: 'Promociones', Icono: IconoTicket },
  { id: 'club', nombre: 'La Cecilia Club', Icono: IconoEstrella },
  { id: 'nosotros', nombre: 'Nosotros', Icono: IconoPersonas }
];

/** Secciones disponibles. Si el club no está activo en la base (disponible === false), no aparece. */
export const seccionesDelSitio = clubDisponible =>
  SECCIONES.filter(s => s.id !== 'club' || clubDisponible !== false);
