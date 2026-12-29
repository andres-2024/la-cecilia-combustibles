/*
 * PRECIOS. Tres pestañas, cada una en su componente:
 *   Revisar      detecta precios faltantes o raros y permite corregirlos
 *   Solicitudes  pedidos de cambio: aprobar, rechazar o cancelar
 *   Historial    todos los cambios realizados
 * El vendedor y el encargado PIDEN el cambio; el super admin lo aplica directamente.
 */
import { useState } from 'react';
import Campo from '../componentes/Campo.jsx';
import Aviso from '../componentes/Aviso.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { IconoAprobar, IconoRechazar } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { variacion } from '../lib/panel.js';
import {
  EST_SOL,
  FILTROS_SOL,
  MOTIVOS,
  SUBS,
  accionesSolicitud,
  alertasPrecio,
  filtrarPrecios,
  motivoInicial,
  nombreSeccion,
  notaCambio,
  reglasSolicitud
} from '../lib/precios.js';
import { sb } from '../lib/supabase.js';
import { fecha, money } from '../lib/utils.js';
import CambioPrecio from './CambioPrecio.jsx';
import { celdaAcc } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/** Variación porcentual: se marca en rojo si es de 50 % o más. */
function Variacion({ antes, despues }) {
  const v = variacion(antes, despues);
  if (v == null) return null;
  return (
    <span className={Math.abs(v) >= 50 ? 'neg' : 'muted'}>
      {v > 0 ? '+' : ''}
      {v.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%
    </span>
  );
}

// ¿El error se debe a que falta ejecutar 07_vendedor.sql?
const sinMigracion = e => /precio_|schema cache|does not exist/i.test(e?.message || '');

/** Precios: revisar (alertas y pedidos de cambio), solicitudes e historial. Los permisos reales los valida la base (07_vendedor.sql). */
export default function VistaPrecios({ sub: subMenu }) {
  // La parte la elige el menú lateral; sin menú, se usan las pestañas propias.
  const [subPropio, setSub] = useState('revisar');
  const sub = subMenu || subPropio;
  const [version, setVersion] = useState(0);
  // Sumar 1 a "version" hace que todas las consultas que dependen de ella se repitan.
  const recargar = () => setVersion(v => v + 1);
  // Productos, solicitudes pendientes y cambios de los últimos 7 días, todo a la vez.
  const carga = useCarga(async () => {
    const [p, s, h] = await Promise.all([
      sb
        .from('productos')
        .select('id,nombre,categoria,seccion,precio,emoji,activo')
        .order('nombre'),
      sb.from('precio_solicitudes').select('id,producto_id').eq('estado', 'pendiente'),
      sb
        .from('precio_historial')
        .select('producto_id,created_at')
        .gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString())
    ]);
    if (sinMigracion(s.error)) return { falta: true };
    const err = p.error || s.error || h.error;
    if (err) throw err;
    return {
      productos: p.data,
      nPend: s.data.length,
      pendientes: Object.fromEntries(s.data.map(x => [x.producto_id, x.id])),
      cambios: Object.fromEntries(h.data.map(x => [x.producto_id, x.created_at]))
    };
  }, [version]);

  if (carga.data?.falta)
    return (
      <>
        <h2 style={{ marginTop: 0 }}>Precios</h2>
        <p className="note">
          Para activar esta sección, ejecuta <b>supabase/07_vendedor.sql</b> en el SQL Editor de
          Supabase (ver README).
        </p>
      </>
    );
  const d = carga.data;
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>Precios</h2>
      </div>
      {!subMenu && (
        <div className="tabs sub-tabs" role="toolbar" aria-label="Secciones de precios">
          {SUBS.map(([id, t]) => (
            <button
              type="button"
              key={id}
              data-psub={id}
              aria-pressed={sub === id}
              onClick={() => setSub(id)}
            >
              {t}
              {id === 'solicitudes' && d?.nPend ? (
                <>
                  {' '}
                  <span className="badge">{d.nPend}</span>
                </>
              ) : null}
            </button>
          ))}
        </div>
      )}
      <EstadoVista {...carga} />
      <div id="preBox">
        {d && sub === 'revisar' && <Revisar datos={d} alCambiar={recargar} />}
        {d && sub === 'solicitudes' && <Solicitudes version={version} alCambiar={recargar} />}
        {d && sub === 'historial' && <Historial version={version} />}
      </div>
    </>
  );
}

