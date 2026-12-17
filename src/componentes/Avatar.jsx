import { useState } from 'react';

/**
 * Círculo con la foto de una persona. Si no tiene foto, o no se puede cargar, muestra su inicial.
 * Es decorativo (aria-hidden) porque el nombre siempre está escrito al lado.
 */
export default function Avatar({ foto, inicial, className = '', id }) {
  // Se recuerda qué enlace falló; si después llega otro, se vuelve a intentar.
  const [fallo, setFallo] = useState('');
  return (
    <span className={`avatar ${className}`.trim()} id={id} aria-hidden="true">
      {foto && foto !== fallo ? (
        <img src={foto} alt="" loading="lazy" onError={() => setFallo(foto)} />
      ) : (
        inicial
      )}
    </span>
  );
}
