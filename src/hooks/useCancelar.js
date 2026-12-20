import { useEffect, useRef } from 'react';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { PREGUNTA } from '../lib/mensajes.js';

/**
 * Botón "Cancelar" de un formulario que no pierde lo escrito sin preguntar.
 *   valores  → valores actuales (f.v)
 *   sucio    → ref donde se informa si hay cambios sin guardar (la usa la ventana al cerrarse)
 *   cancelar → qué hacer al cancelar
 */
export function useCancelar(valores, sucio, cancelar) {
  const confirmar = useConfirmar();
  const inicial = useRef(JSON.stringify(valores)).current;
  const cambio = JSON.stringify(valores) !== inicial;
  useEffect(() => {
    if (sucio) sucio.current = cambio;
  }, [sucio, cambio]);
  // Al cerrarse el formulario ya no hay nada pendiente.
  useEffect(
    () => () => {
      if (sucio) sucio.current = false;
    },
    [sucio]
  );
  return async () => {
    if (!cambio || (await confirmar(PREGUNTA.salirSinGuardar()))) cancelar();
  };
}
