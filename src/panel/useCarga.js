import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carga datos de una vista del panel.
 *   const { estado, data, error, recargar } = useCarga(async () => {...}, [dependencias]);
 * estado: 'cargando' (solo la primera vez) | 'ok' | 'error'. Al recargar se conservan los datos anteriores
 * (sin parpadeo) y se descartan respuestas viejas si llegan fuera de orden.
 */
export function useCarga(cargar, deps = []) {
  const [s, setS] = useState({ estado: 'cargando', data: null, error: null });
  const n = useRef(0);
  const fn = useRef(cargar);
  fn.current = cargar;

  const recargar = useCallback(async () => {
    const mio = ++n.current;
    try {
      const data = await fn.current();
      if (mio === n.current) setS({ estado: 'ok', data, error: null });
    } catch (error) {
      if (mio === n.current) setS(p => ({ estado: 'error', data: p.data, error }));
    }
  }, []);

  useEffect(() => { recargar(); return () => { n.current++; }; }, deps);   // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, recargar };
}
