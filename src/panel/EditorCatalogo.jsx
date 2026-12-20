/*
 * EDITOR DE PRODUCTOS, MARCAS, PROMOCIONES, VOUCHERS Y FONDOS.
 * No tiene los campos escritos a mano: recorre CATALOGO[tabla].campos (lib/catalogo.js) y
 * dibuja un control por cada uno según su "tipo".
 * Al guardar: valida → confirma si cambió el precio → sube la imagen → guarda el registro →
 * guarda el proveedor (tabla privada) → borra la imagen anterior si ya no se usa.
 */
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import FondoSeccion from '../componentes/FondoSeccion.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import {
  BUCKET,
  CATALOGO,
  MIGRACION_IMG,
  SECCION,
  armarDatos,
  camposNoDisponibles,
  opcionesEnlace,
  valoresIniciales
} from '../lib/catalogo.js';
import { traducirError } from '../lib/errores.js';
import { esChica, nombreArchivo, prepararImagen, validarArchivoImagen } from '../lib/imagen.js';
import { sb, urlImagen } from '../lib/supabase.js';
import { money } from '../lib/utils.js';
import CambioPrecio from './CambioPrecio.jsx';
import { conFilas } from './comunes.jsx';

/** Formulario de alta y edición de productos, promociones y vouchers (dentro de la ventana #ed). */
export default function EditorCatalogo({ tabla, fila, filas, sinTablaProveedores, alGuardar }) {
  const def = CATALOGO[tabla];
  const confirmar = useConfirmar();
  const omitir = camposNoDisponibles(tabla, filas, sinTablaProveedores);
  // Estado del formulario. Se pasa una función para calcular los valores iniciales una sola
  // vez.
  const f = useFormulario(() => valoresIniciales(tabla, fila));
  const [img, setImg] = useState({ nueva: null, url: '', err: '', preparando: false });
  const [msg, setMsg] = useState(null);
  const [guardando, setGuardando] = useState(''); // '' | texto del botón mientras guarda
  // Dirección temporal de la vista previa. Hay que liberarla con revokeObjectURL para no ocupar
  // memoria.
  const urlRef = useRef('');
  // Al cerrar el editor se libera la vista previa.
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    []
  );
  // Reemplaza la vista previa y libera la anterior.
  const ponerUrl = u => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = u;
  };

  const imagenActual = f.v.imagen || '';
  const urlVista = img.url || (imagenActual ? urlImagen(BUCKET[tabla], imagenActual) : '');

  // Valida, achica y muestra la imagen elegida. Todavía NO la sube: eso se hace al guardar.
  const elegirImagen = async (e, c) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const problema = validarArchivoImagen(file);
    if (problema) return setImg(p => ({ ...p, err: problema }));
    setImg(p => ({ ...p, err: '', preparando: true }));
    try {
      const r = await prepararImagen(file, c.ancho || 1600, c.alto || 1200);
      ponerUrl(URL.createObjectURL(r.blob));
      setImg({
        nueva: r,
        url: urlRef.current,
        preparando: false,
        err: esChica(r.ancho, r.alto, c.minimo || 600)
          ? 'Ojo: la imagen es chica y puede verse borrosa en pantallas grandes.'
          : ''
      });
    } catch (err) {
      console.error(err);
      setImg(p => ({
        ...p,
        preparando: false,
        err: 'No pudimos leer esa imagen. Prueba con otra.'
      }));
    }
  };
  // Quita la imagen (la actual se borra recién al guardar).
  const quitarImagen = () => {
    ponerUrl('');
    setImg({ nueva: null, url: '', err: '', preparando: false });
    f.cambiar('imagen', '');
  };

  // GUARDAR (ver los pasos en el encabezado del archivo).
  const enviar = async e => {
    e.preventDefault();
    const { datos, reglas, privados } = armarDatos(tabla, f.v, omitir);
    if (!f.validar(reglas)) return;
    const id = fila?.id;
    // Cambio de precio desde Productos (solo super admin): se confirma y queda en el historial de precios.
    if (
      tabla === 'productos' &&
      id &&
      Number(fila.precio) !== Number(datos.precio) &&
      !(await confirmar({
        titulo: '¿Cambiar el precio?',
        detalle: <CambioPrecio nombre={fila.nombre} antes={fila.precio} despues={datos.precio} />,
        texto: 'Se aplica al instante en el sitio y queda guardado en el historial de precios.',
        aceptar: 'Sí, cambiar precio'
      }))
    )
      return;
    setGuardando('Guardando…');
    setMsg(null);
    // La imagen se sube primero; si después falla el guardado, se borra.
    const previa = id ? fila.imagen || null : null;
    let subida = null;
    if (!('imagen' in omitir) && def.campos.some(c => c.tipo === 'imagen')) {
      if (img.nueva) {
        setGuardando('Subiendo imagen…');
        subida = nombreArchivo(img.nueva.ext);
        const { error } = await sb.storage.from(BUCKET[tabla]).upload(subida, img.nueva.blob, {
          contentType: img.nueva.blob.type,
          cacheControl: '31536000',
          upsert: false
        });
        if (error) {
          setGuardando('');
          const m = /bucket not found/i.test(error.message || '')
            ? `Para subir imágenes, ejecuta supabase/${MIGRACION_IMG[tabla]} en Supabase.`
            : traducirError(error);
          return setMsg({ tipo: 'error', texto: 'No se pudo subir la imagen: ' + m });
        }
        setGuardando('Guardando…');
      }
      datos.imagen = subida || f.v.imagen || null;
    }
    try {
      let pid = id ? Number(id) : null;
      if (id) await conFilas(sb.from(tabla).update(datos).eq('id', id));
      else {
        const { data: nuevo, error } = await sb.from(tabla).insert(datos).select('id').single();
        if (error) throw error;
        pid = nuevo.id;
      }
      // Proveedor (tabla privada): se guarda aparte.
      let avisoProv = '';
      if (tabla === 'productos' && 'proveedor' in privados) {
        const prov = privados.proveedor;
        const antes = id ? fila.proveedor || '' : '';
        if (prov !== antes) {
          const r = prov
            ? id
              ? await sb
                  .from('productos_proveedor')
                  .upsert({ producto_id: pid, proveedor: prov }, { onConflict: 'producto_id' })
              : await sb.from('productos_proveedor').insert({ producto_id: pid, proveedor: prov })
            : await sb.from('productos_proveedor').delete().eq('producto_id', pid);
          if (r.error) {
            console.error(r.error);
            avisoProv = ' (el proveedor no se pudo guardar: ' + traducirError(r.error) + ')';
          }
        }
      }
      // La imagen anterior ya no se usa: se borra (solo puede el super admin; si falla, no afecta).
      if (previa && previa !== datos.imagen)
        sb.storage
          .from(BUCKET[tabla])
          .remove([previa])
          .catch(() => {});
      alGuardar(avisoProv);
    } catch (err) {
      if (subida)
        sb.storage
          .from(BUCKET[tabla])
          .remove([subida])
          .catch(() => {});
      const m = err?.message || '';
      const faltaCol = /column|schema cache/i.test(m);
      setMsg({
        tipo: 'error',
        texto:
          faltaCol && /imagen/i.test(m)
            ? `Para guardar imágenes, ejecuta supabase/${MIGRACION_IMG[tabla]} en Supabase (ver README).`
            : faltaCol && /detalle/i.test(m)
              ? 'Para guardar «Más información», ejecuta supabase/14_productos_detalle.sql en Supabase (ver README).'
              : traducirError(err)
      });
      setGuardando('');
    }
  };

  // Valores ya usados en esa columna, para sugerirlos al escribir y evitar variantes ("Coca
  // Cola" / "Coca-Cola").
  const sugerencias = (k, fijas = []) =>
    [...new Set([...fijas, ...(filas || []).map(r => r[k]).filter(Boolean)])].sort((a, b) =>
      a.localeCompare(b, 'es')
    );
  return (
    <>
      <h3 id="edT" style={{ marginTop: 0 }}>
        {fila ? 'Editar' : 'Nuevo'} ·{' '}
        {tabla === 'fondos' ? `Fondo de ${SECCION[fila.seccion]}` : def.titulo}
      </h3>
      <form
        className="f"
        id="edF"
        noValidate
        onSubmit={enviar}
        data-tabla={tabla}
        data-id={fila?.id ?? ''}
      >
        {tabla === 'promociones' && (
          <div className="promo-prev">
            <span className="img-lbl">Así se verá en el sitio</span>
            <div className="car" id="promoPrev">
              <VistaPromo v={f.v} img={urlVista} />
            </div>
          </div>
        )}
        {tabla === 'productos' && (
          <div className="promo-prev prod-prev">
            <span className="img-lbl">Así se verá en el sitio</span>
            <div id="prodPrev">
              <VistaProducto v={f.v} img={urlVista} />
            </div>
          </div>
        )}
        {tabla === 'fondos' && (
          <div className="promo-prev">
            <span className="img-lbl">Así se verá en el sitio</span>
            <div className={`fondo-prev${urlVista ? ' con-foto' : ''}`} id="fondoPrev">
              {urlVista && <FondoSeccion url={urlVista} intensidad={f.v.intensidad} />}
              <b>{SECCION[fila.seccion]}</b>
              <span>Así se lee el texto sobre la foto.</span>
            </div>
          </div>
        )}
        {def.campos.map(c => {
          if (c.k in omitir)
            return omitir[c.k] ? (
              <p className="note" style={{ margin: 0 }} key={c.k}>
                {omitir[c.k]}
              </p>
            ) : null;
          if (c.tipo === 'emoji') return <CampoEmoji key={c.k} c={c} f={f} />;
          if (c.tipo === 'enlace') return <CampoEnlace key={c.k} c={c} f={f} />;
          if (c.tipo === 'imagen')
            return (
              <CampoImagen
                key={c.k}
                c={c}
                valor={imagenActual}
                url={img.url}
                tabla={tabla}
                img={img}
                elegir={e => elegirImagen(e, c)}
                quitar={quitarImagen}
              />
            );
          if (c.tipo === 'checkbox')
            return (
              <label className="chk" key={c.k}>
                <input
                  type="checkbox"
                  name={c.k}
                  checked={!!f.v[c.k]}
                  onChange={e => f.cambiar(c.k, e.target.checked)}
                />{' '}
                {c.l}
              </label>
            );
          if (c.tipo === 'select')
            return (
              <Campo key={c.k} f={f} nombre={c.k} etiqueta={c.l} tipo="select">
                {c.ops.map(([val, txt]) => (
                  <option key={val} value={val}>
                    {txt}
                  </option>
                ))}
              </Campo>
            );
          if (c.tipo === 'textarea')
            return (
              <Campo
                key={c.k}
                f={f}
                nombre={c.k}
                etiqueta={c.l}
                tipo="textarea"
                rows={6}
                maxLength={c.max}
                placeholder={c.ph}
                ayuda={
                  <>
                    {c.ayuda}{' '}
                    <span className="cont-txt" data-cont={c.k}>
                      {String(f.v[c.k] || '').length} / {c.max}
                    </span>
                  </>
                }
              />
            );
          const num =
            c.tipo === 'number'
              ? { step: c.entero ? 1 : 'any', min: c.min ?? 0, max: c.maxNum }
              : { maxLength: c.max };
          return (
            <Campo
              key={c.k}
              f={f}
              nombre={c.k}
              etiqueta={c.l}
              type={c.tipo || 'text'}
              placeholder={c.ph}
              ayuda={c.ayuda}
              {...num}
              {...(c.req ? { 'aria-required': 'true' } : {})}
              {...(c.lista ? { list: `dl-${c.k}`, autoComplete: 'off' } : {})}
              extra={
                c.lista ? (
                  <datalist id={`dl-${c.k}`}>
                    {sugerencias(c.k, c.sug).map(x => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                ) : null
              }
            />
          );
        })}
        <div id="edMsg" role="status">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <div className="row">
          <button className="btn p" type="submit" disabled={!!guardando || img.preparando}>
            {/* Mientras se prepara la foto no se puede guardar: se guardaría sin ella. */}
            {guardando || (img.preparando ? 'Preparando la imagen…' : 'Guardar')}
          </button>
          <button className="btn" type="button" data-close>
            Cancelar
          </button>
        </div>
      </form>
    </>
  );
}

/** Selector de ícono con la opción "Otro…" para escribir cualquier emoji. */
function CampoEmoji({ c, f }) {
  const v = f.v[c.k];
  const otro = v === '__otro';
  return (
    <fieldset className="emojis" aria-describedby={`ay-${c.k}`}>
      <legend>{c.l}</legend>
      <div className="emojis-op">
        {c.ops.map(([e, n]) => (
          <label className="emo" title={n} key={e}>
            <input
              type="radio"
              name={c.k}
              value={e}
              checked={v === e}
              onChange={() => f.cambiar(c.k, e)}
            />
            <span aria-hidden="true">{e}</span>
            <span className="sr">{n}</span>
          </label>
        ))}
        <label className="emo otro" title="Otro emoji">
          <input
            type="radio"
            name={c.k}
            value="__otro"
            checked={otro}
            onChange={() => {
              f.cambiar(c.k, '__otro');
              f.enfocar(c.k + '_otro');
            }}
          />
          <span>Otro…</span>
        </label>
      </div>
      <Campo
        f={f}
        nombre={c.k + '_otro'}
        etiqueta="Escribe o pega el emoji"
        claseEtiqueta="emo-otro"
        oculto={!otro}
        maxLength={16}
        placeholder="Ej.: 🍕"
        autoComplete="off"
      />
      <small className="ayuda" id={`ay-${c.k}`}>
        Toca un ícono para elegirlo.
      </small>
    </fieldset>
  );
}

/** Selector del destino del botón, con la opción de escribir otra página web. */
function CampoEnlace({ c, f }) {
  const v = f.v[c.k];
  const otro = v === '__otro';
  // Las opciones se calculan con el valor original: si la promoción apunta a una sección rara, no se pierde.
  const inicial = useRef(v === '__otro' ? f.v[c.k + '_url'] : v).current;
  return (
    <>
      <label>
        {c.l}
        <select
          name={c.k}
          value={v}
          onChange={e => {
            f.cambiar(c.k, e.target.value);
            if (e.target.value === '__otro') f.enfocar(c.k + '_url');
          }}
        >
          {opcionesEnlace(inicial).map(([h, n]) => (
            <option key={h} value={h}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <Campo
        f={f}
        nombre={c.k + '_url'}
        etiqueta="Dirección de la página"
        claseEtiqueta="enl-url"
        oculto={!otro}
        type="url"
        maxLength={300}
        inputMode="url"
        placeholder="https://…"
      />
    </>
  );
}

/** Imagen: vista previa y botones para elegir o quitar. */
function CampoImagen({ c, valor, url, tabla, img, elegir, quitar }) {
  const hay = !!(url || valor);
  const src = url || (valor ? urlImagen(BUCKET[tabla], valor) : '');
  return (
    <div className="img-campo">
      <span className="img-lbl">{c.l}</span>
      <div className="img-prev" id="imgPrev" data-sin={c.sin}>
        {img.preparando ? (
          <span className="muted">Preparando la imagen…</span>
        ) : src ? (
          <img src={src} alt={url ? 'Imagen nueva' : 'Imagen actual'} />
        ) : (
          <span className="muted">{c.sin}</span>
        )}
      </div>
      <div className="row" style={{ justifyContent: 'flex-start', margin: 0 }}>
        <label className="btn s img-elegir">
          {hay ? 'Cambiar imagen' : 'Subir imagen'}
          <input
            type="file"
            name={c.k + '_archivo'}
            accept="image/jpeg,image/png,image/webp"
            className="sr"
            onChange={elegir}
          />
        </label>
        <button type="button" className="btn s d" id="imgQuitar" hidden={!hay} onClick={quitar}>
          Quitar imagen
        </button>
      </div>
      <span className="err" id="imgErr" aria-live="polite">
        {img.err}
      </span>
      <small className="ayuda">{c.ayuda}</small>
    </div>
  );
}

// Vista previa del cartel del carrusel mientras se completa el formulario.
function VistaPromo({ v, img }) {
  const emoji = v.emoji === '__otro' ? String(v.emoji_otro || '').trim() : v.emoji;
  const col = /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : '#065f46';
  const fondo = img
    ? `linear-gradient(0deg,rgba(0,0,0,.78),rgba(0,0,0,.1) 70%),url('${img.replace(/'/g, '%27')}') center/cover,${col}`
    : `linear-gradient(135deg,${col},var(--bg2))`;
  return (
    <div className={`slide on${img ? ' con-img' : ''}`} style={{ background: fondo }}>
      {!img && (
        <div className="big" aria-hidden="true">
          {emoji || ''}
        </div>
      )}
      <h2>{String(v.titulo || '').trim() || 'Título de la promoción'}</h2>
      <p>{String(v.descripcion || '').trim()}</p>
      <div>
        <span className="btn p">{String(v.boton || '').trim() || 'Ver promoción'}</span>
      </div>
    </div>
  );
}

// Vista previa de la tarjeta del producto, igual que en el catálogo del sitio.
function VistaProducto({ v, img }) {
  const emoji = v.emoji === '__otro' ? String(v.emoji_otro || '').trim() : v.emoji;
  const precio = Number(v.precio);
  const linea = [v.marca, v.presentacion]
    .map(x => String(x || '').trim())
    .filter(Boolean)
    .join(' · ');
  return (
    <article className="card">
      <div className={`thumb${img ? ' con-img' : ''}`} aria-hidden="true">
        {img ? <img src={img} alt="" /> : emoji || ''}
      </div>
      <div className="b">
        {linea && <span className="card-marca">{linea}</span>}
        <h4>{String(v.nombre || '').trim() || 'Nombre del producto'}</h4>
        <p>{String(v.descripcion || '').trim()}</p>
        <div className="row">
          <span className="price">{precio > 0 ? money(precio) : '$ —'}</span>
          <span className="btn p">Agregar</span>
        </div>
      </div>
    </article>
  );
}
