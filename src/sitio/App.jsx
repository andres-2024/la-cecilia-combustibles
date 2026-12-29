/*
 * SITIO PÚBLICO COMPLETO. Es el mejor archivo para empezar a leer el código.
 *   1. Proveedores: envuelve el sitio con los contextos (los datos compartidos).
 *   2. Sitio: coloca en orden el encabezado, las secciones, el pie y las ventanas.
 * Las ventanas (Dialogo…) están siempre colocadas, pero solo dibujan su contenido al abrirse.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Tooltip from '../componentes/Tooltip.jsx';
import { AuthProvider, useAuth } from '../contextos/Auth.jsx';
import { CarritoProvider } from '../contextos/Carrito.jsx';
import { CatalogoProvider, useCatalogo } from '../contextos/Catalogo.jsx';
import { ClubProvider, useClub } from '../contextos/Club.jsx';
import { ComprasProvider } from '../contextos/Compras.jsx';
import { ConfirmarProvider } from '../contextos/Confirmar.jsx';
import { PerfilProvider } from '../contextos/Perfil.jsx';
import { ToastProvider } from '../contextos/Toast.jsx';
import { UIProvider, useUI } from '../contextos/UI.jsx';
import { buscar, elementosPagina, indicePagina, indiceProductos } from '../lib/buscador.js';
import { Cabecera } from './Cabecera.jsx';
import FiestaPuntos from './FiestaPuntos.jsx';
import MenuModulo from './MenuModulo.jsx';
import Carrusel from './Carrusel.jsx';
import CarritoPanel from './CarritoPanel.jsx';
import DialogoClub, { DialogoVoucher } from './DialogoClub.jsx';
import { DialogoGracias, DialogoMisPedidos } from './Compras.jsx';
import DialogoCelular from './DialogoCelular.jsx';
import DialogoCuenta from './DialogoCuenta.jsx';
import DialogoDatos from './DialogoDatos.jsx';
import { DialogoComprobante, DialogoMisComprobantes } from './DialogosComprobantes.jsx';
import DialogoLibro from './DialogoLibro.jsx';
import DialogoLogin from './DialogoLogin.jsx';
import DialogoNuevaClave from './DialogoNuevaClave.jsx';
import DialogoProducto from './DialogoProducto.jsx';
import { ResultadosPagina, ResumenBusqueda } from './Resultados.jsx';
import { BandaLibro, Catalogo, Cinta, Nosotros, Pie, SeccionClub, Vouchers } from './Secciones.jsx';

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
                  <UIProvider>
                    <ComprasProvider>{children}</ComprasProvider>
                  </UIProvider>
                </CarritoProvider>
              </PerfilProvider>
            </ClubProvider>
          </CatalogoProvider>
        </AuthProvider>
      </ConfirmarProvider>
    </ToastProvider>
  );
}

/** Componente principal: los proveedores por fuera y el sitio por dentro. */
export default function App() {
  return (
    <Proveedores>
      <Sitio />
    </Proveedores>
  );
}

