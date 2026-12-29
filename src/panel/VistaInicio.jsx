/*
 * INICIO DEL PANEL: lo que necesita atención hoy y accesos rápidos a lo más usado.
 * Cada número lleva a su lista, ya filtrada por los pendientes.
 */
import { usePanel } from '../contextos/Panel.jsx';
import { opcionesDe } from '../lib/menu.js';
import { nf } from '../lib/utils.js';

// [contador, texto, a dónde lleva, filtro de la lista (si tiene)]
const PENDIENTES = [
  ['pedidos', 'Pedidos sin pagar', { sec: 'pedidos' }, { estado: 'pendiente' }],
  ['comprobantes', 'Comprobantes a revisar', { sec: 'comprobantes' }, { estado: 'pendiente' }],
  ['tickets', 'Tickets del club a revisar', { sec: 'club', sub: 'tickets' }],
  ['precios', 'Solicitudes de precio', { sec: 'precios', sub: 'solicitudes' }],
  ['reclamos', 'Reclamos abiertos', { sec: 'reclamos' }, { estado: 'abierto' }]
];
// Accesos rápidos (se muestran solo los que el rol puede usar).
const RAPIDOS = ['club/cargar', 'club/voucher', 'pedidos', 'productos', 'precios/revisar'];

export default function VistaInicio({ ir, cuentas = {} }) {
  const { perfil, rol, cambiarFiltro } = usePanel();
  const visibles = PENDIENTES.filter(([k]) => k in cuentas);
  const total = visibles.reduce((a, [k]) => a + cuentas[k], 0);
  const ops = opcionesDe(rol);
  const rapidos = RAPIDOS.map(c =>
    ops.find(o => (o.sub ? `${o.sec}/${o.sub}` : o.sec) === c)
  ).filter(Boolean);
  const nombre = (perfil?.nombre || '').split(' ')[0];

  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>{nombre ? `Hola, ${nombre}` : 'Inicio'}</h2>
      </div>
      <p className="muted" id="iniResumen">
        {total
          ? 'Esto es lo que necesita atención. Toca un número para ir directo.'
          : '¡Todo al día! No hay nada pendiente por ahora.'}
      </p>
      <div className="ini-grid">
        {visibles.map(([k, texto, nav, filtro]) => (
          <button
            type="button"
            key={k}
            className={`ini-tile${cuentas[k] ? ' hay' : ''}`}
            data-ini={k}
            onClick={() => {
              if (filtro) cambiarFiltro(nav.sec, filtro);
              ir(nav);
            }}
          >
            <span>{texto}</span>
            <b>{nf(cuentas[k])}</b>
          </button>
        ))}
      </div>
      {rapidos.length > 0 && (
        <>
          <h3 className="ini-sub">Accesos rápidos</h3>
          <div className="ini-rapidos">
            {rapidos.map(o => (
              <button type="button" className="btn" key={o.t} onClick={() => ir(o)}>
                {o.t}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
