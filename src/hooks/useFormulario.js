import { useCallback, useState } from 'react';

/**
 * Estado de un formulario: valores, errores por campo y foco en el primer error.
 *   const f = useFormulario({ correo: '' });
 *   f.validar([['correo', emailOk(f.v.correo), 'Ingresa un correo válido.']])  → true/false
 */
export function useFormulario(inicial) {
  const [v, setV] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [foco, setFoco] = useState(null);

  const cambiar = useCallback((nombre, valor) => {
    setV(p => ({ ...p, [nombre]: valor }));
    setErrores(p => (p[nombre] ? { ...p, [nombre]: '' } : p));
  }, []);

  const validar = useCallback(reglas => {
    const e = {};
    let primero = null;
    for (const [nombre, valido, mensaje] of reglas) {
      e[nombre] = valido ? '' : mensaje;
      if (!valido && !primero) primero = nombre;
    }
    setErrores(e);
    if (primero) setFoco({ nombre: primero, n: Date.now() });
    return !primero;
  }, []);

  const enfocar = useCallback(nombre => setFoco({ nombre, n: Date.now() }), []);

  const reiniciar = useCallback((nuevo = inicial) => { setV(nuevo); setErrores({}); setFoco(null); }, [inicial]);
  const limpiarErrores = useCallback(() => setErrores({}), []);

  return { v, cambiar, errores, validar, foco, enfocar, reiniciar, limpiarErrores, setErrores };
}
