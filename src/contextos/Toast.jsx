/*
 * AVISOS que aparecen arriba y se van solos ("¡Todo listo! Tu información se guardó con éxito.").
 *   const toast = useToast();
 *   toast('Guardado.');                                   aviso simple
 *   toast({ titulo, texto });                             salió bien (con ✓)
 *   toast({ tipo: 'error', titulo, texto });              no se pudo
 *   toast({ titulo, texto, accion: { texto: 'Ver', alTocar } });   con un botón (dura más)
 * Los textos para los clientes están en lib/mensajes.js.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastCtx = createContext(() => {});
/** Atajo para usar los avisos desde cualquier componente. */
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [aviso, setAviso] = useState(null); // { tipo, titulo, texto, n }
  const [on, setOn] = useState(false);
  const ref = useRef(null);
  // Temporizador en curso (para cancelarlo si llega otro aviso antes).
  const t = useRef();

  // Muestra el aviso. Cuanto más largo es, más tiempo queda en pantalla.
  const toast = useCallback(x => {
    const a = typeof x === 'string' ? { tipo: 'simple', titulo: '', texto: x } : x;
    setAviso({ tipo: 'ok', titulo: '', ...a, n: Date.now() });
    setOn(true);
    clearTimeout(t.current);
    const largo = `${a.titulo || ''}${a.texto || ''}`.length;
    // Con botón, el aviso queda más tiempo para que se alcance a tocar.
    t.current = setTimeout(() => setOn(false), Math.max(a.accion ? 9000 : 4500, largo * 80));
  }, []);
  // Al desmontar se cancela el temporizador pendiente.
  useEffect(() => () => clearTimeout(t.current), []);

  // El navegador dibuja las ventanas (<dialog>) por encima de todo el resto. Para que el aviso no
  // quede tapado se usa "popover", que va a esa misma capa: al volver a abrirlo queda arriba.
  useEffect(() => {
    const el = ref.current;
    if (!aviso) return;
    if (el.showPopover) {
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    }
    // Con una ventana abierta, los lectores de pantalla solo leen lo que está dentro de ella.
    const leido = [aviso.titulo, aviso.texto].filter(Boolean).join(' ');
    document.querySelectorAll('dialog[open] [data-avisos]').forEach(x => (x.textContent = leido));
  }, [aviso]);

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div
        id="toast"
        ref={ref}
        popover="manual"
        role="status"
        aria-live="polite"
        className={`t-${aviso?.tipo || 'simple'}${on ? ' on' : ''}`}
      >
        {aviso && aviso.tipo !== 'simple' && (
          <span className="t-ico" aria-hidden="true" key={aviso.n}>
            <svg viewBox="0 0 24 24" width="20" height="20">
              <path d={aviso.tipo === 'error' ? 'M12 6v7M12 17.5h.01' : 'M5 12.5l4.5 4.5L19 7.5'} />
            </svg>
          </span>
        )}
        {aviso && (
          <span className="t-txt">
            {aviso.titulo && <b>{aviso.titulo} </b>}
            {aviso.texto}
          </span>
        )}
        {aviso?.accion && (
          <button
            type="button"
            className="btn s t-acc"
            onClick={() => {
              setOn(false);
              aviso.accion.alTocar();
            }}
          >
            {aviso.accion.texto}
          </button>
        )}
      </div>
    </ToastCtx.Provider>
  );
}
