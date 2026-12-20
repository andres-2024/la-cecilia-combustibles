/*
 * CATÁLOGO DEL PANEL. Una sola vista para cinco tablas: productos, marcas, promociones,
 * vouchers y fondos (la propiedad "tabla" dice cuál). Lo que cambia entre ellas está definido en
 * lib/catalogo.js (CATALOGO). Productos, además, tiene filtros y ficha propia.
 */
import { useRef, useState } from 'react';
import Dialogo from '../componentes/Dialogo.jsx';
import { IconoEditar, IconoFicha } from '../componentes/Iconos.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import {
  BUCKET,
  CATALOGO,
  INTENSIDADES,
  SECCION,
  requiereMarca,
  SI_NO,
  SIN_PROV,
  SINGULAR,
  filtrarProductos,
  filtroEfectivo,
  filtroProdVacio,
  hayFiltroProd,
  nombreEnlace,
  opcionesFiltroProd
} from '../lib/catalogo.js';
import { errorParaUsuario } from '../lib/errores.js';
import { sb, urlImagen } from '../lib/supabase.js';
import { money } from '../lib/utils.js';
import { BotonBorrar, celdaAcc, useBorrar } from './comunes.jsx';
import EditorCatalogo from './EditorCatalogo.jsx';
import FichaProducto, { MiniProducto } from './FichaProducto.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';
import { detalleVenta, inicialesMarca } from '../lib/filtros.js';

// El proveedor está en una tabla privada (productos_proveedor); se une aquí.
async function cargarProductos() {
  let r = await sb.from('productos').select('*, productos_proveedor(proveedor)').order('nombre');
  const sinTablaProveedores = !!(
    r.error && /productos_proveedor|relationship/i.test(r.error.message || '')
  );
  if (sinTablaProveedores) r = await sb.from('productos').select('*').order('nombre');
  if (r.error) throw r.error;
  return {
    sinTablaProveedores,
    filas: r.data.map(p => {
      const pp = p.productos_proveedor;
      const fila = {
        ...p,
        proveedor: (Array.isArray(pp) ? pp[0]?.proveedor : pp?.proveedor) || ''
      };
      delete fila.productos_proveedor;
      return fila;
    })
  };
}

// Tablas que se agregaron después: si falta su migración, se avisa qué archivo ejecutar.
const TABLAS_NUEVAS = {
  marcas: 'Para cargar marcas, ejecuta supabase/17_marcas.sql en Supabase (ver README).',
  fondos: 'Para poner fotos de fondo, ejecuta supabase/19_fondos.sql en Supabase (ver README).'
};

/** Trae los registros de cualquiera de las tablas. */
async function cargar(tabla) {
  if (tabla === 'productos') return cargarProductos();
  const r = await sb.from(tabla).select('*').order(CATALOGO[tabla].orden);
  if (
    r.error &&
    TABLAS_NUEVAS[tabla] &&
    new RegExp(`${tabla}|schema cache|relation`, 'i').test(r.error.message || '')
  )
    throw errorParaUsuario(TABLAS_NUEVAS[tabla]);
  if (r.error) throw r.error;
  return { sinTablaProveedores: false, filas: r.data };
}

// Miniatura de la imagen o, si no tiene, el ícono.
const miniImg = (t, r) =>
  r.imagen ? (
    <img
      className={`tbl-img${t === 'productos' ? ' cuad' : ''}`}
      src={urlImagen(BUCKET[t], r.imagen)}
      alt=""
      loading="lazy"
    />
  ) : (
    <span className="tbl-emoji">{r.emoji}</span>
  );

