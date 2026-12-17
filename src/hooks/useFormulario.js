import { useCallback, useState } from 'react';

/**
 * Estado de un formulario: valores, errores por campo y foco en el primer error.
 *   const f = useFormulario({ correo: '' });
 *   f.validar([['correo', emailOk(f.v.correo), 'Ingresa un correo válido.']])  → true/false
 */
export function useFormulario(inicial) {
  // v = valores escritos · errores = mensaje de cada campo · foco = campo que debe recibir el
  // cursor
  const [v, setV] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [foco, setFoco] = useState(null);

  // Guarda lo que se escribe en un campo y borra su error (ya lo está corrigiendo).
  const cambiar = useCallback((nombre, valor) => {
    setV(p => ({ ...p, [nombre]: valor }));
    setErrores(p => (p[nombre] ? { ...p, [nombre]: '' } : p));
  }, []);

  // Revisa todas las reglas, muestra los errores y lleva el cursor al primer campo con
  // problemas.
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

  // Pide el foco para un campo. "n" cambia siempre, para que funcione aunque sea el mismo
  // campo.
  const enfocar = useCallback(nombre => setFoco({ nombre, n: Date.now() }), []);

  // Vuelve a los valores iniciales (o a los que se le pasen).
  const reiniciar = useCallback(
    (nuevo = inicial) => {
      setV(nuevo);
      setErrores({});
      setFoco(null);
    },
    [inicial]
  );
  // Borra todos los errores sin tocar lo escrito.
  const limpiarErrores = useCallback(() => setErrores({}), []);

  return { v, cambiar, errores, validar, foco, enfocar, reiniciar, limpiarErrores, setErrores };
}
