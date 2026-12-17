/*
 * LISTA CON FILTROS que comparten Pedidos, Comprobantes y Libro de quejas.
 * Cada vista trae sus datos y arma sus filas; acá se dibujan el título, los filtros por fecha
 * y estado, el botón de historial y la tabla.
 */
import { usePanel } from '../contextos/Panel.jsx';
import { ESTADOS, ULTIMOS, hayFiltros, rangoInvertido, resumenLista } from '../lib/panel.js';
import Tabla, { EstadoVista } from './Tabla.jsx';

/**
 * Lista del panel con filtros por fecha y estado y el botón de historial completo
 * (pedidos, comprobantes y libro de quejas). La consulta la arma cada vista.
 *   t: tabla · titulo · plural · carga: resultado de useCarga({ filas, total }) · extra: nodo entre el título y los filtros
 */
export default function ListaFiltrada({
  t,
  titulo,
  plural,
  carga,
  cabeceras,
  filas,
  extra = null
}) {
  const { filtros, cambiarFiltro } = usePanel();
  // F = filtros actuales de esta lista { desde, hasta, estado, todo }.
  const F = filtros[t];
  const total = carga.data?.total ?? 0;
  const mostrados = carga.data?.filas?.length ?? 0;
  const vacio = hayFiltros(F)
    ? `No hay ${plural} que coincidan con los filtros.`
    : `Todavía no hay ${plural}.`;
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>{titulo}</h2>
        <button
          type="button"
          className={`btn${F.todo ? ' p' : ''}`}
          id="fHist"
          aria-pressed={F.todo}
          onClick={() => cambiarFiltro(t, { todo: !F.todo })}
        >
          {F.todo ? `Ver solo los últimos ${ULTIMOS}` : 'Ver historial completo'}
        </button>
      </div>
      {extra}
      <form
        className="filtros"
        id="fFil"
        role="search"
        aria-label={`Filtrar ${plural}`}
        onSubmit={e => e.preventDefault()}
      >
        <label>
          Desde
          <input
            type="date"
            name="desde"
            value={F.desde}
            onChange={e => cambiarFiltro(t, { desde: e.target.value })}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            name="hasta"
            value={F.hasta}
            onChange={e => cambiarFiltro(t, { hasta: e.target.value })}
          />
        </label>
        <label>
          Estado
          <select
            name="estado"
            value={F.estado}
            onChange={e => cambiarFiltro(t, { estado: e.target.value })}
          >
            <option value="">Todos</option>
            {ESTADOS[t].map(e => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </label>
        {hayFiltros(F) && (
          <button
            type="button"
            className="btn"
            id="fLimpiar"
            onClick={() => cambiarFiltro(t, { desde: '', hasta: '', estado: '' })}
          >
            Limpiar filtros
          </button>
        )}
      </form>
      {rangoInvertido(F) && (
        <p className="note">
          La fecha "Desde" es posterior a "Hasta": se muestran los registros sin filtrar por fecha.
        </p>
      )}
      {carga.estado === 'ok' && (
        <p className="muted" style={{ margin: '0 0 10px' }}>
          {resumenLista(F, total, mostrados, plural)}
        </p>
      )}
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && <Tabla cabeceras={cabeceras} filas={filas} vacio={vacio} />}
    </>
  );
}
