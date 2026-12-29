/*
 * PANEL DE GESTIÓN COMPLETO. Es el archivo para empezar a leer el panel.
 * Si no hay sesión del personal muestra Acceso.jsx; si la hay, el menú lateral con lo que
 * corresponde al rol y la vista elegida. Las vistas están en vistas.jsx y el menú (grupos y
 * opciones), en lib/menu.js.
 */
import logo from '../assets/logo-cabecera.webp';
import { useCallback, useEffect, useState } from 'react';
import { BotonTema } from '../componentes/BotonTema.jsx';
import Tooltip from '../componentes/Tooltip.jsx';
import { IconoCasa, IconoEquis, IconoMenu } from '../componentes/Iconos.jsx';
import { ConfirmarProvider, useConfirmar } from '../contextos/Confirmar.jsx';
import { PanelProvider, usePanel } from '../contextos/Panel.jsx';
import { ToastProvider } from '../contextos/Toast.jsx';
import { ROLES } from '../lib/utils.js';
import { claveNav, leerNav, migas, navValida } from '../lib/menu.js';
import Acceso from './Acceso.jsx';
import MenuLateral from './MenuLateral.jsx';
import { useConteos } from './useConteos.js';
import VISTAS from './vistas.jsx';

/** Componente principal: los contextos por fuera y el panel por dentro. */
export default function PanelApp() {
  return (
    <ToastProvider>
      <ConfirmarProvider>
        <PanelProvider>
          <Panel />
          <Tooltip />
        </PanelProvider>
      </ConfirmarProvider>
    </ToastProvider>
  );
}

// Lo último que se eligió en este navegador (para volver ahí al abrir el panel).
const GUARDADO = 'lc_panel_nav';
const MINI = 'lc_panel_mini';
const leer = (clave, def) => {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? def;
  } catch {
    return def;
  }
};
const guardar = (clave, valor) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* almacenamiento no disponible */
  }
};

/**
 * Encabezado, menú lateral y vista actual.
 * La sección elegida ({ sec, sub }) queda en la dirección (#club/cargar): así el botón Atrás del
 * navegador funciona y se puede guardar el enlace. La "key" de la vista cambia al pasar a otra
 * sección o al tocar de nuevo la opción activa (se recarga); entre partes de una misma sección
 * se conserva (ej.: el socio elegido en el Club).
 */