// Columnas de cada tabla: [título, función que recibe el registro y devuelve la celda].
const COLUMNAS = {
  marcas: [
    [
      '',
      (r, t) =>
        r.imagen ? (
          <img
            className="tbl-img cuad"
            src={urlImagen(BUCKET[t], r.imagen)}
            alt=""
            loading="lazy"
          />
        ) : (
          <span className="tbl-emoji" aria-hidden="true">
            {inicialesMarca(r.nombre)}
          </span>
        )
    ],
    ['Marca', r => r.nombre],
    ['Orden', r => r.orden],
    ['Visible', r => SI_NO(r.activo)]
  ],
  promociones: [
    ['', (r, t) => miniImg(t, r)],
    ['Título', r => r.titulo],
    ['Descripción', r => r.descripcion],
    ['Lleva a', r => nombreEnlace(r.enlace)],
    ['Orden', r => r.orden],
    ['Visible', r => SI_NO(r.activo)]
  ],
  fondos: [
    ['', (r, t) => (r.imagen ? miniImg(t, r) : <span className="muted">Sin foto</span>)],
    ['Sección', r => SECCION[r.seccion]],
    ['Se nota', r => INTENSIDADES.find(x => x[0] === r.intensidad)?.[1].split(' ')[0]],
    ['Visible', r => SI_NO(r.activo)]
  ],
  vouchers: [
    ['Nombre', r => r.nombre],
    ['%', r => r.porcentaje],
    ['Descripción', r => r.descripcion],
    ['Orden', r => r.orden],
    ['Visible', r => SI_NO(r.activo)]
  ]
};

