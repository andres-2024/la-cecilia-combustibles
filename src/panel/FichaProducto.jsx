/*
 * FICHA COMPLETA DE UN PRODUCTO en el panel, con navegación anterior / siguiente.
 */
import { useEffect } from 'react';
import { IconoEditar, IconoBorrar, IconoOjo, IconoChat } from '../componentes/Iconos.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { BUCKET, SECCION, enlaceSitioProd } from '../lib/catalogo.js';
import { urlImagen } from '../lib/supabase.js';
import { detalleVenta } from '../lib/filtros.js';
import { fecha, money, parsearTexto } from '../lib/utils.js';

/** Foto del producto o, si no tiene, su ícono. */
export const MiniProducto = ({ p, cls = 'pr-mini' }) =>
  p.imagen ? (
    <img className={cls} src={urlImagen(BUCKET.productos, p.imagen)} alt="" loading="lazy" />
  ) : (
    <span className={`${cls} emo-mini`} aria-hidden="true">
      {p.emoji}
    </span>
  );

// Renglón "etiqueta: valor".
const Dato = ({ k, children }) => (
  <div className="ficha-dato">
    <span>{k}</span>
    {children}
  </div>
);

/**
 * Ficha completa de un producto (ventana #pfichaD) con navegación anterior / siguiente.
 *   lista: productos que cumplen los filtros · i: posición actual · tieneDetalle: existe la columna "detalle"
 */
export default function FichaProducto({ lista, i, setI, tieneDetalle, alEditar, alBorrar }) {
  const { esAdmin } = usePanel();
  const toast = useToast();
  const n = lista.length;
  const p = lista[((i % n) + n) % n];
  // Va a otra posición. El % n da la vuelta: después del último viene el primero.
  const ir = k => setI(((k % n) + n) % n);

  // Al cambiar de producto, la ventana vuelve arriba.
  useEffect(() => {
    document.getElementById('pfichaD')?.scrollTo?.(0, 0);
  }, [i]);
  if (!p) return null;
  const mas = (p.detalle || '').trim();
  const enlace = enlaceSitioProd(p, location.href);
  const reco = `Te recomiendo ${p.nombre} (${money(p.precio)}) en La Cecilia Combustibles: ${enlace}`;
  // Copia el enlace directo del producto.
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      toast('Enlace copiado: pégalo en WhatsApp, Instagram o un correo.');
    } catch {
      toast('No se pudo copiar. Usa «Ver en el sitio» y copia la dirección.');
    }
  };
  // Flechas ← → del teclado (salvo que se esté escribiendo en un campo).
  const teclas = e => {
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      ir(i + 1);
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      ir(i - 1);
    }
  };
  return (
    <div onKeyDown={teclas}>
      <div className="dlg-h">
        <h3 id="pfichaT">Ficha del producto</h3>
        <button type="button" className="x" data-close aria-label="Cerrar">
          ✕
        </button>
      </div>
      <div id="pfichaCuerpo">
        <div className="pf-cab">
          <MiniProducto p={p} cls="pr-foto" />
          <div className="pf-cab-txt">
            <b className="ficha-nom">{p.nombre}</b>
            <small>
              {SECCION[p.seccion] || p.seccion} · {p.categoria}
            </small>
            {Object.values(detalleVenta(p)).some(Boolean) && (
              <small>{Object.values(detalleVenta(p)).filter(Boolean).join(' · ')}</small>
            )}
            <b className="pr-precio grande">{money(p.precio)}</b>
            <span>
              {p.activo ? (
                <span className="pr-chip visible">Visible en el sitio</span>
              ) : (
                <span className="pr-chip oculto">Oculto en el sitio</span>
              )}
            </span>
          </div>
        </div>
        <div className="ficha-grid">
          <section className="ficha-sec">
            <h4>Descripción corta</h4>
            {p.descripcion ? (
              <p style={{ margin: 0 }}>{p.descripcion}</p>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Sin descripción.
              </p>
            )}
          </section>
          <section className="ficha-sec">
            <h4>Datos internos</h4>
            <Dato k="Proveedor">
              {p.proveedor ? <b>{p.proveedor}</b> : <span className="muted">Sin proveedor</span>}
            </Dato>
            <Dato k="Foto">
              {p.imagen ? <b>Cargada</b> : <span className="muted">Sin foto (se ve el ícono)</span>}
            </Dato>
            {p.updated_at && (
              <Dato k="Actualizado">
                <b>{fecha(p.updated_at)}</b>
              </Dato>
            )}
          </section>
          <section className="ficha-sec pf-mas">
            <h4>Más información</h4>
            {!tieneDetalle ? (
              <p className="muted" style={{ margin: 0 }}>
                Para cargarla, ejecuta <b>supabase/14_productos_detalle.sql</b> en Supabase (ver
                README).
              </p>
            ) : mas ? (
              <div className="pd-texto">
                {parsearTexto(mas).map((b, k) =>
                  b.tipo === 'ul' ? (
                    <ul key={k}>
                      {b.items.map((x, j) => (
                        <li key={j}>{x}</li>
                      ))}
                    </ul>
                  ) : (
                    <p key={k}>{b.texto}</p>
                  )
                )}
              </div>
            ) : (
              <p className="ficha-aviso" style={{ margin: 0 }}>
                Este producto todavía no tiene «Más información».{' '}
                {esAdmin ? (
                  <>
                    Agrégala con <b>Editar</b>
                  </>
                ) : (
                  'Pídele a un super admin que la cargue'
                )}
                : ayuda al cliente a decidir y al personal a recomendarlo.
              </p>
            )}
          </section>
        </div>
        <div className="ficha-acc pf-acc">
          {esAdmin && (
            <button
              type="button"
              className="btn p s"
              data-editar="productos"
              data-id={p.id}
              onClick={() => alEditar(p)}
            >
              <IconoEditar /> Editar
            </button>
          )}
          <a className="btn s" href={enlace} target="_blank" rel="noopener">
            <IconoOjo /> Ver en el sitio
          </a>
          <a
            className="btn s"
            href={`https://wa.me/?text=${encodeURIComponent(reco)}`}
            target="_blank"
            rel="noopener"
          >
            <IconoChat /> Recomendar por WhatsApp
          </a>
          <button type="button" className="btn s" data-copiar-enlace={enlace} onClick={copiar}>
            Copiar enlace
          </button>
          {esAdmin && (
            <button
              type="button"
              className="btn s d"
              data-borrar="productos"
              data-id={p.id}
              onClick={() => alBorrar(p)}
            >
              <IconoBorrar /> Eliminar
            </button>
          )}
        </div>
      </div>
      <div className="ficha-pie">
        <button
          type="button"
          className="btn"
          data-pnav="-1"
          disabled={n < 2}
          onClick={() => ir(i - 1)}
        >
          ‹ Anterior
        </button>
        <span className="muted" id="pfichaPos">
          {(((i % n) + n) % n) + 1} de {n}
        </span>
        <button
          type="button"
          className="btn"
          data-pnav="1"
          disabled={n < 2}
          onClick={() => ir(i + 1)}
        >
          Siguiente ›
        </button>
      </div>
    </div>
  );
}
