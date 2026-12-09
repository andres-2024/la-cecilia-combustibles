import { useEffect, useState } from 'react';
import Tooltip from '../componentes/Tooltip.jsx';
import { AuthProvider, useAuth } from '../contextos/Auth.jsx';
import { CarritoProvider } from '../contextos/Carrito.jsx';
import { CatalogoProvider, useCatalogo } from '../contextos/Catalogo.jsx';
import { ClubProvider } from '../contextos/Club.jsx';
import { ConfirmarProvider } from '../contextos/Confirmar.jsx';
import { PerfilProvider } from '../contextos/Perfil.jsx';
import { ToastProvider } from '../contextos/Toast.jsx';
import { UIProvider, useUI } from '../contextos/UI.jsx';
import { Cabecera, Menu } from './Cabecera.jsx';
import Carrusel from './Carrusel.jsx';
import CarritoPanel from './CarritoPanel.jsx';
import DialogoClub, { DialogoVoucher } from './DialogoClub.jsx';
import DialogoCelular from './DialogoCelular.jsx';
import DialogoCuenta from './DialogoCuenta.jsx';
import DialogoDatos from './DialogoDatos.jsx';
import { DialogoComprobante, DialogoMisComprobantes } from './DialogosComprobantes.jsx';
import DialogoLibro from './DialogoLibro.jsx';
import DialogoLogin from './DialogoLogin.jsx';
import DialogoNuevaClave from './DialogoNuevaClave.jsx';
import DialogoProducto from './DialogoProducto.jsx';
import { BandaLibro, Catalogo, Cinta, Lateral, Nosotros, Pie, SeccionClub, Vouchers } from './Secciones.jsx';

/** Todos los proveedores de datos del sitio, en el orden en que dependen unos de otros. */
export function Proveedores({ children }) {
  return (
    <ToastProvider>
      <ConfirmarProvider>
        <AuthProvider>
          <CatalogoProvider>
            <ClubProvider>
              <PerfilProvider>
                <CarritoProvider>
                  <UIProvider>{children}</UIProvider>
                </CarritoProvider>
              </PerfilProvider>
            </ClubProvider>
          </CatalogoProvider>
        </AuthProvider>
      </ConfirmarProvider>
    </ToastProvider>
  );
}

export default function App() {
  return <Proveedores><Sitio /></Proveedores>;
}

function Sitio() {
  const { panel, cerrarPanel, abrirProducto, productoId } = useUI();
  const { abrirLogin } = useAuth();
  const { estado, producto } = useCatalogo();
  const [busqueda, setBusqueda] = useState('');

  // Esc cierra el menú y el carrito; al abrir un panel el foco pasa a su primer botón.
  useEffect(() => {
    const tecla = e => { if (e.key === 'Escape') cerrarPanel(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [cerrarPanel]);
  useEffect(() => {
    if (!panel) return;
    const el = document.getElementById(panel === 'menu' ? 'menu' : 'drawer');
    setTimeout(() => (el?.querySelector('button,a') || el)?.focus(), 0);
  }, [panel]);

  // Enlaces directos: #producto-12 abre la ficha; #recuperar abre "recuperar contraseña".
  useEffect(() => {
    if (location.hash === '#recuperar') {
      history.replaceState(null, '', location.pathname);
      setTimeout(() => abrirLogin(null, 'rec'), 0);
    }
  }, [abrirLogin]);
  useEffect(() => {
    if (estado !== 'ok') return;
    const abrirDelEnlace = () => {
      const m = location.hash.match(/^#producto-(\d+)$/);
      if (m && producto(m[1])) abrirProducto(m[1]);
    };
    abrirDelEnlace();
    addEventListener('hashchange', abrirDelEnlace);
    return () => removeEventListener('hashchange', abrirDelEnlace);
  }, [estado, producto, abrirProducto]);
  useEffect(() => {
    if (productoId != null && location.hash !== '#producto-' + productoId) history.replaceState(null, '', '#producto-' + productoId);
  }, [productoId]);

  const buscar = texto => {
    setBusqueda(texto);
    if (texto) document.getElementById('mercado')?.scrollIntoView();
  };

  return (
    <>
      <a className="skip" href="#mercado">Saltar al contenido</a>
      <div id="ov" className={panel ? 'on' : ''} onClick={cerrarPanel} />
      <Menu />
      <Cabecera onBuscar={buscar} />
      <main>
        <div className="wrap layout">
          <Lateral />
          <Carrusel />
          <Cinta />
        </div>
        <Catalogo busqueda={busqueda} />
        <Vouchers />
        <SeccionClub />
        <Nosotros />
        <BandaLibro />
      </main>
      <Pie />
      <CarritoPanel />
      <DialogoLogin />
      <DialogoNuevaClave />
      <DialogoCuenta />
      <DialogoClub />
      <DialogoDatos />
      <DialogoCelular />
      <DialogoVoucher />
      <DialogoComprobante />
      <DialogoMisComprobantes />
      <DialogoProducto />
      <DialogoLibro />
      <Tooltip />
    </>
  );
}
