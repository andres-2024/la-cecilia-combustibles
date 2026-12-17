/*
 * PANEL DE GESTIÓN COMPLETO. Es el archivo para empezar a leer el panel.
 * Si no hay sesión del personal muestra Acceso.jsx; si la hay, las pestañas que corresponden
 * al rol y la vista elegida. La lista de vistas está en vistas.jsx y la de pestañas, en
 * lib/panel.js (SECCIONES).
 */
import logo from '../assets/logo-cabecera.webp';
import { useEffect, useState } from 'react';
import { BotonTema } from '../componentes/BotonTema.jsx';
import Tooltip from '../componentes/Tooltip.jsx';
import { IconoCasa, IconoEquis } from '../componentes/Iconos.jsx';
import { ConfirmarProvider, useConfirmar } from '../contextos/Confirmar.jsx';
import { PanelProvider, usePanel } from '../contextos/Panel.jsx';
import { ToastProvider } from '../contextos/Toast.jsx';
import { ROLES } from '../lib/utils.js';
import { seccionValida, seccionesDe } from '../lib/panel.js';
import Acceso from './Acceso.jsx';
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

/**
 * Encabezado, pestañas y vista actual. Cambiar la propiedad "key" obliga a React a crear la
 * vista de nuevo: así se recarga al tocar otra vez la misma pestaña.
 */
function Panel() {
  const { user, perfil, rol, listo, esPersonal, salir } = usePanel();
  const confirmar = useConfirmar();
  const [seccion, setSeccion] = useState('productos');
  const [recarga, setRecarga] = useState(0); // tocar la pestaña activa vuelve a cargar la vista
  const dentro = !!user && esPersonal;
  const actual = dentro ? seccionValida(rol, seccion) : null;
  // Si la pestaña elegida no corresponde al rol, se pasa a la primera que sí.
  useEffect(() => {
    if (actual && actual !== seccion) setSeccion(actual);
  }, [actual, seccion]);
  const Vista = actual ? VISTAS[actual] : null;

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

      <main
        className={`wrap${dentro ? '' : ' panel-acceso'}`}
        style={{ padding: dentro ? '24px 16px 60px' : '24px 16px' }}
      >
        {/* Mientras no se sabe si hay sesión no se muestra el ingreso (parpadearía al abrir). */}
        {!dentro && (listo ? <Acceso /> : <div className="empty">Cargando…</div>)}
        {dentro && (
          <section id="panel">
            <div className="tabs" id="tabs" role="toolbar" aria-label="Secciones del panel">
              {seccionesDe(rol).map(([id, t]) => (
                <button
                  type="button"
                  key={id}
                  data-tab={id}
                  aria-pressed={id === actual}
                  onClick={() => {
                    setSeccion(id);
                    setRecarga(n => n + 1);
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            <div id="view" aria-live="polite">
              {Vista && <Vista key={`${actual}:${recarga}`} />}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
