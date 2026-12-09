import { useEffect, useRef, useState } from 'react';
import { IconoInfo } from '../componentes/Iconos.jsx';
import { useCarrito } from '../contextos/Carrito.jsx';
import { useUI } from '../contextos/UI.jsx';
import { urlImagen } from '../lib/supabase.js';
import { money } from '../lib/utils.js';

/** Tarjeta de un producto en el catálogo: foto o ícono, nombre, descripción corta y precio. */
export default function TarjetaProducto({ p }) {
  const { agregar } = useCarrito();
  const { abrirProducto } = useUI();
  const [agregado, setAgregado] = useState(false);
  const t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  const foto = urlImagen('productos', p.imagen);
  const mas = (p.detalle || '').trim();
  const abrir = e => { e.preventDefault(); abrirProducto(p.id); };
  const sumar = () => {
    agregar(p.id);
    setAgregado(true);
    clearTimeout(t.current);
    t.current = setTimeout(() => setAgregado(false), 900);
  };
  return (
    <article className="card">
      <div className={`thumb${foto ? ' con-img' : ''}`} data-prod={p.id} onClick={abrir}>
        {foto ? <img src={foto} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">{p.emoji}</span>}
        <button type="button" className="card-info" data-prod={p.id} data-tip="Haz clic para ver la información completa"
          aria-label={`Ver la información completa de ${p.nombre}`}><IconoInfo /></button>
      </div>
      <div className="b">
        <h4><button type="button" className="card-nom" data-prod={p.id} tabIndex={-1} onClick={abrir}>{p.nombre}</button></h4>
        <p>{p.descripcion}</p>
        {mas && <button type="button" className="link ver-mas" data-prod={p.id} tabIndex={-1} onClick={abrir}>Ver más información</button>}
        <div className="row"><span className="price">{money(p.precio)}</span>
          <button className="btn p" data-add={p.id} aria-label={`Agregar ${p.nombre}`} onClick={sumar}>{agregado ? 'Agregado' : 'Agregar'}</button></div>
      </div>
    </article>
  );
}
