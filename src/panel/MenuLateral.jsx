/*
 * MENÚ LATERAL DEL PANEL. Los grupos y opciones están en lib/menu.js.
 *  · Un grupo se abre con un clic (uno por vez) y muestra sus opciones; con el grupo cerrado se
 *    ve la suma de sus pendientes.
 *  · «Achicar menú» deja solo los íconos: al apoyar el mouse (o llegar con el teclado) sobre un
 *    ícono, sus opciones aparecen flotando al costado.
 *  · En el celular el menú se esconde y sale desde la izquierda con el botón ☰ del encabezado.
 *  · Arriba hay un buscador: «cambiar precio», «cbu», «cumpleaños»… lleva directo.
 */
import { useEffect, useRef, useState } from 'react';
import {
  IconoAchicar,
  IconoAjustes,
  IconoCarrito,
  IconoEstrella,
  IconoFlecha,
  IconoInicio,
  IconoLibro,
  IconoLupa,
  IconoMostrador,
  IconoMundo,
  IconoPaquete,
  IconoPersonas
} from '../componentes/Iconos.jsx';
import { claveNav, filtrarMenu, menuDe, totalGrupo } from '../lib/menu.js';
import { nf } from '../lib/utils.js';

const ICONOS = {
  inicio: IconoInicio,
  mostrador: IconoMostrador,
  ventas: IconoCarrito,
  catalogo: IconoPaquete,
  sitio: IconoMundo,
  clientes: IconoPersonas,
  club: IconoEstrella,
  atencion: IconoLibro,
  ajustes: IconoAjustes
};

/** Número de pendientes (no se muestra si es 0). */
const Cuenta = ({ n }) =>
  n ? (
    <span className="mn-n" aria-label={`${nf(n)} pendientes`}>
      {nf(n)}
    </span>
  ) : null;

export default function MenuLateral({ rol, nav, ir, cuentas, mini, setMini, movil, cerrarMovil }) {
  const grupos = menuDe(rol);
  const activo = claveNav(nav);
  // Grupo de la sección actual: es el que arranca abierto.
  const delActual = grupos.find(g => g.items?.some(i => claveNav(i) === activo))?.id || '';
  const [abierto, setAbierto] = useState(delActual);
  const [texto, setTexto] = useState('');
  const buscador = useRef(null);
  useEffect(() => {
    if (delActual) setAbierto(delActual);
  }, [delActual]);

  // En el celular, Esc cierra el menú.
  useEffect(() => {
    if (!movil) return;
    const tecla = e => e.key === 'Escape' && cerrarMovil();
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [movil, cerrarMovil]);

  const elegir = op => {
    setTexto('');
    ir({ sec: op.sec, ...(op.sub ? { sub: op.sub } : {}) });
    cerrarMovil();
  };
  const encontrados = filtrarMenu(rol, texto);

  // Una opción del menú (botón).
  const opcion = (op, conGrupo = false) => (
    <button
      key={claveNav(op)}
      type="button"
      className="mn-op"
      data-nav={claveNav(op)}
      aria-current={claveNav(op) === activo ? 'page' : undefined}
      onClick={() => elegir(op)}
    >
      <span>
        {conGrupo && <small>{op.grupo.t} › </small>}
        {op.t}
      </span>
      {op.cuenta && <Cuenta n={cuentas[op.cuenta]} />}
    </button>
  );

  return (
    <>
      <div className={`mn-velo${movil ? ' on' : ''}`} onClick={cerrarMovil} aria-hidden="true" />
      <nav
        id="menuPanel"
        className={`mn${mini ? ' mini' : ''}${movil ? ' abierto' : ''}`}
        aria-label="Menú del panel"
      >
        <div className="mn-buscar">
          <IconoLupa />
          <input
            ref={buscador}
            type="search"
            value={texto}
            placeholder="Buscar sección…"
            aria-label="Buscar en el menú del panel"
            onChange={e => setTexto(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && encontrados[0]) elegir(encontrados[0]);
              if (e.key === 'Escape') setTexto('');
            }}
          />
        </div>

        {texto.trim() ? (
          <div className="mn-res" role="group" aria-label="Resultados de la búsqueda">
            {encontrados.length ? (
              encontrados.map(op => opcion(op, true))
            ) : (
              <p className="muted mn-nada">No hay secciones con «{texto.trim()}».</p>
            )}
          </div>
        ) : (
          <ul className="mn-lista">
            {grupos.map(g => {
              const Ico = ICONOS[g.ico];
              // Inicio: una sola opción, sin grupo.
              if (!g.items)
                return (
                  <li key={g.id} className="mn-g">
                    <button
                      type="button"
                      className="mn-gr"
                      data-nav={g.sec}
                      data-tip={mini ? g.t : undefined}
                      aria-current={activo === g.sec ? 'page' : undefined}
                      onClick={() => elegir(g)}
                    >
                      <Ico />
                      <span className="mn-t">{g.t}</span>
                    </button>
                  </li>
                );
              const abre = abierto === g.id;
              const total = totalGrupo(g, cuentas);
              const dentro = g.items.some(i => claveNav(i) === activo);
              return (
                <li key={g.id} className={`mn-g${abre ? ' abre' : ''}${dentro ? ' dentro' : ''}`}>
                  <button
                    type="button"
                    className="mn-gr"
                    data-grupo={g.id}
                    aria-expanded={abre}
                    aria-controls={`mn-${g.id}`}
                    onClick={() => (mini ? elegir(g.items[0]) : setAbierto(abre ? '' : g.id))}
                  >
                    <Ico />
                    <span className="mn-t">{g.t}</span>
                    {!abre && <Cuenta n={total} />}
                    <span className="mn-fl">
                      <IconoFlecha />
                    </span>
                  </button>
                  <div className="mn-sub" id={`mn-${g.id}`} role="group" aria-label={g.t}>
                    <b className="mn-sub-t">{g.t}</b>
                    {g.items.map(i => opcion(i))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          className="mn-achicar"
          aria-pressed={mini}
          onClick={() => setMini(!mini)}
          data-tip={mini ? 'Mostrar el menú completo' : undefined}
        >
          <IconoAchicar />
          <span className="mn-t">{mini ? 'Mostrar menú' : 'Achicar menú'}</span>
        </button>
      </nav>
    </>
  );
}
