import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Dialogo from '../componentes/Dialogo.jsx';

const ConfirmarCtx = createContext(async () => false);

/**
 * Ventana de confirmación con el estilo del sitio (reemplaza confirm() y prompt() del navegador).
 *   const confirmar = useConfirmar();
 *   const ok = await confirmar({ titulo, texto, detalle (nodo React), aceptar, cancelar, tono: 'info' | 'peligro',
 *                                motivo: { etiqueta, requerido, min, placeholder } });
 *   → true/false; si pide motivo, el texto escrito ('' si es opcional y quedó vacío) o null si se canceló.
 */
export const useConfirmar = () => useContext(ConfirmarCtx);

export function ConfirmarProvider({ children }) {
  const [op, setOp] = useState(null);
  const resolver = useRef(null);

  const confirmar = useCallback((opciones = {}) => new Promise(resolve => {
    resolver.current = resolve;
    setOp(opciones);
  }), []);

  const terminar = valor => {
    const r = resolver.current;
    resolver.current = null;
    setOp(null);
    r?.(valor);
  };

  return (
    <ConfirmarCtx.Provider value={confirmar}>
      {children}
      <VentanaConfirmar op={op} terminar={terminar} />
    </ConfirmarCtx.Provider>
  );
}

function VentanaConfirmar({ op, terminar }) {
  const tono = op?.tono || 'info';
  return (
    <Dialogo abierto={!!op} className={`cf cf-${tono}`} aria-labelledby="cfT" aria-describedby="cfX"
      onCerrar={() => op && terminar(op.motivo ? null : false)}
      // clic fuera de la ventana = cancelar
      onClickCapture={e => { if (e.target.tagName === 'DIALOG') e.target.close(); }}
      enfocar={op?.motivo ? 'textarea' : tono === 'peligro' ? '[value=no]' : '[value=si]'}>
      {op && <ContenidoConfirmar op={op} tono={tono} terminar={terminar} />}
    </Dialogo>
  );
}

function ContenidoConfirmar({ op, tono, terminar }) {
  const m = op.motivo;
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const enviar = e => {
    e.preventDefault();
    if (!m) return terminar(true);
    const v = texto.trim(), min = m.min || (m.requerido ? 3 : 0);
    if (v.length < min) return setError(`Escribe el motivo (mínimo ${min} caracteres).`);
    terminar(v);
  };
  return (
    <form method="dialog" noValidate onSubmit={enviar}>
      <div className="cf-cab"><span className="cf-ico" aria-hidden="true">{tono === 'peligro' ? '!' : '?'}</span>
        <h3 id="cfT">{op.titulo || '¿Confirmas?'}</h3></div>
      {op.texto ? <p id="cfX" className="cf-txt">{op.texto}</p> : <span id="cfX" hidden />}
      {op.detalle && <div className="cf-det">{op.detalle}</div>}
      {m && (
        <label className="cf-mot">{m.etiqueta || 'Motivo'}{!m.requerido && <> <span className="muted">(opcional)</span></>}
          <textarea name="motivo" rows="3" maxLength="300" placeholder={m.placeholder || ''} value={texto}
            aria-invalid={error ? 'true' : undefined}
            onChange={e => { setTexto(e.target.value); setError(''); }} />
          <span className="err" aria-live="polite">{error}</span></label>
      )}
      <div className="cf-acc">
        <button type="button" className="btn" value="no" onClick={() => terminar(m ? null : false)}>{op.cancelar || 'Cancelar'}</button>
        <button type="submit" className={`btn ${tono === 'peligro' ? 'd cf-si' : 'p'}`} value="si">{op.aceptar || 'Aceptar'}</button>
      </div>
    </form>
  );
}
