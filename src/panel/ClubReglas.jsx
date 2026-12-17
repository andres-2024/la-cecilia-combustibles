/*
 * CLUB: REGLAS (solo super admin). Tres bloques: reglas generales, puntos por producto y
 * opciones de canje. Cada fila de las tablas se guarda por separado.
 * Los límites de cada número están en lib/clubpanel.js (CAMPOS_GENERALES, CAMPOS_CAMPANAS…).
 */
import { useState } from 'react';
import Campo from '../componentes/Campo.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import {
  CAMPOS_CANJE,
  CAMPOS_CAMPANAS,
  CAMPOS_GENERALES,
  CAMPOS_PRODUCTO,
  datosReglas,
  reglasGenerales,
  tieneCampanas,
  validarCanjeNuevo,
  validarFila,
  validarProductoNuevo,
  valoresReglas
} from '../lib/clubpanel.js';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';
import { conFilas } from './comunes.jsx';

// Busca el mínimo y el máximo de un campo.
const limites = nombre => [...CAMPOS_GENERALES, ...CAMPOS_CAMPANAS].find(c => c[0] === nombre);

/** Reglas del club (solo super admin): generales, puntos por producto y opciones de canje. */
export default function ReglasClub({ cfg, productos, canjes, alCambiar }) {
  const { esAdmin } = usePanel();
  if (!esAdmin) return <div className="error">Solo un super admin puede cambiar las reglas.</div>;
  return (
    <>
      <p className="note">
        Los cambios se aplican desde ahora. Los puntos ya acreditados conservan su vencimiento y los
        vouchers ya generados, su porcentaje.
      </p>
      <General cfg={cfg} alCambiar={alCambiar} />
      <h3>
        Puntos por producto <small className="muted">(por cada $1.000 completos)</small>
      </h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">Producto</th>
              <th scope="col">Sección</th>
              <th scope="col">Puntos c/ $1.000</th>
              <th scope="col">Activo</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            {productos.map(p => (
              <FilaProducto key={p.codigo} p={p} alCambiar={alCambiar} />
            ))}
          </tbody>
        </table>
      </div>
      <NuevoProducto cantidad={productos.length} alCambiar={alCambiar} />
      <h3>Opciones de canje</h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Puntos</th>
              <th scope="col">% desc.</th>
              <th scope="col">Condición</th>
              <th scope="col">Activo</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            {canjes.map(k => (
              <FilaCanje key={k.id} k={k} alCambiar={alCambiar} />
            ))}
          </tbody>
        </table>
      </div>
      <NuevoCanje cantidad={canjes.length} alCambiar={alCambiar} />
    </>
  );
}

/** Campo numérico con sus límites. */
function Numero({ f, nombre, etiqueta }) {
  const [, min, max] = limites(nombre);
  return (
    <Campo
      f={f}
      nombre={nombre}
      etiqueta={etiqueta}
      type="number"
      min={min}
      max={max}
      step={1}
      required
    />
  );
}

/** Formulario de reglas generales y de campañas. */
function General({ cfg, alCambiar }) {
  const toast = useToast();
  // Valores actuales de las reglas.
  const f = useFormulario(valoresReglas(cfg));
  const [guardando, setGuardando] = useState(false);
  const campanas = tieneCampanas(cfg);
  // Valida y guarda todas las reglas generales juntas.
  const enviar = async e => {
    e.preventDefault();
    if (!f.validar(reglasGenerales(f.v, cfg))) return;
    setGuardando(true);
    try {
      await conFilas(sb.from('club_config').update(datosReglas(f.v, cfg)).eq('id', 1));
      toast('Reglas generales guardadas.');
      alCambiar();
    } catch (err) {
      toast(traducirError(err));
    }
    setGuardando(false);
  };
  return (
    <form className="f reglas-f" id="cfgF" noValidate onSubmit={enviar}>
      <h3>General</h3>
      <div className="dos">
        <Numero f={f} nombre="puntos_bienvenida" etiqueta="Puntos de bienvenida" />
        <Numero f={f} nombre="meses_vencimiento" etiqueta="Vencimiento de los puntos (meses)" />
      </div>
      <div className="dos">
        <Numero f={f} nombre="dias_voucher" etiqueta="Validez de los vouchers (días)" />
        <Numero f={f} nombre="dias_ticket" etiqueta="Antigüedad máxima de un ticket (días)" />
      </div>
      <div className="dos">
        <Numero
          f={f}
          nombre="voucher_bienvenida_pct"
          etiqueta="Voucher de bienvenida (% de descuento, 0 = sin voucher)"
        />
        <Numero
          f={f}
          nombre="dias_voucher_bienvenida"
          etiqueta="Validez del voucher de bienvenida (días)"
        />
      </div>
      {campanas && (
        <>
          <h3>
            Campañas <small className="muted">("Mis datos" del cliente)</small>
          </h3>
          <div className="dos">
            <Numero f={f} nombre="puntos_perfil" etiqueta='Puntos por completar "Mis datos"' />
            <Numero
              f={f}
              nombre="meses_aceite"
              etiqueta="Cambio de aceite recomendado cada (meses)"
            />
          </div>
          <div className="dos">
            <Numero
              f={f}
              nombre="voucher_cumple_pct"
              etiqueta="Voucher de cumpleaños (% de descuento, 0 = sin regalo)"
            />
            <Numero
              f={f}
              nombre="dias_voucher_cumple"
              etiqueta="Validez del voucher de cumpleaños (días)"
            />
          </div>
          <div className="dos">
            <Numero
              f={f}
              nombre="voucher_aceite_pct"
              etiqueta="Oferta de aceite (% de descuento, 0 = desactivada)"
            />
            <Numero
              f={f}
              nombre="dias_voucher_aceite"
              etiqueta="Validez de la oferta de aceite (días)"
            />
          </div>
        </>
      )}
      <div className="row acciones">
        <button className="btn p" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar general'}
        </button>
      </div>
    </form>
  );
}

