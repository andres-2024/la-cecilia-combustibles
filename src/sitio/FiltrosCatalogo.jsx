/*
 * BARRA DE FILTROS del catálogo. Solo dibuja: los cálculos (qué opciones hay y cuántos
 * productos tiene cada una) están en lib/filtros.js, en la función facetas().
 */
import { useCatalogo } from '../contextos/Catalogo.jsx';
import {
  ORDENES,
  TODO,
  alternar,
  emojiDeCategoria,
  filtroVacio,
  hayFiltros,
  inicialesMarca,
  logoDeMarca
} from '../lib/filtros.js';
import { urlImagen } from '../lib/supabase.js';

/** Fila de opciones (marca o presentación): se pueden elegir varias; las que no dan resultados quedan apagadas. */
function GrupoFiltro({ titulo, opciones, onAlternar, dato }) {
  if (opciones.length < 2 && !opciones.some(o => o.elegida)) return null;
  return (
    <div className="fil-grupo">
      <span className="fil-tit" id={`fil-${dato}`}>
        {titulo}
      </span>
      <div className="chips fil-fila" role="group" aria-labelledby={`fil-${dato}`}>
        {opciones.map(o => (
          <button
            key={o.valor}
            type="button"
            className="chip chip-sub"
            data-fil={dato}
            data-valor={o.valor}
            aria-pressed={!!o.elegida}
            disabled={o.sinResultados && !o.elegida}
            onClick={() => onAlternar(o.valor)}
          >
            {o.valor}
            <span className="chip-n" aria-hidden="true">
              {o.n}
            </span>
            <span className="solo-lector">{`, ${o.n} ${o.n === 1 ? 'producto' : 'productos'}`}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Marcas como círculos con su logo (o las iniciales si todavía no tiene logo). Se pueden elegir varias. */
function CirculosMarca({ opciones, onAlternar, marcas }) {
  if (opciones.length < 2 && !opciones.some(o => o.elegida)) return null;
  return (
    <div className="fil-grupo fil-marcas">
      <span className="fil-tit" id="fil-marca">
        Marca
      </span>
      <div className="marcas-fila" role="group" aria-labelledby="fil-marca">
        {opciones.map(o => {
          const logo = urlImagen('marcas', logoDeMarca(marcas, o.valor));
          return (
            <button
              key={o.valor}
              type="button"
              className="marca-c"
              data-fil="marca"
              data-valor={o.valor}
              aria-pressed={!!o.elegida}
              disabled={o.sinResultados && !o.elegida}
              onClick={() => onAlternar(o.valor)}
            >
              <span className="marca-logo" aria-hidden="true">
                {logo ? (
                  <img src={logo} alt="" loading="lazy" decoding="async" />
                ) : (
                  <b>{inicialesMarca(o.valor)}</b>
                )}
                <i className="marca-n">{o.n}</i>
              </span>
              <span className="marca-nom">{o.valor}</span>
              <span className="solo-lector">{`, ${o.n} ${o.n === 1 ? 'producto' : 'productos'}`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Barra de filtros de una sección del catálogo: categorías, marca, presentación y orden.
 *   id: prefijo para los identificadores (mercado | playa)   fac: resultado de facetas()   f / setF: estado de los filtros
 *   cuantos: productos que se están mostrando
 */
export default function FiltrosCatalogo({ id, fac, f, setF, cuantos, buscando, prods = [] }) {
  const { marcas } = useCatalogo();
  // Al cambiar de categoría se quitan la marca y la presentación elegidas (pueden no existir
  // ahí).
  const cambiarCat = cat => setF({ ...f, cat, marcas: [], pres: [] });
  const sin = hayFiltros(f);
  return (
    <div className="filtros-cat" id={`filtros-${id}`}>
      {fac.categorias.length > 1 && (
        <div
          className="chips cat-tiles"
          id={id === 'mercado' ? 'chips' : `chips-${id}`}
          role="group"
          aria-label="Categorías"
        >
          <button
            type="button"
            className="chip cat-tile"
            data-cat={TODO}
            aria-pressed={f.cat === TODO || buscando}
            onClick={() => cambiarCat(TODO)}
          >
            <span className="cat-ico" aria-hidden="true">
              🛍️
            </span>
            <span className="cat-nom">{TODO}</span>
            <span className="chip-n" aria-hidden="true">
              {fac.total}
            </span>
          </button>
          {fac.categorias.map(c => (
            <button
              key={c.valor}
              type="button"
              className="chip cat-tile"
              data-cat={c.valor}
              aria-pressed={!buscando && c.elegida}
              onClick={() => cambiarCat(c.valor)}
            >
              <span className="cat-ico" aria-hidden="true">
                {emojiDeCategoria(prods, c.valor)}
              </span>
              <span className="cat-nom">{c.valor}</span>
              <span className="chip-n" aria-hidden="true">
                {c.n}
              </span>
            </button>
          ))}
        </div>
      )}
      <CirculosMarca
        opciones={fac.marcas}
        marcas={marcas}
        onAlternar={v => setF({ ...f, marcas: alternar(f.marcas, v) })}
      />
      <GrupoFiltro
        titulo="Presentación"
        dato="pres"
        opciones={fac.presentaciones}
        onAlternar={v => setF({ ...f, pres: alternar(f.pres, v) })}
      />
      <div className="fil-barra">
        <p className="fil-res" id={`res-${id}`} role="status" aria-live="polite">
          {cuantos} {cuantos === 1 ? 'producto' : 'productos'}
          {sin ? ' con estos filtros' : ''}
        </p>
        {sin && (
          <button
            type="button"
            className="link fil-limpiar"
            data-limpiar
            onClick={() => setF({ ...filtroVacio(), orden: f.orden })}
          >
            Limpiar filtros
          </button>
        )}
        <label className="fil-orden">
          Ordenar por
          <select
            name={`orden-${id}`}
            value={f.orden}
            onChange={e => setF({ ...f, orden: e.target.value })}
          >
            {ORDENES.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