/* ---------- Revisar precios ---------- */
function Revisar({ datos, alCambiar }) {
  const { esAdmin } = usePanel();
  const [q, setQ] = useState('');
  const [solo, setSolo] = useState(false);
  const [sol, setSol] = useState(null); // { producto, alertas } mientras la ventana está abierta
  const alertas = alertasPrecio(datos.productos);
  const nAl = Object.keys(alertas).length;
  const lista = filtrarPrecios(datos.productos, alertas, { q, solo });
  const filas = lista.map(p => {
    const al = alertas[p.id] || [];
    const pend = datos.pendientes[p.id];
    const reciente = datos.cambios[p.id];
    // Abre la ventana para cambiar (o pedir cambiar) este precio.
    const abrir = () => setSol({ producto: p, alertas: al });
    return {
      key: p.id,
      celdas: [
        p.emoji,
        <>
          <b>{p.nombre}</b>
          {p.activo === false && (
            <>
              <br />
              <span className="muted">Oculto en el sitio</span>
            </>
          )}
        </>,
        <>
          {nombreSeccion(p.seccion)}
          <br />
          <span className="muted">{p.categoria}</span>
        </>,
        <>
          <b>{money(p.precio)}</b>
          {reciente && (
            <>
              <br />
              <span className="muted">Cambió esta semana</span>
            </>
          )}
        </>,
        al.length ? (
          al.map(([g, t], i) => (
            <span className={`pre-al ${g}`} key={i}>
              {t}
            </span>
          ))
        ) : (
          <span className="muted">—</span>
        ),
        // El super admin cambia el precio directo, aunque haya una solicitud pendiente.
        celdaAcc(
          esAdmin ? (
            <>
              {pend && (
                <>
                  <span className="st pendiente">Solicitud pendiente</span>{' '}
                </>
              )}
              <button
                type="button"
                className={`btn s${al.length || pend ? ' p' : ''}`}
                data-pedir={p.id}
                onClick={abrir}
              >
                Cambiar precio
              </button>
            </>
          ) : pend ? (
            <span className="st pendiente">Solicitud pendiente</span>
          ) : (
            <button
              type="button"
              className={`btn s${al.length ? ' p' : ''}`}
              data-pedir={p.id}
              onClick={abrir}
            >
              Pedir cambio
            </button>
          )
        )
      ]
    };
  });
  return (
    <>
      {nAl ? (
        <div className="alerta-ctl" role="note">
          <b>⚠️ {nAl} producto(s) con precio faltante o sospechoso.</b>
          <small>
            Revísalos y, si hay un error, pide la corrección: la aprueba un encargado o un super
            admin.
          </small>
        </div>
      ) : (
        <div className="ok">✓ No detectamos precios faltantes ni sospechosos.</div>
      )}
      <form className="filtros" id="preF" role="search" onSubmit={e => e.preventDefault()}>
        <label className="ancho">
          Buscar producto
          <input
            type="search"
            name="q"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Nombre o categoría"
            autoComplete="off"
          />
        </label>
        <label className="pre-solo">
          <input
            type="checkbox"
            name="solo"
            checked={solo}
            onChange={e => setSolo(e.target.checked)}
          />{' '}
          Solo con alertas
        </label>
      </form>
      <p className="muted" style={{ margin: '0 0 10px' }}>
        {lista.length} producto(s).{' '}
        {esAdmin
          ? 'Como super admin, tus cambios se aplican al instante (te pedimos confirmación) y quedan guardados en el historial.'
          : 'Si ves un precio mal, toca «Pedir cambio».'}
      </p>
      <Tabla
        cabeceras={['', 'Producto', 'Sección / categoría', 'Precio', 'Revisión', '']}
        filas={filas}
        vacio={solo ? 'No hay productos con alertas.' : 'No hay productos que coincidan.'}
      />
      <Dialogo
        abierto={!!sol}
        onCerrar={() => setSol(null)}
        id="solD"
        aria-labelledby="solT"
        enfocar="[name=precio]"
      >
        {sol && (
          <FormSolicitud
            p={sol.producto}
            alertas={sol.alertas}
            pendiente={datos.pendientes[sol.producto.id]}
            cerrar={() => setSol(null)}
            alGuardar={alCambiar}
          />
        )}
      </Dialogo>
    </>
  );
}

