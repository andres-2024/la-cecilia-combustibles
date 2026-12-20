/*
 * FICHA DEL PRODUCTO (ventana que se abre al tocar una tarjeta o un enlace directo).
 */
import { useState } from 'react';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { useCarrito } from '../contextos/Carrito.jsx';
import { useCatalogo } from '../contextos/Catalogo.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useUI } from '../contextos/UI.jsx';
import { WA_ESTACION } from '../lib/config.js';
import { detalleVenta } from '../lib/filtros.js';
import { LISTO } from '../lib/mensajes.js';
import { urlImagen } from '../lib/supabase.js';
import { SECC, mensajeConsulta, money, parsearTexto } from '../lib/utils.js';

// Enlace directo a la ficha, para compartir: …/#producto-12
const enlaceProd = p => `${location.origin}${location.pathname}#producto-${p.id}`;

/** Ficha del producto: foto grande, "Más información", cantidad y compartir. */
export default function DialogoProducto() {
  const { productoId, cerrarProducto } = useUI();
  const { producto } = useCatalogo();
  const p = productoId != null ? producto(productoId) : null;

  // Al cerrar: limpia la dirección y devuelve el foco a la tarjeta desde la que se abrió.
  const alCerrar = () => {
    // El enlace directo (#producto-12) permite que el personal recomiende un producto por WhatsApp.
    if (location.hash.startsWith('#producto-'))
      history.replaceState(null, '', location.pathname + location.search);
    const id = productoId;
    cerrarProducto();
    setTimeout(() => {
      if (!document.querySelector('dialog[open]'))
        document.querySelector(`.card-info[data-prod="${id}"]`)?.focus({ preventScroll: true });
    }, 0);
  };

  return (
    <Dialogo
      id="prodD"
      className="ancho prod-d"
      aria-labelledby="prodT"
      abierto={!!p}
      onCerrar={alCerrar}
    >
      {p && (
        <>
          <CabeceraDialogo id="prodT">{p.nombre}</CabeceraDialogo>
          <div id="prodCuerpo">
            <Ficha key={p.id} p={p} />
          </div>
        </>
      )}
    </Dialogo>
  );
}

/** Contenido de la ficha. "cant" es la cantidad elegida antes de agregar al carrito. */
function Ficha({ p }) {
  const { agregar } = useCarrito();
  const { cerrarProducto } = useUI();
  const toast = useToast();
  const [cant, setCant] = useState(1);
  const foto = urlImagen('productos', p.imagen);
  const mas = (p.detalle || '').trim();
  const { marca, presentacion } = detalleVenta(p);

  // En el celular abre el menú de compartir del teléfono; si no existe, usa WhatsApp.
  const compartir = async () => {
    const texto = `Te recomiendo ${p.nombre} (${money(p.precio)}) en La Cecilia Combustibles`;
    if (navigator.share) {
      try {
        await navigator.share({ title: p.nombre, text: texto, url: enlaceProd(p) });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(texto + ': ' + enlaceProd(p))}`,
      '_blank',
      'noopener'
    );
  };
  // Agrega la cantidad elegida al carrito, cierra la ficha y avisa.
  const sumar = () => {
    agregar(p.id, cant);
    cerrarProducto();
    toast(LISTO.agregarAlCarrito(cant, p.nombre));
  };

  return (
    <>
      <div className="pd-top">
        <div className={`pd-foto${foto ? ' con-img' : ''}`}>
          {foto ? <img src={foto} alt={p.nombre} /> : <span aria-hidden="true">{p.emoji}</span>}
        </div>
        <div className="pd-info">
          <span className="pd-cat">
            {SECC[p.seccion] || ''} · {p.categoria}
          </span>
          {(marca || presentacion) && (
            <dl className="pd-datos">
              {marca && (
                <div>
                  <dt>Marca</dt>
                  <dd data-pd-marca>{marca}</dd>
                </div>
              )}
              {presentacion && (
                <div>
                  <dt>Presentación</dt>
                  <dd data-pd-pres>{presentacion}</dd>
                </div>
              )}
            </dl>
          )}
          {p.descripcion && <p className="pd-desc">{p.descripcion}</p>}
          <b className="pd-precio">{money(p.precio)}</b>
          <div className="pd-comprar">
            <div className="pd-cant" role="group" aria-label="Cantidad">
              <button
                type="button"
                data-cant="-1"
                aria-label="Uno menos"
                onClick={() => setCant(c => Math.max(1, c - 1))}
              >
                −
              </button>
              <output id="pdCant" aria-live="polite">
                {cant}
              </output>
              <button
                type="button"
                data-cant="1"
                aria-label="Uno más"
                onClick={() => setCant(c => Math.min(99, c + 1))}
              >
                +
              </button>
            </div>
            <button type="button" className="btn p" id="pdAgregar" onClick={sumar}>
              Agregar al carrito
            </button>
          </div>
        </div>
      </div>
      {mas && (
        <section className="pd-mas" aria-labelledby="pdMasT">
          <h4 id="pdMasT">Más información</h4>
          {parsearTexto(mas).map((b, i) =>
            b.tipo === 'ul' ? (
              <ul key={i}>
                {b.items.map((x, k) => (
                  <li key={k}>{x}</li>
                ))}
              </ul>
            ) : (
              <p key={i}>{b.texto}</p>
            )
          )}
        </section>
      )}
      <div className="pd-pie">
        <a
          className="btn s"
          target="_blank"
          rel="noopener"
          href={`https://wa.me/${WA_ESTACION}?text=${encodeURIComponent(mensajeConsulta(p.nombre, p.precio, enlaceProd(p)))}`}
        >
          Consultar por WhatsApp
        </a>
        <button type="button" className="btn s" id="pdCompartir" onClick={compartir}>
          Compartir / recomendar
        </button>
      </div>
    </>
  );
}
