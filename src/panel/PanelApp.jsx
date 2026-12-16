import logo from '../assets/logo-cabecera.webp';
import { useEffect, useState } from 'react';
import { BotonTema } from '../componentes/BotonTema.jsx';
import Tooltip from '../componentes/Tooltip.jsx';
import { ConfirmarProvider } from '../contextos/Confirmar.jsx';
import { PanelProvider, usePanel } from '../contextos/Panel.jsx';
import { ToastProvider } from '../contextos/Toast.jsx';
import { ROLES } from '../lib/utils.js';
import { seccionValida, seccionesDe } from '../lib/panel.js';
import Acceso from './Acceso.jsx';
import VISTAS from './vistas.jsx';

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

function Panel() {
  const { user, perfil, rol, esPersonal, salir } = usePanel();
  const [seccion, setSeccion] = useState('productos');
  const [recarga, setRecarga] = useState(0);            // tocar la pestaña activa vuelve a cargar la vista
  const dentro = !!user && esPersonal;
  const actual = dentro ? seccionValida(rol, seccion) : null;
  useEffect(() => { if (actual && actual !== seccion) setSeccion(actual); }, [actual, seccion]);
  const Vista = actual ? VISTAS[actual] : null;

  return (
    <>
      <header><div className="wrap hd" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
        <div className="brand">
          <img className="logo" src={logo} alt="" width="48" height="48" />
          <div><small>Panel de gestión</small><b>La Cecilia Combustibles</b></div>
        </div>
        <div className="muted" id="who" style={{ textAlign: 'right' }}>{user ? `${perfil?.nombre || user.email} · ${ROLES[rol] || 'Cliente'}` : ''}</div>
        <div className="acts">
          <BotonTema siempre />
          <a className="btn" href="index.html">Ver sitio</a>
          <button type="button" className="btn" id="salir" hidden={!user} onClick={salir}>Salir</button>
        </div>
      </div></header>

      <main className="wrap" style={{ padding: '24px 16px 60px' }}>
        {!dentro && <Acceso />}
        {dentro && (
          <section id="panel">
            <div className="tabs" id="tabs" role="toolbar" aria-label="Secciones del panel">
              {seccionesDe(rol).map(([id, t]) => (
                <button type="button" key={id} data-tab={id} aria-pressed={id === actual} onClick={() => { setSeccion(id); setRecarga(n => n + 1); }}>{t}</button>
              ))}
            </div>
            <div id="view" aria-live="polite">{Vista && <Vista key={`${actual}:${recarga}`} />}</div>
          </section>
        )}
      </main>
    </>
  );
}
