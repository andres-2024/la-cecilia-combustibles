/*
 * CLUB: pestañas "Consumos" (lista con filtros) y "Control por persona" (qué hizo cada
 * integrante del personal). Las dos se muestran dentro de VistaClub.jsx.
 */
import { useRef } from 'react';
import { IconoBorrar, IconoOjo } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { verDia } from '../lib/club.js';
import {
  EMBED_SOCIO,
  LIMITE_CONSUMOS,
  ULTIMOS_CONSUMOS,
  faltaControl,
  hayFiltrosConsumo,
  nombreProducto,
  periodoValido,
  rangoInvertido,
  resumenConsumos,
  socioDe,
  totalesConsumos
} from '../lib/clubpanel.js';
import { ESTADO_CONSUMO } from '../lib/club.js';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';
import { ROLES, money, nf, slug } from '../lib/utils.js';
import { abrirArchivo, celdaAcc } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/* ---------- Consumos (filtros por fecha, estado y producto + historial) ---------- */
export function ConsumosClub({ productos, fil: F, setFil, version, alCambiar }) {
  const { esAdmin } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  const inv = rangoInvertido(F);
  const hay = hayFiltrosConsumo(F);
  // Cambia solo los filtros indicados.
  const cambiar = c => setFil({ ...F, ...c });
  // Arma la consulta agregando solo los filtros que estén elegidos.
  const carga = useCarga(async () => {
    let q = sb
      .from('club_consumos')
      .select(`*, ${EMBED_SOCIO}, cargo:profiles!club_consumos_cargado_por_fkey(nombre,rol)`, {
        count: 'exact'
      })
      .order('fecha', { ascending: false })
      .order('id', { ascending: false });
    if (F.estado) q = q.eq('estado', F.estado);
    if (F.producto) q = q.eq('producto', F.producto);
    if (!inv && F.desde) q = q.gte('fecha', F.desde);
    if (!inv && F.hasta) q = q.lte('fecha', F.hasta);
    const { data, error, count } = await q.limit(F.todo ? LIMITE_CONSUMOS : ULTIMOS_CONSUMOS);
    if (error) throw error;
    return { filas: data, total: count ?? data.length };
  }, [F.desde, F.hasta, F.estado, F.producto, F.todo, version]);
  const d = carga.data;

  // Anula un consumo: la base quita los puntos que el socio todavía no usó.
  const anular = async c => {
    const motivo = await confirmar({
      titulo: '¿Anular este consumo?',
      texto: 'Se quitarán los puntos que el socio todavía no usó.',
      aceptar: 'Sí, anular',
      tono: 'peligro',
      motivo: { etiqueta: 'Motivo' }
    });
    if (motivo === null) return;
    const { data, error } = await sb.rpc('club_anular_consumo', {
      p_id: c.id,
      p_nota: motivo || null
    });
    if (error) return toast(traducirError(error));
    toast(`Consumo anulado. Se quitaron ${nf(data.puntos_quitados)} puntos.`);
    alCambiar();
  };
  const filas = (d?.filas || []).map(c => {
    const s = socioDe(c);
    return {
      key: c.id,
      celdas: [
        verDia(c.fecha),
        <>
          {s.nombre}
          <br />
          <span className="muted cod">{s.numero}</span>
        </>,
        nombreProducto(productos, c.producto),
        c.ticket && <span className="cod">{c.ticket}</span>,
        money(c.monto),
        nf(c.puntos),
        <>
          <span className={`st ${slug(c.estado)}`}>{ESTADO_CONSUMO[c.estado]}</span>
          {c.nota && (
            <>
              <br />
              <span className="muted">{c.nota}</span>
            </>
          )}
        </>,
        c.origen === 'cliente' ? (
          <span className="muted">El cliente (ticket)</span>
        ) : (
          <>
            {c.cargo?.nombre || '—'}
            <br />
            <span className="muted">{ROLES[c.cargo?.rol] || ''}</span>
          </>
        ),
        celdaAcc(
          <div className="icos" style={{ margin: 0 }}>
            {c.archivo_path && (
              <button
                type="button"
                className="ico"
                data-ver-ticket={c.archivo_path}
                data-tip="Ver foto del ticket"
                aria-label="Ver foto del ticket"
                onClick={() => abrirArchivo('club-tickets', c.archivo_path, toast)}
              >
                <IconoOjo />
              </button>
            )}
            {esAdmin && c.estado === 'acreditado' && (
              <button
                type="button"
                className="ico peligro"
                data-anular-consumo={c.id}
                data-tip="Anular consumo y quitar sus puntos"
                aria-label="Anular consumo"
                onClick={() => anular(c)}
              >
                <IconoBorrar />
              </button>
            )}
          </div>
        )
      ]
    };
  });
  const tot = d ? totalesConsumos(d.filas) : null;
  return (
    <>
      <div className="toolbar" style={{ marginBottom: 8 }}>
        <span />
        <button
          type="button"
          className={`btn${F.todo ? ' p' : ''}`}
          id="ccHist"
          aria-pressed={F.todo}
          onClick={() => cambiar({ todo: !F.todo })}
        >
          {F.todo ? `Ver solo los últimos ${ULTIMOS_CONSUMOS}` : 'Ver historial completo'}
        </button>
      </div>
      <form
        className="filtros"
        id="ccFil"
        role="search"
        aria-label="Filtrar consumos"
        onSubmit={e => e.preventDefault()}
      >
        <label>
          Desde
          <input
            type="date"
            name="desde"
            value={F.desde}
            onChange={e => cambiar({ desde: e.target.value })}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            name="hasta"
            value={F.hasta}
            onChange={e => cambiar({ hasta: e.target.value })}
          />
        </label>
        <label>
          Estado
          <select
            name="estado"
            value={F.estado}
            onChange={e => cambiar({ estado: e.target.value })}
          >
            <option value="">Todos</option>
            {Object.entries(ESTADO_CONSUMO).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Producto
          <select
            name="producto"
            value={F.producto}
            onChange={e => cambiar({ producto: e.target.value })}
          >
            <option value="">Todos</option>
            {productos.map(p => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        {hay && (
          <button
            type="button"
            className="btn"
            id="ccLimpiar"
            onClick={() => cambiar({ desde: '', hasta: '', estado: '', producto: '' })}
          >
            Limpiar filtros
          </button>
        )}
      </form>
      {inv && (
        <p className="note">
          La fecha "Desde" es posterior a "Hasta": se muestran los consumos sin filtrar por fecha.
        </p>
      )}
      <EstadoVista {...carga} />
      {d && (
        <>
          <p className="muted" id="ccRes" style={{ margin: '0 0 10px' }}>
            {resumenConsumos(F, d.total, d.filas.length)} · En pantalla: {money(tot.monto)} y{' '}
            {nf(tot.puntos)} puntos acreditados.
          </p>
          <Tabla
            cabeceras={[
              'Fecha',
              'Socio',
              'Producto',
              'Ticket',
              'Monto',
              'Puntos',
              'Estado',
              'Cargó',
              ''
            ]}
            filas={filas}
            vacio={
              hay ? 'No hay consumos que coincidan con los filtros.' : 'Todavía no hay consumos.'
            }
          />
        </>
      )}
    </>
  );
}

/* ---------- Control por persona (encargado y super admin) ---------- */
export function ControlClub({ periodo, setPeriodo, version }) {
  const toast = useToast();
  // Solo se consulta con un período válido; si se escribe uno inválido se avisa y se conserva el último bueno.
  const valido = useRef(periodo);
  if (periodoValido(periodo)) valido.current = periodo;
  // P = último período válido { desde, hasta }.
  const P = valido.current;
  // Totales por persona y señales para revisar.
  const carga = useCarga(async () => {
    const [r, a] = await Promise.all([
      sb.rpc('control_personal', { p_desde: P.desde, p_hasta: P.hasta }),
      sb.rpc('control_alertas', { p_desde: P.desde, p_hasta: P.hasta })
    ]);
    const e = r.error || a.error;
    if (e) {
      if (faltaControl(e)) return { falta: true };
      throw e;
    }
    return { personas: r.data, alertas: a.data };
  }, [P.desde, P.hasta, version]);
  const d = carga.data;
  // Cambia una fecha del período y avisa si quedaron al revés.
  const cambiar = e => {
    const nuevo = { ...periodo, [e.target.name]: e.target.value };
    setPeriodo(nuevo);
    if (!periodoValido(nuevo)) toast('Revisa las fechas: "Desde" debe ser anterior a "Hasta".');
  };
  if (d?.falta)
    return (
      <p className="note">
        Para activar el control por persona, ejecuta <b>supabase/07_vendedor.sql</b> en el SQL
        Editor de Supabase (ver README).
      </p>
    );
  const hoy = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires'
  });
  const filas = (d?.personas || []).map((p, i) => ({
    key: p.user_id ?? i,
    celdas: [
      <>
        {p.nombre || '—'}
        <br />
        <span className="muted">{ROLES[p.rol] || p.rol}</span>
      </>,
      nf(p.consumos),
      money(p.monto),
      <b>{nf(p.puntos)}</b>,
      nf(p.socios),
      p.anulados ? <span className="neg">{nf(p.anulados)}</span> : '0',
      p.vouchers ? `${nf(p.vouchers)} (suman ${nf(p.descuento_total)}%)` : '0',
      nf(p.pedidos),
      nf(p.precios_pedidos)
    ]
  }));
  return (
    <>
      <form className="filtros" id="ctlF" onSubmit={e => e.preventDefault()}>
        <label>
          Desde
          <input type="date" name="desde" value={periodo.desde} max={hoy} onChange={cambiar} />
        </label>
        <label>
          Hasta
          <input type="date" name="hasta" value={periodo.hasta} max={hoy} onChange={cambiar} />
        </label>
      </form>
      <p className="muted">
        Qué hizo cada integrante del personal en el período: puntos cargados, vouchers aplicados,
        pedidos actualizados y precios pedidos. Sirve para detectar cargas o descuentos fuera de lo
        normal.
      </p>
      <EstadoVista {...carga} />
      {d && (
        <>
          {d.alertas.length ? (
            <div className="alerta-ctl" role="note">
              <b>⚠️ {d.alertas.length} señal(es) para revisar</b>
              <ul>
                {d.alertas.map((x, i) => (
                  <li key={i}>
                    <b>{x.tipo}:</b> {x.persona} cargó {x.cargas} consumo(s) a {x.socio_nombre} (
                    {x.socio || 'sin N°'}) el {verDia(x.fecha)} · {money(x.monto)} · {nf(x.puntos)}{' '}
                    puntos
                  </li>
                ))}
              </ul>
              <small>
                No significa que haya un error: revísalo en <b>Consumos</b> y, si corresponde, un
                super admin puede anularlo.
              </small>
            </div>
          ) : (
            <div className="ok">✓ Sin señales para revisar en el período.</div>
          )}
          <Tabla
            cabeceras={[
              'Persona',
              'Consumos cargados',
              'Monto',
              'Puntos',
              'Socios distintos',
              'Anulados',
              'Vouchers aplicados',
              'Pedidos actualizados',
              'Precios pedidos'
            ]}
            filas={filas}
            vacio="No hay personal con movimientos en el período."
          />
          <p className="muted" style={{ fontSize: 13 }}>
            "Pedidos actualizados" cuenta el último cambio de estado de cada pedido.
          </p>
        </>
      )}
    </>
  );
}
