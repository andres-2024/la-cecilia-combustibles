import { useCallback, useEffect, useState } from 'react';
import { CLAVE_TEMA, aplicarTema, guardarTema, leerTema, otroTema } from '../lib/tema.js';

/** Tema actual y cómo alternarlo. Se mantiene sincronizado entre pestañas (sitio y panel) y con el guardado. */
export function useTema() {
  const [tema, setTema] = useState(() => leerTema());
  useEffect(() => { aplicarTema(tema); }, [tema]);
  useEffect(() => {
    const alCambiar = e => { if (e.key === CLAVE_TEMA) setTema(leerTema()); };
    window.addEventListener('storage', alCambiar);
    return () => window.removeEventListener('storage', alCambiar);
  }, []);
  const alternar = useCallback(() => setTema(t => { const n = otroTema(t); guardarTema(n); return n; }), []);
  return { tema, alternar };
}