function Panel() {
  const { user, perfil, rol, listo, esPersonal, salir } = usePanel();
  const confirmar = useConfirmar();
  const [nav, setNav] = useState(() => leerNav(location.hash) || leer(GUARDADO, { sec: 'inicio' }));
  const [recarga, setRecarga] = useState(0);
  const [mini, setMiniEstado] = useState(() => !!leer(MINI, false));
  const [movil, setMovil] = useState(false); // menú abierto en el celular
  const dentro = !!user && esPersonal;
  const actual = dentro ? navValida(rol, nav) : null;
  const cuentas = useConteos(dentro ? rol : null, actual ? `${claveNav(actual)}:${recarga}` : '');

  // Si la sección pedida no corresponde al rol (o no existe), se pasa a Inicio.
  useEffect(() => {
    if (actual && claveNav(actual) !== claveNav(nav)) setNav(actual);
  }, [actual, nav]);
  // La dirección y lo guardado siguen a la sección actual.
  useEffect(() => {
    if (!actual) return;
    guardar(GUARDADO, actual);
    if (location.hash !== '#' + claveNav(actual))
      history.replaceState(null, '', '#' + claveNav(actual));
  }, [actual]);
  // Botón Atrás / Adelante del navegador.
  useEffect(() => {
    const volver = () => {
      const n = leerNav(location.hash);
      if (n) setNav(n);
    };
    addEventListener('popstate', volver);
    return () => removeEventListener('popstate', volver);
  }, []);

  /** Va a una sección. Tocar la que ya está abierta la vuelve a cargar. */
  const ir = useCallback(
    destino => {
      const n = { sec: destino.sec, ...(destino.sub ? { sub: destino.sub } : {}) };
      if (actual && claveNav(n) === claveNav(actual)) setRecarga(r => r + 1);
      else {
        if (!actual || n.sec !== actual.sec) setRecarga(r => r + 1);
        history.pushState(null, '', '#' + claveNav(n));
        setNav(n);
      }
      window.scrollTo({ top: 0 });
    },
    [actual]
  );
  const setMini = v => {
    setMiniEstado(v);
    guardar(MINI, v);
  };
  const cerrarMovil = useCallback(() => setMovil(false), []);
  const Vista = actual ? VISTAS[actual.sec] : null;
  const camino = actual ? migas(rol, actual) : [];

  // Cerrar sesión siempre pregunta antes, para que la persona pueda arrepentirse.
  const pedirSalir = async () => {
    const si = await confirmar({
      titulo: '¿Quieres cerrar la sesión?',
      texto:
        'Saldrás del panel de gestión. Para volver a entrar tendrás que ingresar tu correo y tu contraseña.',
      aceptar: 'Cerrar sesión',
      cancelar: 'Regresar',
      tono: 'peligro'
    });
    if (si) salir();
  };

  return (
    <div className="panel-pagina">
      <header>
        <div className="wrap hd hd-panel" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
          <div className="brand">
            {dentro && (
              <button
                type="button"
                className="btn ico-hd pn-menu-btn"
                id="menuBtn"
                aria-label="Abrir el menú"
                aria-expanded={movil}
                aria-controls="menuPanel"
                onClick={() => setMovil(true)}
              >
                <IconoMenu />
              </button>
            )}
            <img className="logo" src={logo} alt="" width="48" height="48" />
            <div>
              <small>Panel de gestión</small>
              <b>La Cecilia Combustibles</b>
            </div>
          </div>
          <div className="muted" id="who" style={{ textAlign: 'right' }}>
            {user ? `${perfil?.nombre || user.email} · ${ROLES[rol] || 'Cliente'}` : ''}
          </div>
          <div className="acts">
            <BotonTema siempre />
            <a
              className="btn ico-hd"
              id="verSitio"
              href="index.html"
              aria-label="Regresar a la página principal"
              data-tip="Regresar a la página principal"
            >
              <IconoCasa />
            </a>
            <button
              type="button"
              className="btn ico-hd ico-salir"
              id="salir"
              hidden={!user}
              aria-label="Cerrar sesión"
              data-tip="Cerrar sesión"
              onClick={pedirSalir}
            >
              <IconoEquis />
            </button>
          </div>
        </div>
      </header>

      {/* Mientras no se sabe si hay sesión no se muestra el ingreso (parpadearía al abrir). */}
      {!dentro && (
        <main className="wrap panel-acceso" style={{ padding: '24px 16px' }}>
          {listo ? <Acceso /> : <div className="empty">Cargando…</div>}
        </main>
      )}
      {dentro && actual && (
        <div className={`pn${mini ? ' pn-mini' : ''}`}>
          <MenuLateral
            rol={rol}
            nav={actual}
            ir={ir}
            cuentas={cuentas}
            mini={mini}
            setMini={setMini}
            movil={movil}
            cerrarMovil={cerrarMovil}
          />
          <main className="pn-main" id="panel">
            <nav className="migas" aria-label="Estás en">
              {camino.map((t, k) => (
                <span key={k} aria-current={k === camino.length - 1 ? 'page' : undefined}>
                  {t}
                </span>
              ))}
            </nav>
            <div id="view" aria-live="polite">
              {Vista && (
                <Vista
                  key={`${actual.sec}:${recarga}`}
                  sub={actual.sub}
                  irSub={s => ir({ sec: actual.sec, sub: s })}
                  ir={ir}
                  cuentas={cuentas}
                />
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
