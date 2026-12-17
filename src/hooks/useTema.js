import { useCallback, useEffect, useState } from 'react';
import { CLAVE_TEMA, aplicarTema, guardarTema, leerTema, otroTema } from '../lib/tema.js';

/** Tema actual y cómo alternarlo. Se mantiene sincronizado entre pestañas (sitio y panel) y con el guardado. */
export function useTema() {
  const [tema, setTema] = useState(() => leerTema());
  // Cada vez que cambia el tema, se aplica a la página.
  useEffect(() => {
    aplicarTema(tema);
  }, [tema]);
  // El evento "storage" avisa cuando OTRA pestaña cambió el tema.
  useEffect(() => {
    const alCambiar = e => {
      if (e.key === CLAVE_TEMA) setTema(leerTema());
    };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);
  // Cambia al otro tema y lo guarda.
  const alternar = useCallback(
    () =>
      setTema(t => {
        const n = otroTema(t);
        guardarTema(n);
        return n;
      }),
    []
  );
  return { tema, alternar };
}
