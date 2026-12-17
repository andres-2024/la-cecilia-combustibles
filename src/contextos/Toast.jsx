/*
 * AVISOS BREVES que aparecen abajo y se van solos ("Guardado.", "Cerraste sesión.").
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastCtx = createContext(() => {});
/** Atajo para usar los avisos desde cualquier componente. */
export const useToast = () => useContext(ToastCtx);

/** Avisos breves (#toast). Uso: const toast = useToast(); toast('Listo'). */
export function ToastProvider({ children }) {
  const [txt, setTxt] = useState('');
  const [on, setOn] = useState(false);
  // Temporizador en curso (para cancelarlo si llega otro aviso antes).
  const t = useRef();
  // Muestra el texto. Cuanto más largo es, más tiempo queda en pantalla.
  const toast = useCallback(texto => {
    setTxt(texto);
    setOn(true);
    clearTimeout(t.current);
    t.current = setTimeout(() => setOn(false), Math.max(3500, texto.length * 70));
  }, []);
  // Al desmontar se cancela el temporizador pendiente.
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div id="toast" role="status" aria-live="polite" className={on ? 'on' : ''}>
        {txt}
      </div>
    </ToastCtx.Provider>
  );
}
