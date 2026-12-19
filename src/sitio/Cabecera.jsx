/*
 * ENCABEZADO DEL SITIO (marca, buscador, carrito, cuenta) y MENÚ LATERAL ☰ del celular.
 */
import logo from '../assets/logo-cabecera.webp';
import { useEffect, useRef, useState } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import { BotonTema, OpcionTemaMenu } from '../componentes/BotonTema.jsx';
import { IconoCarrito, IconoUsuario } from '../componentes/Iconos.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useCarrito } from '../contextos/Carrito.jsx';
import { useClub } from '../contextos/Club.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useUI } from '../contextos/UI.jsx';
import { WA_ESTACION } from '../lib/config.js';

/** Puntito en "Mi cuenta" (encabezado y menú) cuando faltan datos en "Mis datos". */
function useAvisoDatos(texto) {
  const { aviso } = usePerfil();
  const { n, mostrar } = aviso;
  if (!mostrar) return { className: '', 'aria-label': undefined, 'data-tip': undefined };
  const t = `Tienes ${n} dato${n === 1 ? '' : 's'} pendiente${n === 1 ? '' : 's'} en «Mis datos»`;
  return {
    className: ' con-aviso',
    'aria-label': `${texto} (${t.charAt(0).toLowerCase() + t.slice(1)})`,
    'data-tip': t
  };
}

/** Menú lateral (☰) en pantallas chicas. "inert" impide usarlo mientras está cerrado. */
export function Menu() {
  const { panel, abrirLibro, cerrarPanel, abrirCuenta } = useUI();
  const { user } = useAuth();
  const { disponible } = useClub();
  const abierto = panel === 'menu';
  const { className: avisoCls, ...avisoAttrs } = useAvisoDatos('Mi cuenta');
  return (
    <nav
      id="menu"
      aria-label="Menú principal"
      className={abierto ? 'open' : ''}
      inert={abierto ? undefined : ''}
      onClick={e => {
        if (e.target.closest('a')) cerrarPanel();
      }}
    >
      <div className="menu-marca" aria-hidden="true">
        <img src={logo} alt="" width="88" height="88" />
        <span>La Cecilia Combustibles</span>
      </div>
      <button
        type="button"
        className={`btn p${avisoCls}`}
        id="menuLogin"
        {...avisoAttrs}
        onClick={() => {
          cerrarPanel();
          abrirCuenta();
        }}
      >
        {user ? 'Mi cuenta' : 'Ingresar'}
      </button>
      <a href="#mercado">Mini-Mercado</a>
      <a href="#playa">Playa de combustibles</a>
      <a href="#promos">Promociones y vouchers</a>
      {disponible !== false && <a href="#club">La Cecilia Club</a>}
      <a href="#nosotros">Nosotros</a>
      <OpcionTemaMenu />
      <button type="button" className="menu-btn" data-libro onClick={abrirLibro}>
        Libro de quejas y sugerencias
      </button>
      <a href={`https://wa.me/${WA_ESTACION}`} target="_blank" rel="noopener">
        WhatsApp
      </a>
      <a href="https://instagram.com/" target="_blank" rel="noopener">
        Instagram
      </a>
    </nav>
  );
}

/** Encabezado: marca, buscador, carrito e ingreso. onBuscar recibe el texto (con una pausa mientras se escribe).
 *  busqueda: lo que se está buscando; cuando pasa a estar vacío, también se vacía el campo. */
export function Cabecera({ onBuscar, busqueda }) {
  const { user } = useAuth();
  const { foto } = usePerfil();
  const { cantidad } = useCarrito();
  const { abrirPanel, abrirCuenta, setMsgCarrito } = useUI();
  const [texto, setTexto] = useState('');
  const { className: cuentaCls, ...cuentaAttrs } = useAvisoDatos('Mi cuenta');
  const { className: menuCls, ...menuAttrs } = useAvisoDatos('Abrir menú');
  // Temporizador del buscador: se busca 250 ms después de la última tecla, no en cada una (esta
  // técnica se llama "debounce").
  const t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  const escribir = v => {
    setTexto(v);
    clearTimeout(t.current);
    t.current = setTimeout(() => onBuscar(v.trim()), 250);
  };
  // La búsqueda se borró desde otro lado (un resultado, el menú…).
  useEffect(() => {
    if (busqueda) return;
    clearTimeout(t.current);
    setTexto('');
  }, [busqueda]);
  // Enter busca en el momento; en el celular, además, guarda el teclado para ver los resultados.
  const alPresionar = e => {
    if (e.key !== 'Enter') return;
    clearTimeout(t.current);
    onBuscar(texto.trim());
    if (window.matchMedia?.('(hover: none)').matches) e.currentTarget.blur();
  };
  return (
    <header>
      <div className="wrap hd">
        <div className="brand">
          <button
            type="button"
            id="burger"
            className={`btn${menuCls}`}
            aria-label="Abrir menú"
            {...menuAttrs}
            onClick={() => abrirPanel('menu')}
          >
            ☰
          </button>
          <img className="logo" src={logo} alt="" width="48" height="48" />
          <div>
            <small>¡Bienvenidos!</small>
            <b>La Cecilia Combustibles</b>
          </div>
        </div>
        <div className="search">
          <span aria-hidden="true">⌕</span>
          <input
            id="q"
            type="search"
            placeholder="¿Qué buscas?"
            aria-label="Buscar en toda la página"
            autoComplete="off"
            enterKeyHint="search"
            value={texto}
            onChange={e => escribir(e.target.value)}
            onKeyDown={alPresionar}
          />
        </div>
        <div className="acts">
          <BotonTema />
          <button
            type="button"
            className="btn"
            id="cartBtn"
            onClick={() => {
              setMsgCarrito(null);
              abrirPanel('carrito');
            }}
          >
            <IconoCarrito />
            <span className="cart-txt">Carrito</span>
            <span className="badge" id="cnt" aria-label="productos">
              {cantidad}
            </span>
          </button>
          <button
            type="button"
            className={`btn p${cuentaCls}${foto ? ' con-foto' : ''}`}
            id="loginBtn"
            {...cuentaAttrs}
            onClick={abrirCuenta}
          >
            <span className="cta-ico">
              {foto ? <Avatar foto={foto} inicial={<IconoUsuario />} /> : <IconoUsuario />}
            </span>
            <span className="cta-txt">{user ? 'Mi cuenta' : 'Ingresar'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