/** Fila editable de producto o de canje: guarda solo esa fila. */
function useFila(tabla, campos, clave, id, inicial, alCambiar) {
  const toast = useToast();
  const [v, setV] = useState(inicial);
  const [malo, setMalo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  // Cambia un dato de la fila (malo = campo con error).
  const poner = (k, valor) => {
    setV(p => ({ ...p, [k]: valor }));
    if (malo === k) setMalo(null);
  };
  // Valida y guarda solo esta fila.
  const guardar = async () => {
    const r = validarFila(campos, v);
    if (r.error) {
      setMalo(r.campo);
      document.querySelector(`[data-fila="${tabla}:${id}"] [name=${r.campo}]`)?.focus();
      return toast(r.error);
    }
    setMalo(null);
    setOcupado(true);
    try {
      await conFilas(sb.from(tabla).update(r.datos).eq(clave, id), clave);
      toast('Guardado.');
      alCambiar();
    } catch (err) {
      toast(traducirError(err));
    }
    setOcupado(false);
  };
  return { v, poner, malo, ocupado, guardar };
}

/** Fila editable: cuántos puntos da un producto. */
function FilaProducto({ p, alCambiar }) {
  const { v, poner, malo, ocupado, guardar } = useFila(
    'club_productos',
    CAMPOS_PRODUCTO,
    'codigo',
    p.codigo,
    { nombre: p.nombre, puntos_por_mil: String(p.puntos_por_mil), activo: p.activo },
    alCambiar
  );
  return (
    <tr data-prod={p.codigo} data-fila={`club_productos:${p.codigo}`}>
      <td>
        <input
          className="in"
          name="nombre"
          value={v.nombre}
          maxLength={60}
          aria-label="Nombre"
          aria-invalid={malo === 'nombre' ? 'true' : undefined}
          onChange={e => poner('nombre', e.target.value)}
        />
      </td>
      <td>{p.seccion === 'playa' ? 'Playa' : 'Mini-Mercado'}</td>
      <td>
        <input
          className="in corto"
          type="number"
          name="puntos_por_mil"
          value={v.puntos_por_mil}
          min={0}
          max={100}
          aria-label="Puntos por cada $1.000"
          aria-invalid={malo === 'puntos_por_mil' ? 'true' : undefined}
          onChange={e => poner('puntos_por_mil', e.target.value)}
        />
      </td>
      <td>
        <input
          type="checkbox"
          name="activo"
          checked={v.activo}
          aria-label="Activo"
          onChange={e => poner('activo', e.target.checked)}
        />
      </td>
      <td className="acc">
        <button
          type="button"
          className="btn s"
          data-guardar-prod
          disabled={ocupado}
          onClick={guardar}
        >
          {ocupado ? '…' : 'Guardar'}
        </button>
      </td>
    </tr>
  );
}

/** Fila editable: una opción de canje. */
function FilaCanje({ k, alCambiar }) {
  const { v, poner, malo, ocupado, guardar } = useFila(
    'club_canjes',
    CAMPOS_CANJE,
    'id',
    k.id,
    {
      nombre: k.nombre,
      puntos: String(k.puntos),
      porcentaje: String(k.porcentaje),
      condicion: k.condicion,
      activo: k.activo
    },
    alCambiar
  );
  // Marca el campo con error para los lectores de pantalla (y en rojo, con CSS).
  const inv = n => (malo === n ? 'true' : undefined);
  return (
    <tr data-canje={k.id} data-fila={`club_canjes:${k.id}`}>
      <td>
        <input
          className="in"
          name="nombre"
          value={v.nombre}
          maxLength={60}
          aria-label="Nombre"
          aria-invalid={inv('nombre')}
          onChange={e => poner('nombre', e.target.value)}
        />
      </td>
      <td>
        <input
          className="in corto"
          type="number"
          name="puntos"
          value={v.puntos}
          min={1}
          aria-label="Puntos"
          aria-invalid={inv('puntos')}
          onChange={e => poner('puntos', e.target.value)}
        />
      </td>
      <td>
        <input
          className="in corto"
          type="number"
          name="porcentaje"
          value={v.porcentaje}
          min={1}
          max={100}
          aria-label="Porcentaje"
          aria-invalid={inv('porcentaje')}
          onChange={e => poner('porcentaje', e.target.value)}
        />
      </td>
      <td>
        <input
          className="in"
          name="condicion"
          value={v.condicion}
          maxLength={200}
          aria-label="Condición"
          aria-invalid={inv('condicion')}
          onChange={e => poner('condicion', e.target.value)}
        />
      </td>
      <td>
        <input
          type="checkbox"
          name="activo"
          checked={v.activo}
          aria-label="Activo"
          onChange={e => poner('activo', e.target.checked)}
        />
      </td>
      <td className="acc">
        <button
          type="button"
          className="btn s"
          data-guardar-canje
          disabled={ocupado}
          onClick={guardar}
        >
          {ocupado ? '…' : 'Guardar'}
        </button>
      </td>
    </tr>
  );
}

/** Alta de un producto que suma puntos. */
function NuevoProducto({ cantidad, alCambiar }) {
  const toast = useToast();
  const [v, setV] = useState({ nombre: '', seccion: 'playa', puntos_por_mil: '1' });
  // Cambia un campo del formulario.
  const poner = (k, x) => setV(p => ({ ...p, [k]: x }));
  // Valida y agrega el producto.
  const enviar = async e => {
    e.preventDefault();
    const r = validarProductoNuevo(v, cantidad);
    if (r.error) return toast(r.error);
    const { error } = await sb.from('club_productos').insert(r.datos);
    if (error) return toast(traducirError(error));
    toast(`Producto "${r.datos.nombre}" agregado.`);
    setV({ nombre: '', seccion: 'playa', puntos_por_mil: '1' });
    alCambiar();
  };
  return (
    <form className="filtros" id="nuevoProd" style={{ marginTop: 10 }} noValidate onSubmit={enviar}>
      <label>
        Nuevo producto
        <input
          name="nombre"
          maxLength={60}
          placeholder="Ej.: GNC"
          value={v.nombre}
          onChange={e => poner('nombre', e.target.value)}
        />
      </label>
      <label>
        Sección
        <select name="seccion" value={v.seccion} onChange={e => poner('seccion', e.target.value)}>
          <option value="playa">Playa</option>
          <option value="mercado">Mini-Mercado</option>
        </select>
      </label>
      <label>
        Puntos c/ $1.000
        <input
          name="puntos_por_mil"
          type="number"
          min={0}
          max={100}
          value={v.puntos_por_mil}
          onChange={e => poner('puntos_por_mil', e.target.value)}
        />
      </label>
      <button className="btn" type="submit">
        + Agregar
      </button>
    </form>
  );
}

/** Alta de una opción de canje. */
function NuevoCanje({ cantidad, alCambiar }) {
  const toast = useToast();
  const [v, setV] = useState({ nombre: '', puntos: '1500', porcentaje: '15' });
  // Cambia un campo del formulario.
  const poner = (k, x) => setV(p => ({ ...p, [k]: x }));
  // Valida y agrega la opción de canje.
  const enviar = async e => {
    e.preventDefault();
    const r = validarCanjeNuevo(v, cantidad);
    if (r.error) return toast(r.error);
    const { error } = await sb.from('club_canjes').insert(r.datos);
    if (error) return toast(traducirError(error));
    toast(`Canje "${r.datos.nombre}" agregado.`);
    setV({ nombre: '', puntos: '1500', porcentaje: '15' });
    alCambiar();
  };
  return (
    <form
      className="filtros"
      id="nuevoCanje"
      style={{ marginTop: 10 }}
      noValidate
      onSubmit={enviar}
    >
      <label>
        Nuevo canje
        <input
          name="nombre"
          maxLength={60}
          placeholder="Ej.: Voucher 15% de descuento"
          value={v.nombre}
          onChange={e => poner('nombre', e.target.value)}
        />
      </label>
      <label>
        Puntos
        <input
          name="puntos"
          type="number"
          min={1}
          value={v.puntos}
          onChange={e => poner('puntos', e.target.value)}
        />
      </label>
      <label>
        % desc.
        <input
          name="porcentaje"
          type="number"
          min={1}
          max={100}
          value={v.porcentaje}
          onChange={e => poner('porcentaje', e.target.value)}
        />
      </label>
      <button className="btn" type="submit">
        + Agregar
      </button>
    </form>
  );
}
