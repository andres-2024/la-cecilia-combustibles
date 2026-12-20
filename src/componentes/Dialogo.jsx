/*
 * VENTANA EMERGENTE. Base de todas las ventanas del sitio y del panel.
 * Usa la etiqueta <dialog> del navegador, que ya resuelve el fondo oscuro, la tecla Esc y
 * que el foco no se escape. Este componente la conecta con React: "abierto" manda.
 */
import { useEffect, useRef } from 'react';

/**
 * <dialog> nativo controlado por React.
 *  · abierto  → true abre (showModal) y false cierra.
 *  · onCerrar → se llama cuando se cierra por cualquier vía (Esc, botón [data-close], código).
 *  · enfocar  → selector del elemento que recibe el foco al abrir.
 *  · intentarCerrar → opcional; se consulta antes de cerrar con Esc o con un botón [data-close].
 *    Si devuelve false, la ventana no se cierra (ej.: hay cambios sin guardar y se pregunta antes).
 * El contenido solo se monta mientras está abierto: cada vez que se abre arranca "limpio".
 */
export default function Dialogo({
  abierto,
  onCerrar,
  enfocar,
  intentarCerrar,
  children,
  ...props
}) {
  // ref apunta al <dialog> real, para poder llamar a showModal() y close().
  const ref = useRef(null);
  // Las funciones se guardan en refs para usar siempre la última versión sin tener que volver a
  // registrar los eventos en cada dibujo.
  const alCerrar = useRef(onCerrar);
  alCerrar.current = onCerrar;
  const alIntentar = useRef(intentarCerrar);
  alIntentar.current = intentarCerrar;

  // Sincroniza la ventana del navegador con la propiedad "abierto".
  useEffect(() => {
    const d = ref.current;
    if (abierto && !d.open) {
      d.showModal();
      if (enfocar) d.querySelector(enfocar)?.focus();
    } else if (!abierto && d.open) d.close();
  }, [abierto, enfocar]);

  // Escucha los eventos del navegador. La función que se devuelve los quita al desmontar.
  useEffect(() => {
    const d = ref.current;
    const f = () => alCerrar.current?.();
    // Esc: el navegador dispara "cancel" antes de cerrar; se puede frenar.
    const c = e => {
      if (alIntentar.current?.() === false) e.preventDefault();
    };
    // Con Esc varias veces seguidas, Chrome ya no deja frenar "cancel" y cerraría la ventana sin
    // preguntar. Por eso, si hay algo que consultar, Esc se atiende acá.
    const k = e => {
      if (e.key !== 'Escape' || !alIntentar.current || e.defaultPrevented) return;
      e.preventDefault();
      if (alIntentar.current() !== false) d.close();
    };
    d.addEventListener('close', f);
    d.addEventListener('cancel', c);
    d.addEventListener('keydown', k);
    return () => {
      d.removeEventListener('close', f);
      d.removeEventListener('cancel', c);
      d.removeEventListener('keydown', k);
    };
  }, []);

  // Cualquier botón con data-close cierra la ventana.
  const click = e => {
    if (!e.target.closest('[data-close]')) return;
    if (alIntentar.current?.() === false) return;
    ref.current.close();
  };
  return (
    <dialog ref={ref} onClick={click} {...props}>
      {abierto ? children : null}
      {/* Acá se repiten los avisos (Toast.jsx) para los lectores de pantalla. */}
      {abierto && <div className="solo-lector" role="status" data-avisos />}
    </dialog>
  );
}

/** Cabecera estándar de una ventana: título + botón ✕. */
export function CabeceraDialogo({ id, children }) {
  return (
    <div className="dlg-h">
      <h3 id={id}>{children}</h3>
      <button type="button" className="x" data-close aria-label="Cerrar">
        ✕
      </button>
    </div>
  );
}
