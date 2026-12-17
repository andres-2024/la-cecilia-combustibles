/*
 * BLOQUE "ANTES → DESPUÉS" que se muestra al confirmar un cambio de precio.
 * Lo usan EditorCatalogo.jsx y VistaPrecios.jsx.
 */
import { money } from '../lib/utils.js';
import { variacion } from '../lib/panel.js';

/** Bloque "antes → después" para confirmar un cambio de precio. */
export default function CambioPrecio({ nombre, antes, despues }) {
  const v = variacion(antes, despues);
  return (
    <>
      <b className="cf-prod">{nombre}</b>
      <div className="cf-precios">
        <s>{money(antes)}</s>
        <span aria-hidden="true">→</span>
        <b>{money(despues)}</b>
        {v != null && (
          <span className={`cf-var ${v > 0 ? 'sube' : 'baja'}`}>
            {v > 0 ? '+' : ''}
            {v.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%
          </span>
        )}
      </div>
      {v != null && Math.abs(v) >= 50 && (
        <p className="cf-alerta">Es un cambio grande: revisa que esté bien escrito.</p>
      )}
    </>
  );
}