/** Pedir un cambio de precio (o hacerlo directo, si es super admin). */
function FormSolicitud({ p, alertas, pendiente, cerrar, alGuardar }) {
  const { esAdmin, esStaff } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  // Datos de la solicitud. n = precio nuevo · v = variación en %.
  const f = useFormulario({ precio: '', motivo: motivoInicial(p, alertas), detalle: '' });
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const n = Number(f.v.precio);
  const v = variacion(p.precio, n);

  // Super admin: cambia el precio al instante. Los demás: envían una solicitud.
  const enviar = async e => {
    e.preventDefault();
    setMsg(null);
    if (!f.validar(reglasSolicitud(f.v, p.precio))) return;
    const detalle = f.v.detalle.trim();
    if (esAdmin) {
      // cambio directo, con confirmación
      if (
        !(await confirmar({
          titulo: '¿Cambiar el precio?',
          detalle: <CambioPrecio nombre={p.nombre} antes={p.precio} despues={n} />,
          texto: 'Se aplica al instante en el sitio y queda guardado en el historial.',
          aceptar: 'Sí, cambiar precio'
        }))
      )
        return;
      setEnviando(true);
      const { error } = await sb.rpc('precio_cambiar', {
        p_producto: Number(p.id),
        p_precio: n,
        p_nota: notaCambio(f.v.motivo, detalle)
      });
      setEnviando(false);
      if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
      cerrar();
      toast(`Precio actualizado: ${p.nombre} a ${money(n)}.`);
      return alGuardar();
    }
    setEnviando(true);
    const { error } = await sb.rpc('precio_solicitar', {
      p_producto: Number(p.id),
      p_precio: n,
      p_motivo: f.v.motivo,
      p_detalle: detalle || null
    });
    setEnviando(false);
    if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
    cerrar();
    toast(
      esStaff
        ? 'Solicitud enviada. Debe aprobarla otra persona (encargado o super admin).'
        : 'Solicitud enviada. Un encargado o super admin la revisará.'
    );
    alGuardar();
  };

  return (
    <>
      <CabeceraDialogo id="solT">
        {esAdmin ? 'Cambiar precio' : 'Pedir cambio de precio'}
      </CabeceraDialogo>
      <form className="f" id="solF" noValidate onSubmit={enviar} data-id={p.id}>
        <div className="sol-prod">
          <span aria-hidden="true">{p.emoji}</span>
          <div>
            <b>{p.nombre}</b>
            <small>
              {p.categoria} · precio actual <b>{money(p.precio)}</b>
            </small>
          </div>
        </div>
        {alertas.length > 0 && (
          <p className="note" style={{ margin: 0 }}>
            {alertas.map(a => a[1]).join(' · ')}
          </p>
        )}
        {esAdmin && pendiente && (
          <p className="note" style={{ margin: 0 }}>
            Hay una solicitud pendiente para este producto: se resolverá sola con este cambio.
          </p>
        )}
        <Campo
          f={f}
          nombre="precio"
          etiqueta="Precio nuevo ($)"
          type="number"
          min="1"
          step="0.01"
          inputMode="decimal"
        />
        <div id="solVar" className="estimado" aria-live="polite">
          {n > 0 &&
            (v == null ? (
              <>
                Nuevo precio: <b>{money(n)}</b>
              </>
            ) : (
              <>
                {money(p.precio)} → <b>{money(n)}</b> (<Variacion antes={p.precio} despues={n} />)
                {Math.abs(v) >= 50 && (
                  <>
                    {' '}
                    · <b>Es un cambio grande: revisa que esté bien escrito.</b>
                  </>
                )}
              </>
            ))}
        </div>
        <Campo f={f} nombre="motivo" etiqueta="Motivo" tipo="select">
          {Object.entries(MOTIVOS).map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </Campo>
        <Campo
          f={f}
          nombre="detalle"
          tipo="textarea"
          rows={3}
          maxLength={300}
          etiqueta={
            <>
              Detalle{' '}
              <span className="muted">(opcional; obligatorio si elegiste «Otro motivo»)</span>
            </>
          }
          placeholder="Ej.: lista nueva del proveedor del 20/11, cartel de la góndola con otro precio…"
        />
        <div id="solMsg" role="status">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <div className="row">
          <button className="btn p" type="submit" disabled={enviando}>
            {enviando
              ? esAdmin
                ? 'Guardando…'
                : 'Enviando…'
              : esAdmin
                ? 'Guardar precio'
                : 'Enviar solicitud'}
          </button>
          <button className="btn" type="button" data-close>
            Cancelar
          </button>
        </div>
        <small className="muted">
          {esAdmin
            ? 'Como super admin, el cambio se aplica al instante y queda guardado en el historial con el motivo.'
            : 'La solicitud la revisa un encargado o un super admin. El precio cambia recién cuando la aprueban.'}
        </small>
      </form>
    </>
  );
}

/* ---------- Solicitudes ---------- */
function Solicitudes({ version, alCambiar }) {
  const { user, esAdmin, esStaff } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [estado, setEstado] = useState('pendiente');
  const [ocupado, setOcupado] = useState(null);
  // Últimas 100 solicitudes, con el producto, quién la pidió y quién la resolvió.
  const carga = useCarga(async () => {
    let q = sb
      .from('precio_solicitudes')
      .select(
        '*, productos(nombre,emoji,precio), pide:profiles!precio_solicitudes_solicitado_por_fkey(nombre), resuelve:profiles!precio_solicitudes_resuelto_por_fkey(nombre)'
      )
      .order('created_at', { ascending: false })
      .limit(100);
    if (estado) q = q.eq('estado', estado);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }, [version, estado]);
  // Nombre de la persona, o "Tú" si es quien está usando el panel.
  const nombre = (pr, uid) => (uid === user.id ? 'Tú' : pr?.nombre || 'Otro integrante');

  // Pasos comunes de aprobar, rechazar y cancelar: llamar a la base, avisar y recargar.
  const ejecutar = async (s, rpc, args, ok) => {
    setOcupado(s.id);
    const { error } = await sb.rpc(rpc, args);
    setOcupado(null);
    if (error) return toast(traducirError(error));
    toast(ok);
    alCambiar();
  };
  // Aprueba la solicitud: el precio cambia en el sitio.
  const aprobar = async s => {
    if (
      !(await confirmar({
        titulo: '¿Aprobar el cambio de precio?',
        detalle: (
          <CambioPrecio
            nombre={s.productos?.nombre || 'Producto'}
            antes={s.precio_actual}
            despues={s.precio_nuevo}
          />
        ),
        texto: 'El precio se actualiza en el sitio al instante.',
        aceptar: 'Sí, aprobar'
      }))
    )
      return;
    ejecutar(
      s,
      'precio_resolver',
      { p_id: s.id, p_aprobar: true, p_nota: null },
      `Precio actualizado: ${s.productos?.nombre} a ${money(s.precio_nuevo)}.`
    );
  };
  // Rechaza la solicitud (el motivo es obligatorio).
  const rechazar = async s => {
    const motivo = await confirmar({
      titulo: '¿Rechazar la solicitud?',
      aceptar: 'Rechazar',
      tono: 'peligro',
      motivo: {
        etiqueta: 'Motivo del rechazo (lo verá quien lo pidió)',
        requerido: true,
        placeholder: 'Ej.: el precio ya está actualizado'
      }
    });
    if (motivo === null) return;
    ejecutar(
      s,
      'precio_resolver',
      { p_id: s.id, p_aprobar: false, p_nota: motivo },
      'Solicitud rechazada.'
    );
  };
  // Cancela una solicitud propia.
  const cancelar = async s => {
    if (
      !(await confirmar({
        titulo: '¿Cancelar tu solicitud?',
        texto: 'La solicitud de cambio de precio deja de estar pendiente.',
        aceptar: 'Sí, cancelar solicitud',
        cancelar: 'Volver',
        tono: 'peligro'
      }))
    )
      return;
    ejecutar(s, 'precio_cancelar', { p_id: s.id }, 'Solicitud cancelada.');
  };

  const filas = (carga.data || []).map(s => {
    const [cls, txt] = EST_SOL[s.estado] || ['', s.estado];
    const acc = accionesSolicitud(s, { esStaff, esAdmin, userId: user.id });
    const desfasado =
      s.estado === 'pendiente' &&
      s.productos &&
      Number(s.productos.precio) !== Number(s.precio_actual);
    return {
      key: s.id,
      celdas: [
        fecha(s.created_at),
        <>
          {s.productos?.emoji || ''} {s.productos?.nombre || 'Producto no disponible'}
        </>,
        <>
          {money(s.precio_actual)} → <b>{money(s.precio_nuevo)}</b>
          <br />
          <Variacion antes={s.precio_actual} despues={s.precio_nuevo} />
          {desfasado && (
            <>
              <br />
              <span className="neg">El precio ya cambió (ahora {money(s.productos.precio)})</span>
            </>
          )}
        </>,
        <>
          {MOTIVOS[s.motivo] || s.motivo}
          {s.detalle && (
            <>
              <br />
              <span className="muted">{s.detalle}</span>
            </>
          )}
        </>,
        nombre(s.pide, s.solicitado_por),
        <>
          <span className={`st ${cls}`}>{txt}</span>
          {s.resuelto_at && s.estado !== 'cancelada' && (
            <>
              <br />
              <span className="muted">
                {nombre(s.resuelve, s.resuelto_por)} · {fecha(s.resuelto_at)}
              </span>
            </>
          )}
          {s.nota && (
            <>
              <br />
              <span className="muted">{s.nota}</span>
            </>
          )}
        </>,
        celdaAcc(
          s.estado !== 'pendiente' ? null : (
            <div className="icos" style={{ margin: 0 }}>
              {acc.resolver && (
                <>
                  <button
                    type="button"
                    className="ico ok"
                    data-sol-ok={s.id}
                    data-tip={`Aprobar: el precio pasa a ${money(s.precio_nuevo)}`}
                    aria-label="Aprobar solicitud"
                    disabled={ocupado === s.id}
                    onClick={() => aprobar(s)}
                  >
                    <IconoAprobar />
                  </button>
                  <button
                    type="button"
                    className="ico peligro"
                    data-sol-no={s.id}
                    data-tip="Rechazar solicitud"
                    aria-label="Rechazar solicitud"
                    disabled={ocupado === s.id}
                    onClick={() => rechazar(s)}
                  >
                    <IconoRechazar />
                  </button>
                </>
              )}
              {acc.cancelar && (
                <button
                  type="button"
                  className="btn s"
                  data-sol-cancelar={s.id}
                  disabled={ocupado === s.id}
                  onClick={() => cancelar(s)}
                >
                  Cancelar
                </button>
              )}
              {acc.aviso && <span className="muted">Debe aprobarla otra persona</span>}
            </div>
          )
        )
      ]
    };
  });
  return (
    <>
      <form className="filtros" id="solFil" onSubmit={e => e.preventDefault()}>
        <label>
          Mostrar
          <select name="estado" value={estado} onChange={e => setEstado(e.target.value)}>
            {FILTROS_SOL.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </form>
      <p className="muted">
        {esAdmin
          ? 'Aprueba o rechaza los pedidos de cambio (también los tuyos). Para cambiar un precio sin solicitud, usa «Cambiar precio» en Revisar precios.'
          : esStaff
            ? 'Aprueba o rechaza los pedidos de cambio. No puedes resolver los tuyos: debe hacerlo otra persona.'
            : 'Tus pedidos y los del resto del personal. Puedes cancelar los tuyos mientras estén pendientes.'}
      </p>
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && (
        <Tabla
          cabeceras={['Fecha', 'Producto', 'Cambio', 'Motivo', 'Pidió', 'Estado', '']}
          filas={filas}
          vacio={
            estado === 'pendiente' ? 'No hay solicitudes pendientes. ✓' : 'No hay solicitudes.'
          }
        />
      )}
    </>
  );
}

/* ---------- Historial ---------- */
function Historial({ version }) {
  const { user } = usePanel();
  // Últimos 100 cambios de precio.
  const carga = useCarga(async () => {
    const { data, error } = await sb
      .from('precio_historial')
      .select(
        '*, productos(nombre,emoji), quien:profiles!precio_historial_cambiado_por_fkey(nombre)'
      )
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return data;
  }, [version]);
  const filas = (carga.data || []).map(h => ({
    key: h.id ?? h.created_at,
    celdas: [
      fecha(h.created_at),
      <>
        {h.productos?.emoji || ''} {h.productos?.nombre || '—'}
      </>,
      money(h.anterior),
      <b>{money(h.nuevo)}</b>,
      <Variacion antes={h.anterior} despues={h.nuevo} />,
      h.cambiado_por === user.id
        ? 'Tú'
        : h.quien?.nombre || (h.cambiado_por ? 'Otro integrante' : '—'),
      h.solicitud_id ? (
        `Solicitud N° ${h.solicitud_id}`
      ) : (
        <>
          Cambio directo
          {h.nota && (
            <>
              <br />
              <span className="muted">{h.nota}</span>
            </>
          )}
        </>
      )
    ]
  }));
  return (
    <>
      <p className="muted">
        Últimos 100 cambios de precio. Los cambios directos los hace el super admin (desde aquí o
        desde <b>Productos</b>) y no necesitan aprobación.
      </p>
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && (
        <Tabla
          cabeceras={['Fecha', 'Producto', 'Anterior', 'Nuevo', 'Variación', 'Quién', 'Origen']}
          filas={filas}
          vacio="Todavía no hay cambios de precio registrados."
        />
      )}
    </>
  );
}
