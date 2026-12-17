/*
 * HOOK PARA MOSTRAR FOTOS DE CLIENTES. Lo usan el sitio (la foto propia) y el panel (listas).
 *   const { fotos, recargar } = useFotos([id1, id2]);   →   fotos[id1] es el enlace, o undefined
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { DURACION, enlacesFotos } from '../lib/fotos.js';

// Los enlaces se renuevan 10 minutos antes de vencer (en milisegundos).
const RENOVAR = (DURACION - 600) * 1000;

/** Enlaces de las fotos de esas personas. Se vuelven a pedir solos si cambia la lista. */
export function useFotos(ids) {
  const [fotos, setFotos] = useState({});
  // La lista se pasa a texto porque React compara los textos por su contenido; una lista nueva
  // con los mismos ids le parecería distinta y pediría las fotos en cada dibujo.
  const clave = [...new Set(ids.filter(Boolean))].join(',');
  // Número del último pedido: si llega la respuesta de uno anterior, se ignora.
  const n = useRef(0);

  const recargar = useCallback(async () => {
    const mio = ++n.current;
    try {
      const nuevas = await enlacesFotos(clave ? clave.split(',') : []);
      if (mio === n.current) setFotos(nuevas);
    } catch (e) {
      // Sin fotos la página funciona igual: se ven las iniciales.
      console.warn('[Fotos]', e?.message || e);
    }
  }, [clave]);

  useEffect(() => {
    recargar();
    if (!clave) return;
    const t = setInterval(recargar, RENOVAR);
    return () => {
      clearInterval(t);
      n.current++;
    };
  }, [clave, recargar]);
  return { fotos, recargar };
}