/** Estructura de la página y comportamientos generales (teclado, enlaces directos, buscador). */
function Sitio() {
  const { panel, cerrarPanel, abrirProducto, productoId } = useUI();
  const { abrirLogin } = useAuth();
  const { estado, producto, productos, promos, vouchers } = useCatalogo();
  const club = useClub();
  const [busqueda, setBusqueda] = useState('');

  // BUSCADOR: los índices se arman una sola vez y se vuelven a armar solo si cambian los datos.
  const idxProductos = useMemo(() => indiceProductos(productos), [productos]);
  const idxPagina = useMemo(
    () =>
      indicePagina(
        elementosPagina({
          promos,
          vouchers,
          club:
            club.disponible === false ? null : { productos: club.productos, canjes: club.canjes }
        })
      ),
    [promos, vouchers, club.disponible, club.productos, club.canjes]
  );
  // null = no se está buscando (campo vacío o con una sola letra): se ve la página completa.
  const resultados = useMemo(
    () => buscar(busqueda, { productos: idxProductos, pagina: idxPagina }),
    [busqueda, idxProductos, idxPagina]
  );
  const buscando = !!resultados;

  // Termina la búsqueda y va a una sección ("club", "playa"…) o, sin sección, al comienzo.
  const destino = useRef('');
  const salirDeBusqueda = useCallback((seccion = '') => {
    destino.current = seccion;
    setBusqueda('');
  }, []);
  // Los resultados están al comienzo de la página. Al salir, se va a la sección elegida, que
  // recién ahora vuelve a estar visible.
  const palabras = resultados?.terminos.join(' ') || '';
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    const el = destino.current && document.getElementById(destino.current);
    destino.current = '';
    if (el) el.scrollIntoView();
    else window.scrollTo({ top: 0 });
  }, [palabras]);

  // Mientras se busca, el resto de la página está oculto: un enlace a una sección (menú,
  // resultados…) primero termina la búsqueda.
  useEffect(() => {
    if (!buscando) return;
    const tocar = e => {
      const id = e.target.closest?.('a[href^="#"]')?.getAttribute('href').slice(1);
      if (!id || id === 'resultados' || id.startsWith('producto-')) return;
      e.preventDefault();
      history.pushState(null, '', '#' + id);
      salirDeBusqueda(id);
    };
    document.addEventListener('click', tocar);
    return () => document.removeEventListener('click', tocar);
  }, [buscando, salirDeBusqueda]);

  // Esc cierra el menú y el carrito.
  useEffect(() => {
    const tecla = e => {
      if (e.key === 'Escape') cerrarPanel();
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [cerrarPanel]);

  // Al abrir el carrito, el foco pasa a su primer botón.
  useEffect(() => {
    if (panel !== 'carrito') return;
    const el = document.getElementById('drawer');
    setTimeout(() => (el?.querySelector('button,a') || el)?.focus(), 0);
  }, [panel]);

  // Enlace directo #recuperar (viene del panel): abre "recuperar contraseña".
  useEffect(() => {
    if (location.hash === '#recuperar') {
      history.replaceState(null, '', location.pathname);
      setTimeout(() => abrirLogin(null, 'rec'), 0);
    }
  }, [abrirLogin]);

  // Enlace directo #producto-12: cuando el catálogo está listo, abre la ficha de ese producto.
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

  // Al abrir una ficha, la dirección pasa a ser su enlace directo (para copiarla y
  // compartirla).
  useEffect(() => {
    if (productoId != null && location.hash !== '#producto-' + productoId)
      history.replaceState(null, '', '#producto-' + productoId);
  }, [productoId]);

  return (
    <>
      <a className="skip" href={buscando ? '#resultados' : '#mercado'}>
        Saltar al contenido
      </a>
      <div
        id="ov"
        className={panel ? `on${panel === 'menu' ? ' ov-menu' : ''}` : ''}
        onClick={cerrarPanel}
      />
      <Cabecera onBuscar={setBusqueda} busqueda={busqueda} />
      <main>
        <MenuModulo oculto={buscando} />
        {buscando && (
          <ResumenBusqueda texto={busqueda} resultados={resultados} onSalir={salirDeBusqueda} />
        )}
        <div className="wrap layout" hidden={buscando}>
          <Carrusel />
          <Cinta />
        </div>
        <Catalogo resultados={resultados} />
        {buscando && <ResultadosPagina resultados={resultados} />}
        <div hidden={buscando}>
          <Vouchers />
          <SeccionClub />
          <Nosotros />
          <BandaLibro />
        </div>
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
      <FiestaPuntos />
      <DialogoGracias />
      <DialogoMisPedidos />
      <DialogoComprobante />
      <DialogoMisComprobantes />
      <DialogoProducto />
      <DialogoLibro />
      <Tooltip />
    </>
  );
}
