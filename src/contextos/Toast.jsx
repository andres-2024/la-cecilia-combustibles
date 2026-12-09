import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

/** Avisos breves (#toast). Uso: const toast = useToast(); toast('Listo'). */
export function ToastProvider({ children }) {
  const [txt, setTxt] = useState('');
  const [on, setOn] = useState(false);
  const t = useRef();
  const toast = useCallback(texto => {
    setTxt(texto); setOn(true);
    clearTimeout(t.current);
    t.current = setTimeout(() => setOn(false), Math.max(3500, texto.length * 70));
  }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div id="toast" role="status" aria-live="polite" className={on ? 'on' : ''}>{txt}</div>
    </ToastCtx.Provider>
  );
}
