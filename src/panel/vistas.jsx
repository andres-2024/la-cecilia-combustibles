/*
 * MAPA DE VISTAS: une el id de cada pestaña con el componente que la dibuja.
 * Para agregar una sección al panel: crear la vista, sumarla acá y en el menú (lib/menu.js).
 * Cada vista recibe: sub (parte elegida en el menú), irSub(parte), ir({ sec, sub }) y cuentas.
 */
import VistaCatalogo from './VistaCatalogo.jsx';
import VistaDatosPago from './DatosPago.jsx';
import VistaInicio from './VistaInicio.jsx';
import VistaCampanas from './VistaCampanas.jsx';
import VistaClientes from './VistaClientes.jsx';
import VistaClub from './VistaClub.jsx';
import VistaComprobantes from './VistaComprobantes.jsx';
import VistaPedidos from './VistaPedidos.jsx';
import VistaPrecios from './VistaPrecios.jsx';
import VistaReclamos from './VistaReclamos.jsx';
import VistaSuscriptores from './VistaSuscriptores.jsx';
import VistaUsuarios from './VistaUsuarios.jsx';

// Qué componente dibuja cada pestaña del panel.
const VISTAS = {
  inicio: VistaInicio,
  pago: VistaDatosPago,
  productos: () => <VistaCatalogo tabla="productos" />,
  marcas: () => <VistaCatalogo tabla="marcas" />,
  promociones: () => <VistaCatalogo tabla="promociones" />,
  vouchers: () => <VistaCatalogo tabla="vouchers" />,
  fondos: () => <VistaCatalogo tabla="fondos" />,
  pedidos: VistaPedidos,
  comprobantes: VistaComprobantes,
  clientes: VistaClientes,
  club: VistaClub,
  precios: VistaPrecios,
  reclamos: VistaReclamos,
  campanas: VistaCampanas,
  suscriptores: VistaSuscriptores,
  usuarios: VistaUsuarios
};
export default VISTAS;
