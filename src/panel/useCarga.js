/*
 * HOOK PARA CARGAR DATOS. Evita repetir en cada vista el "cargando / listo / error".
 * Un "hook" es una función que empieza con "use" y puede usar las herramientas de React
 * (useState, useEffect…).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Carga datos de una vista del panel.
 *   const { estado, data, error, recargar } = useCarga(async () => {...}, [dependencias]);
 * estado: 'cargando' (solo la primera vez) | 'ok' | 'error'. Al recargar se conservan los datos anteriores
 * (sin parpadeo) y se descartan respuestas viejas si llegan fuera de orden.
 */
export function useCarga(cargar, deps = []) {
  const [s, setS] = useState({ estado: 'cargando', data: null, error: null });
  // Número del último pedido: si llega una respuesta de un pedido anterior, se ignora.
  const n = useRef(0);
  // Guarda siempre la versión más nueva de "cargar" sin volver a ejecutar el efecto.
  const fn = useRef(cargar);
  fn.current = cargar;

  // Pide los datos otra vez (se usa después de guardar o borrar algo).
  const recargar = useCallback(async () => {
    const mio = ++n.current;
    try {
      const data = await fn.current();
      if (mio === n.current) setS({ estado: 'ok', data, error: null });
    } catch (error) {
      if (mio === n.current) setS(p => ({ estado: 'error', data: p.data, error }));
    }
  }, []);

  // Carga al abrir la vista y cada vez que cambia una dependencia (ej.: un filtro). Al salir,
  // el n.current++ hace que se descarte cualquier respuesta que todavía esté en camino.
  useEffect(() => {
    recargar();
    return () => {
      n.current++;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...s, recargar };
}
