/*
 * CARRUSEL DE PROMOCIONES de la portada.
 * Todas las diapositivas están dibujadas una sobre otra; "i" es la posición de la visible y
 * CSS hace la transición. Se cargan desde el panel (Promociones).
 */
import { useEffect, useState } from 'react';
import { useCatalogo } from '../contextos/Catalogo.jsx';
import { urlImagen } from '../lib/supabase.js';

// Colores de reserva, si una promoción no tiene uno válido.
const COLORES = ['#065f46', '#0f3d4a', '#14532d', '#1e3a2f'];

// Botón de cada diapositiva: usa el enlace y el texto cargados en el panel (si los tiene).
function BotonPromo({ s }) {
  const enlace = /^(#[a-z0-9-]{1,40}|https:\/\/\S+)$/i.test(s.enlace || '') ? s.enlace : '#promos';
  const externo = enlace.startsWith('https://');
  return (
    <a
      className="btn p"
      href={enlace}
      style={{ textDecoration: 'none' }}
      {...(externo ? { target: '_blank', rel: 'noopener' } : {})}
    >
      {s.boton || 'Ver promoción'}
    </a>
  );
}

/** Carrusel de promociones (cambia solo cada 5 s; se detiene con el mouse, el teclado o "reducir movimiento"). */
export default function Carrusel() {
  const { promos, estado } = useCatalogo();
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  const n = promos.length;

  // Avance automático. No corre si hay una sola promoción, si está en pausa o si la persona
  // pidió "reducir movimiento" en su dispositivo.
  useEffect(() => {
    if (n < 2 || pausa || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI(x => (x + 1) % n), 5000);
    return () => clearInterval(t);
  }, [n, pausa, i]);
  // Si cambia la cantidad de promociones, se vuelve a la primera.
  useEffect(() => {
    setI(0);
  }, [n]);

  // Va a una posición. El % n da la vuelta: después de la última viene la primera.
  const ir = k => setI((k + n) % n);
  // Propiedades del contenedor: accesibilidad y pausa con el mouse o el teclado.
  const props = {
    id: 'car',
    className: 'car',
    role: 'region',
    'aria-roledescription': 'carrusel',
    'aria-label': 'Promociones',
    onMouseEnter: () => setPausa(true),
    onMouseLeave: () => setPausa(false),
    onFocus: () => setPausa(true),
    onBlur: () => setPausa(false)
  };
  if (estado !== 'ok') return <div {...props} />;
  if (!n)
    return (
      <div {...props}>
        <div className="slide on">
          <h2>Promociones</h2>
          <p>Muy pronto, nuevas ofertas.</p>
        </div>
      </div>
    );

  return (
    <div {...props}>
      {promos.map((s, k) => {
        const col = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : COLORES[k % COLORES.length];
        // Con imagen (11_promos_imagen.sql): la imagen va de fondo, oscurecida abajo para que se lea el texto.
        const img = urlImagen('promos', s.imagen);
        const fondo = img
          ? `linear-gradient(0deg,rgba(0,0,0,.78),rgba(0,0,0,.1) 70%),url('${img.replace(/'/g, '%27')}') center/cover,${col}`
          : `linear-gradient(135deg,${col},var(--slide-fin))`;
        const activa = k === i;
        return (
          <div
            key={s.id ?? k}
            className={`slide${activa ? ' on' : ''}${img ? ' con-img' : ''}`}
            role="group"
            aria-roledescription="diapositiva"
            aria-label={`${k + 1} de ${n}`}
            style={{ background: fondo }}
            aria-hidden={!activa}
            inert={activa ? undefined : ''}
          >
            {!img && (
              <div className="big" aria-hidden="true">
                {s.emoji}
              </div>
            )}
            <h2>{s.titulo}</h2>
            <p>{s.descripcion}</p>
            <div>
              <BotonPromo s={s} />
            </div>
          </div>
        );
      })}
      {n > 1 && (
        <>
          <div className="dots">
            {promos.map((_, k) => (
              <button
                key={k}
                type="button"
                aria-label={`Ir a la promoción ${k + 1}`}
                aria-current={k === i}
                onClick={() => ir(k)}
              />
            ))}
          </div>
          <div className="nav">
            <button type="button" id="pv" aria-label="Anterior" onClick={() => ir(i - 1)}>
              ‹
            </button>
            <button type="button" id="nx" aria-label="Siguiente" onClick={() => ir(i + 1)}>
              ›
            </button>
          </div>
        </>
      )}
    </div>
  );
}
