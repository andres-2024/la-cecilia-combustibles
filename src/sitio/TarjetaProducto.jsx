/*
 * TARJETA DE UN PRODUCTO en la grilla del catálogo.
 * Si el producto ya está en el carrito muestra − cantidad +; si no, el botón "Agregar".
 */
import Resaltado from '../componentes/Resaltado.jsx';
import { IconoInfo } from '../componentes/Iconos.jsx';
import { useCarrito } from '../contextos/Carrito.jsx';
import { useUI } from '../contextos/UI.jsx';
import { detalleVenta } from '../lib/filtros.js';
import { urlImagen } from '../lib/supabase.js';
import { money } from '../lib/utils.js';

/** Tarjeta de un producto en el catálogo: foto o ícono, nombre, descripción corta y precio.
 *  terminos: palabras buscadas, para resaltarlas (solo en los resultados del buscador). */
export default function TarjetaProducto({ p, terminos }) {
  const { agregar, quitarUno, items } = useCarrito();
  const { abrirProducto } = useUI();
  const q = items.find(i => String(i.id) === String(p.id))?.q || 0;
  const foto = urlImagen('productos', p.imagen);
  const linea = Object.values(detalleVenta(p)).filter(Boolean).join(' · ');
  const mas = (p.detalle || '').trim();
  // Abre la ficha completa del producto.
  const abrir = e => {
    e.preventDefault();
    abrirProducto(p.id);
  };
  return (
    <article className="card">
      <div className={`thumb${foto ? ' con-img' : ''}`} data-prod={p.id} onClick={abrir}>
        {foto ? (
          <img src={foto} alt="" loading="lazy" decoding="async" />
        ) : (
          <span aria-hidden="true">{p.emoji}</span>
        )}
        <button
          type="button"
          className="card-info"
          data-prod={p.id}
          data-tip="Haz clic para ver la información completa"
          aria-label={`Ver la información completa de ${p.nombre}`}
        >
          <IconoInfo />
        </button>
      </div>
      <div className="b">
        {linea && (
          <span className="card-marca" data-marca-linea>
            <Resaltado texto={linea} terminos={terminos} />
          </span>
        )}
        <h4>
          <button type="button" className="card-nom" data-prod={p.id} tabIndex={-1} onClick={abrir}>
            <Resaltado texto={p.nombre} terminos={terminos} />
          </button>
        </h4>
        <p>
          <Resaltado texto={p.descripcion} terminos={terminos} />
        </p>
        {mas && (
          <button
            type="button"
            className="link ver-mas"
            data-prod={p.id}
            tabIndex={-1}
            onClick={abrir}
          >
            Ver más información
          </button>
        )}
        <div className="row">
          <span className="price">{money(p.precio)}</span>
          {q > 0 ? (
            <div
              className="stepper"
              role="group"
              aria-label={`Cantidad de ${p.nombre} en tu carrito`}
            >
              <button
                type="button"
                data-menos={p.id}
                aria-label={`Quitar uno de ${p.nombre}`}
                onClick={() => quitarUno(p.id)}
              >
                −
              </button>
              <output aria-live="polite">{q}</output>
              <button
                type="button"
                data-add={p.id}
                aria-label={`Agregar uno más de ${p.nombre}`}
                onClick={() => agregar(p.id)}
              >
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn p"
              data-add={p.id}
              aria-label={`Agregar ${p.nombre}`}
              onClick={() => agregar(p.id)}
            >
              Agregar
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
