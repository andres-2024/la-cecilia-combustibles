/*
 * BOTONES PARA CAMBIAR ENTRE TEMA OSCURO Y CLARO.
 * La lógica (leer, guardar y aplicar el tema) está en hooks/useTema.js; acá solo se dibuja.
 * Se muestran los dos íconos a la vez: styles.css oculta el que no corresponde al tema actual.
 */
import { Icono } from './Iconos.jsx';
import { useTema } from '../hooks/useTema.js';

// Íconos del botón.
const Sol = () => (
  <Icono className="sol" tam={20}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icono>
);
const Luna = () => (
  <Icono className="luna" tam={20}>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
  </Icono>
);

/** Botón del encabezado: alterna entre tema oscuro y claro. */
export function BotonTema({ siempre = false }) {
  const { tema, alternar } = useTema();
  const aClaro = tema !== 'claro';
  const texto = aClaro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  return (
    <button
      type="button"
      className={`btn tema-btn${siempre ? ' siempre' : ''}`}
      id="temaBtn"
      aria-label={texto}
      data-tip={texto}
      onClick={alternar}
    >
      <Sol />
      <Luna />
    </button>
  );
}

/** Opción dentro del menú ☰ (pantallas chicas, donde el botón del encabezado no entra). */
export function OpcionTemaMenu() {
  const { tema, alternar } = useTema();
  const aClaro = tema !== 'claro';
  return (
    <button type="button" className="menu-btn tema-menu" id="temaMenu" onClick={alternar}>
      <Sol />
      <Luna />
      {aClaro ? 'Tema claro' : 'Tema oscuro'}
    </button>
  );
}
