import { ORDENES, TODO, alternar, filtroVacio, hayFiltros } from '../lib/filtros.js';

/** Fila de opciones (marca o presentación): se pueden elegir varias; las que no dan resultados quedan apagadas. */
function GrupoFiltro({ titulo, opciones, onAlternar, dato }) {
  if (opciones.length < 2 && !opciones.some(o => o.elegida)) return null;
  return (
    <div className="fil-grupo">
      <span className="fil-tit" id={`fil-${dato}`}>{titulo}</span>
      <div className="chips fil-fila" role="group" aria-labelledby={`fil-${dato}`}>
        {opciones.map(o => (
          <button key={o.valor} type="button" className="chip chip-sub" data-fil={dato} data-valor={o.valor} aria-pressed={!!o.elegida}
            disabled={o.sinResultados && !o.elegida} onClick={() => onAlternar(o.valor)}>
            {o.valor}<span className="chip-n" aria-hidden="true">{o.n}</span>
            <span className="solo-lector">{`, ${o.n} ${o.n === 1 ? 'producto' : 'productos'}`}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Barra de filtros de una sección del catálogo: categorías, marca, presentación y orden.
 *   id: prefijo para los identificadores (mercado | playa)   fac: resultado de facetas()   f / setF: estado de los filtros
 *   cuantos: productos que se están mostrando
 */
export default function FiltrosCatalogo({ id, fac, f, setF, cuantos, buscando }) {
  const cambiarCat = cat => setF({ ...f, cat, marcas: [], pres: [] });
  const sin = hayFiltros(f);
  return (
    <div className="filtros" id={`filtros-${id}`}>
      {fac.categorias.length > 1 && (
        <div className="chips" id={id === 'mercado' ? 'chips' : `chips-${id}`} role="group" aria-label="Categorías">
          <button type="button" className="chip" data-cat={TODO} aria-pressed={f.cat === TODO || buscando} onClick={() => cambiarCat(TODO)}>
            {TODO}<span className="chip-n" aria-hidden="true">{fac.total}</span></button>
          {fac.categorias.map(c => (
            <button key={c.valor} type="button" className="chip" data-cat={c.valor} aria-pressed={!buscando && c.elegida} onClick={() => cambiarCat(c.valor)}>
              {c.valor}<span className="chip-n" aria-hidden="true">{c.n}</span></button>
          ))}
        </div>
      )}
      <GrupoFiltro titulo="Marca" dato="marca" opciones={fac.marcas} onAlternar={v => setF({ ...f, marcas: alternar(f.marcas, v) })} />
      <GrupoFiltro titulo="Presentación" dato="pres" opciones={fac.presentaciones} onAlternar={v => setF({ ...f, pres: alternar(f.pres, v) })} />
      <div className="fil-barra">
        <p className="fil-res" id={`res-${id}`} role="status" aria-live="polite">{cuantos} {cuantos === 1 ? 'producto' : 'productos'}{sin ? ' con estos filtros' : ''}</p>
        {sin && <button type="button" className="link fil-limpiar" data-limpiar onClick={() => setF({ ...filtroVacio(), orden: f.orden })}>Limpiar filtros</button>}
        <label className="fil-orden">Ordenar por
          <select name={`orden-${id}`} value={f.orden} onChange={e => setF({ ...f, orden: e.target.value })}>
            {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