/** Productos, promociones y vouchers: lista, editor y (en productos) filtros y ficha completa. */
export default function VistaCatalogo({ tabla }) {
  const { esAdmin, filtros, cambiarFiltro } = usePanel();
  const toast = useToast();
  // Datos de la tabla actual.
  const carga = useCarga(() => cargar(tabla), [tabla]);
  const borrar = useBorrar(carga.recargar);
  const [editor, setEditor] = useState(null); // null | { fila } (fila null = nuevo)
  const [ficha, setFicha] = useState(null); // posición dentro de la lista filtrada, o null
  // Botón desde el que se abrió la ficha, para devolverle el foco al cerrarla.
  const ultimoFoco = useRef(null);
  const def = CATALOGO[tabla];
  const filas = carga.data?.filas || [];
  const sinTablaProveedores = !!carga.data?.sinTablaProveedores;

  // F = filtros elegidos · Fx = los mismos, sin los valores que ya no existen · lista =
  // resultado
  const F = filtros.productos;
  const Fx = tabla === 'productos' ? filtroEfectivo(filas, F) : null;
  const lista = tabla === 'productos' ? filtrarProductos(filas, Fx) : [];
  const tieneDetalle = filas.length > 0 && 'detalle' in filas[0];

  // Pide confirmación y borra el registro con su imagen.
  const borrarFila = r =>
    borrar({
      tabla,
      id: r.id,
      titulo: `¿Eliminar «${r.nombre || r.titulo || ''}»?`,
      ok: `«${r.nombre || r.titulo || ''}» eliminado.`,
      imagen: r.imagen,
      bucket: BUCKET[tabla]
    });
  // Botón del lápiz (solo se muestra al super admin).
  const icoEditar = r => (
    <button
      type="button"
      className="ico"
      data-editar={tabla}
      data-id={r.id}
      data-tip={`Editar ${SINGULAR[tabla]}`}
      aria-label={`Editar ${SINGULAR[tabla]}`}
      onClick={() => setEditor({ fila: r })}
    >
      <IconoEditar />
    </button>
  );
  // La llama el editor al guardar: cierra la ventana, avisa y recarga la lista.
  const guardado = av => {
    setEditor(null);
    toast('Guardado' + av + '.');
    carga.recargar();
  };

  const nota = esAdmin ? null : (
    <p className="note">
      Como encargado/a puedes <b>cargar</b> nuevos registros. Para modificar o borrar, pide ayuda a
      un super admin.
    </p>
  );
  let cuerpo = null;
  if (carga.estado === 'ok' && tabla !== 'productos') {
    cuerpo = (
      <Tabla
        cabeceras={[...COLUMNAS[tabla].map(c => c[0]), ...(esAdmin ? ['Acciones'] : [])]}
        filas={filas.map(r => ({
          key: r.id,
          celdas: [
            ...COLUMNAS[tabla].map(([, fn]) => fn(r, tabla)),
            ...(esAdmin
              ? [
                  celdaAcc(
                    <div className="icos" style={{ margin: 0 }}>
                      {icoEditar(r)}
                      {!def.fijo && (
                        <BotonBorrar
                          data-borrar={tabla}
                          data-id={r.id}
                          leyenda={`Eliminar ${SINGULAR[tabla]}`}
                          onClick={() => borrarFila(r)}
                        />
                      )}
                    </div>
                  )
                ]
              : [])
          ]
        }))}
      />
    );
  }
  return (
    <>
      {nota}
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>{def.titulo}</h2>
        {!def.fijo && (
          <button
            type="button"
            className="btn p"
            data-nuevo={tabla}
            onClick={() => setEditor({ fila: null })}
          >
            + Nuevo
          </button>
        )}
      </div>
      {tabla === 'fondos' && (
        <p className="muted" style={{ margin: '0 0 12px' }}>
          La foto que elijas se ve suave detrás del título de la sección. Toca el lápiz para subirla
          o cambiarla.
        </p>
      )}
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && tabla === 'productos' && (
        <>
          {sinTablaProveedores && (
            <p className="note">
              Para cargar proveedores, ejecuta <b>supabase/03_proveedores.sql</b> en el SQL Editor
              de Supabase (ver README).
            </p>
          )}
          <FiltrosProductos
            filas={filas}
            F={Fx}
            cambiar={c => cambiarFiltro('productos', c)}
            tieneDetalle={tieneDetalle}
          />
          <p className="muted" id="cRes" style={{ margin: '0 0 10px' }}>
            {hayFiltroProd(Fx)
              ? `${lista.length} de ${filas.length} productos con los filtros aplicados.`
              : `${filas.length} productos.`}
          </p>
          <div id="catTabla">
            {lista.length ? (
              <ListaProductos
                lista={lista}
                tieneDetalle={tieneDetalle}
                esAdmin={esAdmin}
                icoEditar={icoEditar}
                abrirFicha={(i, el) => {
                  ultimoFoco.current = el;
                  setFicha(i);
                }}
              />
            ) : (
              <div className="empty">
                {hayFiltroProd(Fx)
                  ? 'No hay productos que coincidan con los filtros.'
                  : 'Todavía no hay productos.'}
              </div>
            )}
          </div>
        </>
      )}
      {cuerpo}

      <Dialogo id="ed" abierto={!!editor} onCerrar={() => setEditor(null)} aria-labelledby="edT">
        {editor && (
          <EditorCatalogo
            tabla={tabla}
            fila={editor.fila}
            filas={filas}
            sinTablaProveedores={sinTablaProveedores}
            alGuardar={guardado}
          />
        )}
      </Dialogo>
      {tabla === 'productos' && (
        <Dialogo
          id="pfichaD"
          className="ancho ficha-d"
          aria-labelledby="pfichaT"
          abierto={ficha !== null && lista.length > 0}
          onCerrar={() => {
            setFicha(null);
            ultimoFoco.current?.focus?.();
          }}
        >
          {ficha !== null && lista.length > 0 && (
            <FichaProducto
              lista={lista}
              i={ficha}
              setI={setFicha}
              tieneDetalle={tieneDetalle}
              alEditar={p => {
                setFicha(null);
                setEditor({ fila: p });
              }}
              alBorrar={p => {
                setFicha(null);
                borrarFila(p);
              }}
            />
          )}
        </Dialogo>
      )}
    </>
  );
}

