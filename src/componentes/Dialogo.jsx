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
export default function Dialogo({ abierto, onCerrar, enfocar, intentarCerrar, children, ...props }) {
  const ref = useRef(null);
  const alCerrar = useRef(onCerrar);
  alCerrar.current = onCerrar;
  const alIntentar = useRef(intentarCerrar);
  alIntentar.current = intentarCerrar;

  useEffect(() => {
    const d = ref.current;
    if (abierto && !d.open) {
      d.showModal();
      if (enfocar) d.querySelector(enfocar)?.focus();
    } else if (!abierto && d.open) d.close();
  }, [abierto, enfocar]);

  useEffect(() => {
    const d = ref.current;
    const f = () => alCerrar.current?.();
    // Esc: el navegador dispara "cancel" antes de cerrar; se puede frenar.
    const c = e => { if (alIntentar.current?.() === false) e.preventDefault(); };
    d.addEventListener('close', f);
    d.addEventListener('cancel', c);
    return () => { d.removeEventListener('close', f); d.removeEventListener('cancel', c); };
  }, []);

  // Cualquier botón con data-close cierra la ventana.
  const click = e => {
    if (!e.target.closest('[data-close]')) return;
    if (alIntentar.current?.() === false) return;
    ref.current.close();
  };
  return <dialog ref={ref} onClick={click} {...props}>{abierto ? children : null}</dialog>;
}

/** Cabecera estándar de una ventana: título + botón ✕. */
export function CabeceraDialogo({ id, children }) {
  return (
    <div className="dlg-h">
      <h3 id={id}>{children}</h3>
      <button type="button" className="x" data-close aria-label="Cerrar">✕</button>
    </div>
  );
}
