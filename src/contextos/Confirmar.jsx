/*
 * VENTANA "¿ESTÁS SEGURO?".
 * confirmar() devuelve una promesa: el código que la llama espera con await hasta que la
 * persona elige un botón. La función que "cumple" esa promesa se guarda en "resolver".
 */
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Dialogo from '../componentes/Dialogo.jsx';

const ConfirmarCtx = createContext(async () => false);

/**
 * Ventana de confirmación con el estilo del sitio (reemplaza confirm() y prompt() del navegador).
 *   const confirmar = useConfirmar();
 *   const ok = await confirmar({ titulo, texto, detalle (nodo React), aceptar, cancelar, tono: 'info' | 'peligro',
 *                                resumen: [[dato, valor]], total: [texto, valor] (recuadro destacado),
 *                                imagen (dirección), alerta (texto),
 *                                motivo: { etiqueta, requerido, min, placeholder } });
 *   → true/false; si pide motivo, el texto escrito ('' si es opcional y quedó vacío) o null si se canceló.
 */
export const useConfirmar = () => useContext(ConfirmarCtx);

/** Comparte la función confirmar() y dibuja la ventana. */
export function ConfirmarProvider({ children }) {
  const [op, setOp] = useState(null);
  // Función que responde a quien está esperando con await.
  const resolver = useRef(null);

  // Abre la ventana con las opciones recibidas.
  const confirmar = useCallback(
    (opciones = {}) =>
      new Promise(resolve => {
        resolver.current = resolve;
        setOp(opciones);
      }),
    []
  );

  // Cierra la ventana y entrega la respuesta.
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

/** La ventana. El foco inicial va al botón más seguro: "Cancelar" si la acción es peligrosa. */
function VentanaConfirmar({ op, terminar }) {
  const tono = op?.tono || 'info';
  return (
    <Dialogo
      abierto={!!op}
      className={`cf cf-${tono}`}
      aria-labelledby="cfT"
      aria-describedby="cfX"
      onCerrar={() => op && terminar(op.motivo ? null : false)}
      // clic fuera de la ventana = cancelar
      onClickCapture={e => {
        if (e.target.tagName === 'DIALOG') e.target.close();
      }}
      enfocar={op?.motivo ? 'textarea' : tono === 'peligro' ? '[value=no]' : '[value=si]'}
    >
      {op && <ContenidoConfirmar op={op} tono={tono} terminar={terminar} />}
    </Dialogo>
  );
}

/** Contenido: título, texto, motivo (opcional) y botones. */
function ContenidoConfirmar({ op, tono, terminar }) {
  const m = op.motivo;
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  // Botón de aceptar. Si se pide un motivo, se revisa que tenga el largo mínimo.
  const enviar = e => {
    e.preventDefault();
    if (!m) return terminar(true);
    const v = texto.trim();
    const min = m.min || (m.requerido ? 3 : 0);
    if (v.length < min) return setError(`Escribe el motivo (mínimo ${min} caracteres).`);
    terminar(v);
  };
  return (
    <form method="dialog" noValidate onSubmit={enviar}>
      <div className="cf-cab">
        <span className="cf-ico" aria-hidden="true">
          {tono === 'peligro' ? '!' : '?'}
        </span>
        <h3 id="cfT">{op.titulo || '¿Confirmas?'}</h3>
      </div>
      {op.texto ? (
        <p id="cfX" className="cf-txt">
          {op.texto}
        </p>
      ) : (
        <span id="cfX" hidden />
      )}
      {op.imagen && <img className="cf-img" src={op.imagen} alt="Vista previa" />}
      {op.resumen?.length > 0 && (
        <dl className="cf-det cf-res">
          {op.resumen.map(([dato, valor], i) => (
            <div key={i}>
              <dt>{dato}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {/* El total va aparte, en un recuadro de otro tono, para encontrarlo de un vistazo */}
      {op.total && (
        <div className="total-caja" id="cfTotal">
          <span>{op.total[0]}</span>
          <b>{op.total[1]}</b>
        </div>
      )}
      {op.alerta && <p className="cf-alerta">{op.alerta}</p>}
      {op.detalle && <div className="cf-det">{op.detalle}</div>}
      {m && (
        <label className="cf-mot">
          {m.etiqueta || 'Motivo'}
          {!m.requerido && (
            <>
              {' '}
              <span className="muted">(opcional)</span>
            </>
          )}
          <textarea
            name="motivo"
            rows="3"
            maxLength="300"
            placeholder={m.placeholder || ''}
            value={texto}
            aria-invalid={error ? 'true' : undefined}
            onChange={e => {
              setTexto(e.target.value);
              setError('');
            }}
          />
          <span className="err" aria-live="polite">
            {error}
          </span>
        </label>
      )}
      <div className="cf-acc">
        <button type="button" className="btn" value="no" onClick={() => terminar(m ? null : false)}>
          {op.cancelar || 'Cancelar'}
        </button>
        <button type="submit" className={`btn ${tono === 'peligro' ? 'd cf-si' : 'p'}`} value="si">
          {op.aceptar || 'Aceptar'}
        </button>
      </div>
    </form>
  );
}
