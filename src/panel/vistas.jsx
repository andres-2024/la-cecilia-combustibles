import VistaCatalogo from './VistaCatalogo.jsx';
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
  productos: () => <VistaCatalogo tabla="productos" />, marcas: () => <VistaCatalogo tabla="marcas" />, promociones: () => <VistaCatalogo tabla="promociones" />, vouchers: () => <VistaCatalogo tabla="vouchers" />,
  pedidos: VistaPedidos, comprobantes: VistaComprobantes, clientes: VistaClientes,
  club: VistaClub, precios: VistaPrecios, reclamos: VistaReclamos,
  campanas: VistaCampanas, suscriptores: VistaSuscriptores, usuarios: VistaUsuarios
};
export default VISTAS;