/** Filtros de la lista de productos. */
function FiltrosProductos({ filas, F, cambiar, tieneDetalle }) {
  const { categorias, proveedores } = opcionesFiltroProd(filas, F);
  // Vuelve todos los filtros a su estado inicial.
  const limpiar = () => cambiar(filtroProdVacio());
  return (
    <form
      className="filtros"
      id="cFil"
      role="search"
      aria-label="Filtrar productos"
      onSubmit={e => e.preventDefault()}
    >
      <label className="ancho">
        Buscar
        <input
          type="search"
          name="q"
          placeholder="Nombre, categoría o proveedor"
          value={F.q}
          autoComplete="off"
          onChange={e => cambiar({ q: e.target.value })}
        />
      </label>
      <label>
        Sección
        <select
          name="seccion"
          value={F.seccion}
          onChange={e => cambiar({ seccion: e.target.value })}
        >
          <option value="">Todas</option>
          {Object.entries(SECCION).map(([v, txt]) => (
            <option key={v} value={v}>
              {txt}
            </option>
          ))}
        </select>
      </label>
      <label>
        Categoría
        <select
          name="categoria"
          value={F.categoria}
          onChange={e => cambiar({ categoria: e.target.value })}
        >
          <option value="">Todas</option>
          {categorias.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label>
        Proveedor
        <select
          name="proveedor"
          value={F.proveedor}
          onChange={e => cambiar({ proveedor: e.target.value })}
        >
          <option value="">Todos</option>
          <option value={SIN_PROV}>Sin proveedor</option>
          {proveedores.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      {tieneDetalle && (
        <label>
          Más información
          <select name="info" value={F.info} onChange={e => cambiar({ info: e.target.value })}>
            {[
              ['', 'Todos'],
              ['con', 'Con más información'],
              ['sin', 'Sin más información']
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Visibilidad
        <select
          name="visible"
          value={F.visible}
          onChange={e => cambiar({ visible: e.target.value })}
        >
          {[
            ['', 'Todos'],
            ['si', 'Visibles en el sitio'],
            ['no', 'Ocultos']
          ].map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="btn"
        id="cLimpiar"
        hidden={!hayFiltroProd(F)}
        onClick={limpiar}
      >
        Limpiar filtros
      </button>
    </form>
  );
}

/** Lista compacta de productos. Las etiquetas marcan lo que falta completar. */
function ListaProductos({ lista, tieneDetalle, esAdmin, icoEditar, abrirFicha }) {
  return (
    <ul className="cli-lista">
      {lista.map((p, i) => (
        <li className="pr-li" key={p.id}>
          <button
            type="button"
            className="cli-fila"
            data-pficha={i}
            aria-label={`Ver la información completa de ${p.nombre}`}
            onClick={e => abrirFicha(i, e.currentTarget)}
          >
            <MiniProducto p={p} />
            <span className="cli-nom">
              <b>{p.nombre}</b>
              <small>
                {p.categoria} · {SECCION[p.seccion] || p.seccion}
                {p.proveedor ? ` · ${p.proveedor}` : ''}
              </small>
              {Object.values(detalleVenta(p)).some(Boolean) && (
                <small className="cli-mp">
                  {Object.values(detalleVenta(p)).filter(Boolean).join(' · ')}
                </small>
              )}
            </span>
            {'marca' in p && requiereMarca(p.categoria) && !String(p.marca || '').trim() && (
              <span className="pr-chip falta-mp" data-falta="marca">
                Falta marca
              </span>
            )}
            {'presentacion' in p &&
              requiereMarca(p.categoria) &&
              !String(p.presentacion || '').trim() && (
                <span className="pr-chip falta-mp" data-falta="presentacion">
                  Falta presentación
                </span>
              )}
            {!p.activo && <span className="pr-chip oculto">Oculto</span>}
            {tieneDetalle && !(p.detalle || '').trim() && (
              <span className="pr-chip falta">Sin más info</span>
            )}
            <b className="pr-precio">{money(p.precio)}</b>
            <span
              className="ico cli-ver"
              data-tip="Haz clic para ver la información completa"
              aria-hidden="true"
            >
              <IconoFicha />
            </span>
          </button>
          {esAdmin && icoEditar(p)}
        </li>
      ))}
    </ul>
  );
}
