/*
 * LEYENDAS FLOTANTES. Se coloca UNA sola vez en la aplicación y atiende a todos los elementos
 * que tengan el atributo data-tip="texto" (se llama "delegación de eventos": se escucha en el
 * documento en lugar de agregar eventos a cada botón).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Leyenda flotante para cualquier elemento con data-tip (mouse y teclado).
 * Si el elemento está dentro de una ventana emergente, la leyenda se dibuja en la misma capa.
 */
export default function Tooltip() {
  const [t, setT] = useState(null); // { el, texto, capa }
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const actual = useRef(null); // elemento cuya leyenda se está mostrando

  useEffect(() => {
    // Al pasar el mouse por los hijos del mismo elemento (ej.: el ícono dentro de un botón) no se vuelve a calcular la posición.
    const mostrar = el => {
      if (actual.current === el) return;
      actual.current = el;
      setPos(null);
      setT({ el, texto: el.dataset.tip, capa: el.closest('dialog[open]') || document.body });
    };
    // Quita la leyenda.
    const ocultar = () => {
      actual.current = null;
      setT(null);
    };
    // El mouse entró a un elemento. closest() sube por los padres hasta encontrar el data-tip.
    const sobre = e => {
      const el = e.target.closest?.('[data-tip]');
      if (el) mostrar(el);
    };
    // El mouse salió hacia un lugar que no tiene leyenda.
    const fuera = e => {
      if (e.target.closest?.('[data-tip]') && !e.relatedTarget?.closest?.('[data-tip]')) ocultar();
    };
    // Lo mismo con el teclado (Tab): :focus-visible descarta el foco que viene de un clic.
    const foco = e => {
      const el = e.target.closest?.('[data-tip]');
      if (el && el.matches(':focus-visible')) mostrar(el);
    };
    // Si el texto cambia con un clic (ej.: "Mostrar contraseña" → "Ocultar"), se actualiza la leyenda.
    // Si el elemento desapareció (ej.: se quitó un vehículo), la leyenda también.
    const clic = () =>
      setTimeout(
        () =>
          setT(p =>
            !p
              ? p
              : !p.el.isConnected
                ? (actual.current = null)
                : p.el.dataset.tip !== p.texto
                  ? { ...p, texto: p.el.dataset.tip }
                  : p
          ),
        0
      );
    document.addEventListener('mouseover', sobre);
    document.addEventListener('mouseout', fuera);
    document.addEventListener('focusin', foco);
    document.addEventListener('focusout', ocultar);
    document.addEventListener('click', clic);
    addEventListener('scroll', ocultar, true);
    return () => {
      document.removeEventListener('mouseover', sobre);
      document.removeEventListener('mouseout', fuera);
      document.removeEventListener('focusin', foco);
      document.removeEventListener('focusout', ocultar);
      document.removeEventListener('click', clic);
      removeEventListener('scroll', ocultar, true);
    };
  }, []);

  // Primero se dibuja oculta para poder medirla; después se calcula dónde ubicarla. Va arriba
  // del elemento, o abajo si no entra, y nunca se sale por los costados.
  useLayoutEffect(() => {
    if (!t || !ref.current) return;
    const b = t.el.getBoundingClientRect();
    const r = ref.current.getBoundingClientRect();
    const x = Math.max(8, Math.min(b.left + b.width / 2 - r.width / 2, innerWidth - r.width - 8));
    const arriba = b.top - r.height - 8;
    setPos({ left: x, top: arriba > 8 ? arriba : b.bottom + 8 });
  }, [t?.el, t?.texto]);

  if (!t) return null;
  return createPortal(
    <div
      id="tip"
      role="tooltip"
      ref={ref}
      style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}
    >
      {t.texto}
    </div>,
    t.capa
  );
}
