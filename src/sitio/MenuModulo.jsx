/*
 * MENÚ DEL SITIO: un módulo propio debajo del encabezado.
 *   · Arriba de la página se ve desplegado: una barra con las secciones.
 *   · Al bajar se minimiza y queda el botón ☰. Al tocarlo se vuelve a desplegar, sin moverse
 *     de lugar en la página. En computadora el botón dice en qué sección está la persona.
 *   · En celulares y tabletas el botón queda abajo a la izquierda, al alcance del pulgar.
 * La animación y los tamaños están en styles.css («Menú del sitio»); acá solo se decide el estado.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconoLibro } from '../componentes/Iconos.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useUI } from '../contextos/UI.jsx';
import { seccionesDelSitio } from './navegacion.jsx';

// Cuánto hay que desplazar la página para que se cierre el menú abierto con el botón ☰.
const CERRAR_AL_MOVER = 80;

/** Sección que se está leyendo: la última que ya pasó el primer tercio de la pantalla ('' = portada). */
function seccionActual(ids) {
  const linea = window.innerHeight / 3;
  let actual = '';
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top <= linea) actual = id;
  }
  return actual;
}

/** oculto: true mientras se muestran los resultados del buscador. */
export default function MenuModulo({ oculto = false }) {
  const { panel, abrirPanel, cerrarPanel, abrirLibro } = useUI();
  const { disponible } = useClub();
  const secciones = seccionesDelSitio(disponible);
  const ids = [...secciones.map(s => s.id), 'libro'].join(' ');

  const modulo = useRef(null);
  const boton = useRef(null);
  const lista = useRef(null);
  const [minimizado, setMinimizado] = useState(false);
  const [actual, setActual] = useState('');
  const abierto = minimizado && panel === 'menu';
  const desplegado = !minimizado || abierto;

  // Al desplazar la página: ¿se minimiza? ¿en qué sección está? Se calcula una vez por cuadro.
  useEffect(() => {
    if (oculto) return;
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      // Se minimiza cuando se bajó más que el alto del módulo: en el celular ya salió de la vista.
      setMinimizado(window.scrollY > modulo.current.offsetHeight);
      setActual(seccionActual(ids.split(' ')));
    };
    const pedir = () => {
      cuadro ||= requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', pedir);
    };
  }, [ids, oculto]);

  // El menú abierto con el botón se cierra al seguir bajando o subiendo.
  useEffect(() => {
    if (panel !== 'menu') return;
    const desde = window.scrollY;
    const mover = () => {
      if (Math.abs(window.scrollY - desde) > CERRAR_AL_MOVER) cerrarPanel();
    };
    window.addEventListener('scroll', mover, { passive: true });
    return () => window.removeEventListener('scroll', mover);
  }, [panel, cerrarPanel]);

  // Al cerrarlo, el foco vuelve al botón ☰ (para quien navega con teclado o lector de pantalla).
  const estabaAbierto = useRef(false);
  useEffect(() => {
    if (estabaAbierto.current && !panel) boton.current?.focus({ preventScroll: true });
    estabaAbierto.current = panel === 'menu';
  }, [panel]);

  // Luz que se desliza hasta la opción señalada o, si no hay ninguna, hasta la sección actual.
  const [senalada, setSenalada] = useState(null);
  const [luz, setLuz] = useState(null);
  // Al minimizarse o desplegarse se olvida la opción señalada antes.
  useEffect(() => setSenalada(null), [desplegado]);
  const ubicarLuz = useCallback(() => {
    const el = lista.current?.querySelector(`[data-nav="${senalada || actual}"]`);
    setLuz(
      el && {
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight
      }
    );
  }, [senalada, actual]);
  useLayoutEffect(() => {
    ubicarLuz();
    window.addEventListener('resize', ubicarLuz);
    return () => window.removeEventListener('resize', ubicarLuz);
  }, [ubicarLuz, desplegado]);

  const propsDe = id => ({
    'data-nav': id,
    className: `nav-op${actual === id ? ' actual' : ''}`,
    'aria-current': actual === id ? 'location' : undefined,
    onPointerEnter: e => e.pointerType === 'mouse' && setSenalada(id),
    onFocus: () => setSenalada(id),
    onBlur: () => setSenalada(null)
  });
  const nombreActual =
    actual === 'libro' ? 'Libro de quejas' : secciones.find(s => s.id === actual)?.nombre;

  return (
    <nav
      id="menu"
      ref={modulo}
      aria-label="Menú principal"
      className={`wrap nav-mod${minimizado ? ' mini' : ''}${abierto ? ' abierto' : ''}`}
      hidden={oculto}
    >
      <button
        type="button"
        id="burger"
        ref={boton}
        className="nav-boton"
        aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={desplegado}
        aria-controls="menuLista"
        inert={minimizado ? undefined : ''}
        onClick={() => (abierto ? cerrarPanel() : abrirPanel('menu'))}
      >
        <span className="nav-rayas" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="nav-donde">{nombreActual || 'Menú'}</span>
      </button>
      <div className="nav-barra">
        <div
          className="nav-lista"
          id="menuLista"
          ref={lista}
          inert={desplegado ? undefined : ''}
          onPointerLeave={() => setSenalada(null)}
        >
          {luz && <span className="nav-luz" style={luz} aria-hidden="true" />}
          {secciones.map(({ id, nombre, Icono }) => (
            <a key={id} href={`#${id}`} {...propsDe(id)} onClick={cerrarPanel}>
              <Icono />
              <span>{nombre}</span>
            </a>
          ))}
          <button type="button" data-libro {...propsDe('libro')} onClick={abrirLibro}>
            <IconoLibro />
            <span>Libro de quejas</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
