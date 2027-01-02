/*
 * LA CECILIA CLUB EN EL PANEL. Esta vista tiene las pestañas y estos componentes:
 *   Cargar    suma un consumo a un socio      Tickets  revisa los tickets de los clientes
 *   Voucher   valida y aplica un descuento    Socios   busca socios
 * Consumos y Control están en ClubConsumos.jsx; las Reglas, en ClubReglas.jsx.
 * Los datos de cada pestaña (socio, voucher, filtros) se guardan acá arriba para que no se
 * pierdan al pasar de una a otra.
 */
import { useRef, useState } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import { valorVoucher } from '../lib/compras.js';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import { IconoAprobar, IconoOjo, IconoRechazar, IconoSumar } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFotos } from '../hooks/useFotos.js';
import { useFormulario } from '../hooks/useFormulario.js';
import { diaAR, hoyAR, sumarDias, verDia } from '../lib/club.js';
import {
  EMBED_SOCIO,
  ETIQUETA_VOUCHER,
  V_TIPO,
  faltaClub,
  filtrosConsumoVacios,
  nombreProducto,
  periodoControl,
  puntosEstimados,
  reglasConsumo,
  socioDe,
  subValida,
  subsVisibles
} from '../lib/clubpanel.js';
import { traducirError } from '../lib/errores.js';
import { TIPOS_VEH } from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';
import { fecha, inicialDe, money, nf, verCel } from '../lib/utils.js';
import { ConsumosClub, ControlClub } from './ClubConsumos.jsx';
import ReglasClub from './ClubReglas.jsx';
import { ConFoto, abrirArchivo, celdaAcc } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/**
 * La Cecilia Club (panel): cargar consumo, validar voucher, tickets a revisar, socios, consumos,
 * control por persona y reglas. Los permisos reales los valida la base de datos en cada función.
 * La parte que se ve la elige el menú lateral (prop "sub"); "irSub" cambia de parte desde
 * adentro (ej.: elegir un socio lleva a «Cargar puntos»). Sin esas props, usa pestañas propias.
 */
export default function VistaClub({ sub: subMenu, irSub }) {
  const { puede, esStaff } = usePanel();
  const [subPropio, setSub] = useState('cargar');
  const sub = subMenu || subPropio;
  const [version, setVersion] = useState(0);
  const [socio, setSocio] = useState(null); // socio elegido para cargarle un consumo
  const [voucher, setVoucher] = useState(null); // último voucher consultado
  const [fil, setFil] = useState(filtrosConsumoVacios);
  const [periodo, setPeriodo] = useState(() => periodoControl(hoyAR()));
  // Sumar 1 a "version" hace que todas las consultas que dependen de ella se repitan.
  const recargar = () => setVersion(v => v + 1);

  // Reglas, productos, canjes y cantidad de tickets pendientes.
  const carga = useCarga(async () => {
    try {
      const [c, p, k] = await Promise.all([
        sb.from('club_config').select('*').eq('id', 1).maybeSingle(),
        sb.from('club_productos').select('*').order('orden'),
        sb.from('club_canjes').select('*').order('puntos')
      ]);
      const err = c.error || p.error || k.error;
      if (err) throw err;
      const pend = esStaff
        ? await sb
            .from('club_consumos')
            .select('id', { count: 'exact', head: true })
            .eq('estado', 'pendiente')
        : {};
      return { cfg: c.data, productos: p.data, canjes: k.data, pendientes: pend.count || 0 };
    } catch (e) {
      if (faltaClub(e)) return { falta: true };
      throw e;
    }
  }, [version]);

  const d = carga.data;
  if (d?.falta)
    return (
      <>
        <h2 style={{ marginTop: 0 }}>La Cecilia Club</h2>
        <p className="note">
          Para activar el club, ejecuta <b>supabase/04_club.sql</b> en el SQL Editor de Supabase
          (ver README).
        </p>
      </>
    );
  const actual = subValida(puede, sub);
  // Cambia de pestaña.
  const ir = id => (irSub ? irSub(id) : setSub(id));
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>La Cecilia Club</h2>
      </div>
      {!subMenu && (
        <div className="tabs sub-tabs" role="toolbar" aria-label="Secciones del club">
          {subsVisibles(puede).map(([id, t]) => (
            <button
              type="button"
              key={id}
              data-csub={id}
              aria-pressed={actual === id}
              onClick={() => ir(id)}
            >
              {t}
              {id === 'tickets' && d?.pendientes ? (
                <>
                  {' '}
                  <span className="badge">{d.pendientes}</span>
                </>
              ) : null}
            </button>
          ))}
        </div>
      )}
      <EstadoVista {...carga} />
      <div id="clubAdm">
        {d && actual === 'cargar' && (
          <Cargar cfg={d.cfg} productos={d.productos} socio={socio} setSocio={setSocio} />
        )}
        {d && actual === 'voucher' && <Voucher voucher={voucher} setVoucher={setVoucher} />}
        {d && actual === 'tickets' && (
          <Tickets productos={d.productos} version={version} alCambiar={recargar} />
        )}
        {d && actual === 'socios' && (
          <Socios
            alElegir={s => {
              setSocio(s);
              ir('cargar');
            }}
          />
        )}
        {d && actual === 'consumos' && (
          <ConsumosClub
            productos={d.productos}
            fil={fil}
            setFil={setFil}
            version={version}
            alCambiar={recargar}
          />
        )}
        {d && actual === 'control' && (
          <ControlClub periodo={periodo} setPeriodo={setPeriodo} version={version} />
        )}
        {d && actual === 'reglas' && (
          <ReglasClub cfg={d.cfg} productos={d.productos} canjes={d.canjes} alCambiar={recargar} />
        )}
      </div>
    </>
  );
}

/* ---------- Cargar consumo ---------- */
function TarjetaSocio({ s, alCambiar }) {
  const { fotos } = useFotos([s.user_id]);
  return (
    <div className="socio-card">
      <Avatar foto={fotos[s.user_id]} inicial={inicialDe(s.nombre)} />
      <div>
        <b>{s.nombre || s.email || '—'}</b>
        <small>
          <span className="cod">{s.numero}</span> · DNI {s.dni}
          {s.email ? ' · ' + s.email : ''}
        </small>
      </div>
      <div className="socio-saldo">
        <b>{nf(s.saldo)}</b>
        <small>puntos</small>
      </div>
      <button
        type="button"
        className="ico"
        id="cambiarSocio"
        data-tip="Cambiar socio"
        aria-label="Cambiar socio"
        onClick={alCambiar}
      >
        <IconoRechazar />
      </button>
    </div>
  );
}

/** Búsqueda del socio por N° de socio, DNI, nombre o correo (también sirve un lector de QR, que termina con Enter). */
function BuscarSocio({ alElegir }) {
  const [texto, setTexto] = useState('');
  const [err, setErr] = useState('');
  const [lista, setLista] = useState(null);
  const { fotos } = useFotos((lista || []).map(s => s.user_id));
  // Busca en la base. Si hay una coincidencia exacta (o un solo resultado), lo elige
  // directamente.
  const buscar = async () => {
    const t = texto.trim();
    if (t.length < 2) {
      setErr('Escribe al menos 2 caracteres.');
      return;
    }
    setErr('');
    const { data, error } = await sb.rpc('club_buscar_socios', { p_texto: t });
    if (error) {
      setErr(traducirError(error));
      return;
    }
    const exacto = data.find(
      s => s.numero.toUpperCase() === t.toUpperCase() || s.dni === t.replace(/\D/g, '')
    );
    if (exacto || data.length === 1) return alElegir(exacto || data[0]);
    setLista(data);
  };
  return (
    <>
      <label>
        Socio
        <div className="busca">
          <input
            id="socioBusca"
            value={texto}
            onChange={e => setTexto(e.target.value)}
            placeholder="LCC-000001, DNI, nombre o correo"
            autoComplete="off"
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                buscar();
              }
            }}
          />
          <button type="button" className="btn" id="socioBtn" onClick={buscar}>
            Buscar
          </button>
        </div>
        <span className="err" id="socioErr">
          {err}
        </span>
      </label>
      <div id="socioLista">
        {lista &&
          (lista.length ? (
            <div className="socio-lista">
              {lista.slice(0, 8).map(s => (
                <button
                  type="button"
                  className="socio-op"
                  key={s.user_id ?? s.numero}
                  data-socio={s.numero}
                  onClick={() => alElegir(s)}
                >
                  <Avatar
                    className="cli-av"
                    foto={fotos[s.user_id]}
                    inicial={inicialDe(s.nombre || s.email)}
                  />
                  <span>
                    <b>{s.nombre || s.email}</b>
                    <small>
                      <span className="cod">{s.numero}</span> · DNI {s.dni} · {nf(s.saldo)} pts
                    </small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              No encontramos socios con ese dato. El cliente puede sumarse desde su cuenta en el
              sitio.
            </div>
          ))}
      </div>
    </>
  );
}

/**
 * Formulario para cargar un consumo. Los puntos que se ven son una estimación: los definitivos
 * los calcula la base.
 */
function Cargar({ cfg, productos, socio, setSocio }) {
  const toast = useToast();
  const hoy = hoyAR();
  const dias = cfg.dias_ticket;
  const activos = productos.filter(p => p.activo);
  // Datos del ticket.
  const f = useFormulario({
    producto: activos[0]?.codigo || '',
    monto: '',
    ticket: '',
    fecha: hoy
  });
  const [res, setRes] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const est = puntosEstimados(
    productos.find(p => p.codigo === f.v.producto),
    f.v.monto
  );

  // Registra el consumo y deja el formulario listo para otro ticket del mismo socio.
  const enviar = async e => {
    e.preventDefault();
    setRes(null);
    if (!socio) {
      setRes({ error: 'Primero busca y elige al socio.' });
      return document.getElementById('socioBusca')?.focus();
    }
    if (!f.validar(reglasConsumo(f.v, hoy, dias))) return;
    setEnviando(true);
    const { data, error } = await sb.rpc('club_registrar_consumo', {
      p_socio: socio.numero,
      p_producto: f.v.producto,
      p_monto: Number(f.v.monto),
      p_ticket: f.v.ticket.trim(),
      p_fecha: f.v.fecha
    });
    setEnviando(false);
    if (error) return setRes({ error: traducirError(error) });
    setSocio({ ...socio, saldo: data.saldo });
    setRes({ ok: data });
    toast(`+${nf(data.puntos)} puntos acreditados.`);
    f.cambiar('monto', '');
    f.cambiar('ticket', '');
    f.limpiarErrores();
    f.enfocar('monto');
  };
  // Quita el socio elegido y vuelve al buscador.
  const cambiarSocio = () => {
    setSocio(null);
    setRes(null);
    setTimeout(() => document.getElementById('socioBusca')?.focus(), 0);
  };
  return (
    <form className="f club-carga" id="cargaF" noValidate onSubmit={enviar}>
      <p className="muted" style={{ margin: 0 }}>
        Identifica al socio con su <b>N° de socio</b>, su <b>DNI</b> o leyendo el <b>código QR</b>{' '}
        de su tarjeta (un lector conectado escribe el número solo).
      </p>
      <div id="socioZona">
        {socio ? (
          <TarjetaSocio s={socio} alCambiar={cambiarSocio} />
        ) : (
          <BuscarSocio alElegir={setSocio} />
        )}
      </div>
      <div className="dos">
        <Campo f={f} nombre="producto" etiqueta="Producto" tipo="select">
          {activos.map(p => (
            <option key={p.codigo} value={p.codigo}>
              {p.nombre} ({p.puntos_por_mil} pto. c/ $1.000)
            </option>
          ))}
        </Campo>
        <Campo
          f={f}
          nombre="monto"
          etiqueta="Monto del ticket ($)"
          type="number"
          min="1"
          step="0.01"
          inputMode="decimal"
        />
      </div>
      <div className="dos">
        <Campo
          f={f}
          nombre="ticket"
          etiqueta="N° de ticket"
          maxLength={40}
          placeholder="Ej.: 0001-00012345"
          autoComplete="off"
        />
        <Campo
          f={f}
          nombre="fecha"
          etiqueta="Fecha del ticket"
          type="date"
          max={hoy}
          min={sumarDias(hoy, -dias)}
        />
      </div>
      <div className="estimado" id="cargaEst" aria-live="polite">
        {est != null && (
          <>
            Suma <b>{nf(est)} puntos</b>.
          </>
        )}
      </div>
      <div id="cargaMsg" role="status">
        {res?.error && <Aviso tipo="error">{res.error}</Aviso>}
        {res?.ok && (
          <div className="ok">
            ✓ <b>+{nf(res.ok.puntos)} puntos</b> para {res.ok.nombre} ({res.ok.numero}). Saldo
            actual: <b>{nf(res.ok.saldo)}</b> puntos.
          </div>
        )}
      </div>
      <div className="row acciones">
        <button className="btn p lg" type="submit" disabled={enviando}>
          {enviando ? 'Registrando…' : 'Registrar consumo'}
        </button>
      </div>
    </form>
  );
}

/* ---------- Tickets a revisar ---------- */
function Tickets({ productos, version, alCambiar }) {
  const confirmar = useConfirmar();
  const toast = useToast();
  const [ocupado, setOcupado] = useState(null);
  // Tickets pendientes, del más viejo al más nuevo.
  const carga = useCarga(async () => {
    const { data, error } = await sb
      .from('club_consumos')
      .select(`*, ${EMBED_SOCIO}`)
      .eq('estado', 'pendiente')
      .order('created_at');
    if (error) throw error;
    return data;
  }, [version]);
  // Aprueba el ticket: la base acredita los puntos.
  const aprobar = async c => {
    setOcupado(c.id);
    const { data, error } = await sb.rpc('club_resolver_consumo', {
      p_id: c.id,
      p_aprobar: true,
      p_nota: null
    });
    setOcupado(null);
    if (error) return toast(traducirError(error));
    toast(`Ticket aprobado: +${nf(data.puntos)} puntos acreditados.`);
    alCambiar();
  };
  // Rechaza el ticket (el motivo es obligatorio y lo ve el cliente).
  const rechazar = async c => {
    const motivo = await confirmar({
      titulo: '¿Rechazar el ticket?',
      aceptar: 'Rechazar',
      tono: 'peligro',
      motivo: {
        etiqueta: 'Motivo del rechazo (lo verá el cliente)',
        requerido: true,
        placeholder: 'Ej.: la foto no se lee'
      }
    });
    if (motivo === null) return;
    const { error } = await sb.rpc('club_resolver_consumo', {
      p_id: c.id,
      p_aprobar: false,
      p_nota: motivo
    });
    if (error) return toast(traducirError(error));
    toast('Ticket rechazado.');
    alCambiar();
  };
  const filas = (carga.data || []).map(c => {
    const s = socioDe(c);
    return {
      key: c.id,
      celdas: [
        fecha(c.created_at),
        <>
          {s.nombre}
          <br />
          <span className="muted cod">{s.numero}</span>
        </>,
        nombreProducto(productos, c.producto),
        c.ticket && <span className="cod">{c.ticket}</span>,
        verDia(c.fecha),
        money(c.monto),
        nf(c.puntos),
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
            <button
              type="button"
              className="ico ok"
              data-aprobar={c.id}
              data-tip={`Aprobar y acreditar ${nf(c.puntos)} puntos`}
              aria-label="Aprobar ticket"
              disabled={ocupado === c.id}
              onClick={() => aprobar(c)}
            >
              <IconoAprobar />
            </button>
            <button
              type="button"
              className="ico peligro"
              data-rechazar={c.id}
              data-tip="Rechazar ticket"
              aria-label="Rechazar ticket"
              onClick={() => rechazar(c)}
            >
              <IconoRechazar />
            </button>
          </div>
        )
      ]
    };
  });
  return (
    <>
      <p className="muted">
        Tickets que informaron los clientes desde "Mi Club". Revisa la foto y aprueba o rechaza.
      </p>
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && (
        <Tabla
          cabeceras={[
            'Enviado',
            'Socio',
            'Producto',
            'Ticket',
            'Fecha',
            'Monto',
            'Puntos',
            'Acciones'
          ]}
          filas={filas}
          vacio="No hay tickets pendientes de revisión. ✓"
        />
      )}
    </>
  );
}

/* ---------- Validar voucher ---------- */
function Voucher({ voucher, setVoucher }) {
  const { esAdmin } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [codigo, setCodigo] = useState('');
  const [err, setErr] = useState('');
  const [errBase, setErrBase] = useState('');
  const [devolver, setDevolver] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  // Campo del código, para devolverle el foco.
  const ref = useRef(null);
  // Pide a la base los datos de un voucher.
  const consultar = async cod => {
    const { data, error } = await sb.rpc('club_ver_voucher', { p_codigo: cod });
    return { data, error };
  };
  // Botón "Consultar": revisa el código y muestra el voucher.
  const enviar = async e => {
    e.preventDefault();
    const cod = codigo.trim().toUpperCase();
    setErrBase('');
    if (cod.length < 6) {
      setErr('Ingresa el código del voucher.');
      return ref.current?.focus();
    }
    setErr('');
    const { data, error } = await consultar(cod);
    if (error) {
      setVoucher(null);
      return setErrBase(traducirError(error));
    }
    setDevolver(false);
    setVoucher(data);
  };
  // Vuelve a consultar el voucher para mostrar su estado nuevo.
  const refrescar = async v => {
    const r = await consultar(v.codigo);
    if (!r.error) setVoucher(r.data);
  };
  // Aplica el descuento. La base impide usar dos veces el mismo voucher.
  const usar = async v => {
    setAplicando(true);
    const { error } = await sb.rpc('club_usar_voucher', { p_codigo: v.codigo });
    setAplicando(false);
    if (error) return toast(traducirError(error));
    toast(
      v.tipo === 'carga'
        ? `Carga de ${money(v.monto)} aplicada. El voucher quedó usado.`
        : `Descuento del ${v.porcentaje}% aplicado. El voucher quedó usado.`
    );
    refrescar(v);
  };
  // Anula el voucher y, si se marcó la casilla, devuelve los puntos al socio.
  const anular = async v => {
    if (
      !(await confirmar({
        titulo: `¿Anular el voucher ${v.codigo}?`,
        aceptar: 'Sí, anular',
        tono: 'peligro',
        texto: devolver
          ? `Se devolverán ${nf(v.puntos)} puntos al socio.`
          : 'El socio ya no podrá usarlo.'
      }))
    )
      return;
    const { error } = await sb.rpc('club_anular_voucher', {
      p_codigo: v.codigo,
      p_devolver: devolver
    });
    if (error) return toast(traducirError(error));
    toast('Voucher anulado.' + (devolver ? ` Se devolvieron ${v.puntos} puntos.` : ''));
    refrescar(v);
  };
  const v = voucher;
  const { fotos } = useFotos([v?.user_id]);
  const est = v?.estado_actual;
  const etq = ETIQUETA_VOUCHER[est] || ['rechazado', est];
  return (
    <>
      <form className="f" id="vchF" noValidate style={{ maxWidth: 520 }} onSubmit={enviar}>
        <label>
          Código del voucher
          <div className="busca">
            <input
              ref={ref}
              name="codigo"
              value={codigo}
              onChange={e => {
                setCodigo(e.target.value);
                setErr('');
              }}
              placeholder="LCV-XXXX-XXXX"
              autoComplete="off"
              autoFocus
              style={{ textTransform: 'uppercase' }}
              aria-invalid={err ? 'true' : undefined}
            />
            <button className="btn p" type="submit">
              Consultar
            </button>
          </div>
          <span className="err">{err}</span>
        </label>
      </form>
      <div id="vchRes">
        {errBase && <Aviso tipo="error">{errBase}</Aviso>}
        {v && (
          <div className={`voucher-adm ${est}`}>
            <div className={`pct${v.tipo === 'carga' ? ' monto' : ''}`}>{valorVoucher(v)}</div>
            {/* La foto ayuda a comprobar que el voucher lo usa su dueño */}
            {fotos[v.user_id] && (
              <Avatar foto={fotos[v.user_id]} inicial={inicialDe(v.socio?.nombre)} />
            )}
            <div className="va-txt">
              <b>{v.nombre}</b> <span className={`st ${etq[0]}`}>{etq[1]}</span>
              <code>{v.codigo}</code>
              {V_TIPO[v.tipo] && (
                <small className="pos">
                  <b>{V_TIPO[v.tipo]}</b>
                </small>
              )}
              <small>
                {v.socio?.numero ? (
                  <>
                    Socio: <b>{v.socio.nombre || '—'}</b> ·{' '}
                    <span className="cod">{v.socio.numero}</span> · DNI {v.socio.dni}
                  </>
                ) : (
                  <>
                    Cliente: <b>{v.socio?.nombre || '—'}</b> (no es socio del club)
                  </>
                )}
              </small>
              <small>
                {est === 'usado'
                  ? `Usado el ${fecha(v.usado_at)}`
                  : `Válido hasta el ${verDia(diaAR(new Date(v.vence_at) - 1))}`}{' '}
                · {v.condicion}
              </small>
            </div>
            <div className="va-acc">
              {est === 'vigente' && (
                <button
                  type="button"
                  className="btn p lg"
                  id="usarVch"
                  disabled={aplicando}
                  onClick={() => usar(v)}
                >
                  {aplicando
                    ? 'Aplicando…'
                    : v.tipo === 'carga'
                      ? 'Usar voucher de carga'
                      : 'Aplicar descuento'}
                </button>
              )}
              {est === 'vigente' && esAdmin && (
                <>
                  {v.puntos > 0 && (
                    <label className="chk muted">
                      <input
                        type="checkbox"
                        id="devolverPts"
                        checked={devolver}
                        onChange={e => setDevolver(e.target.checked)}
                      />{' '}
                      Devolver los puntos
                    </label>
                  )}
                  <button type="button" className="btn d" id="anularVch" onClick={() => anular(v)}>
                    Anular voucher
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/* ---------- Socios ---------- */
function Socios({ alElegir }) {
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  // Temporizador de la búsqueda (se busca 250 ms después de la última tecla).
  const t0 = useRef(null);
  // Muestra lo escrito al instante, pero espera para buscar.
  const cambiar = v => {
    setTexto(v);
    clearTimeout(t0.current);
    t0.current = setTimeout(() => setQ(v.trim()), 250);
  };
  // Socios encontrados, más sus datos de contacto y vehículos.
  const carga = useCarga(async () => {
    const { data, error } = await sb.rpc('club_buscar_socios', { p_texto: q || null });
    if (error) throw error;
    // Datos de contacto y vehículos (de "Mis datos"); si falta 06/09, se muestra lo que haya.
    const ids = data.map(s => s.user_id);
    const extra = {};
    if (ids.length) {
      const [pr, cp, ve] = await Promise.all([
        sb.from('profiles').select('id,apellido').in('id', ids),
        sb.from('clientes_perfil').select('user_id,telefono,acepta_whatsapp').in('user_id', ids),
        sb
          .from('clientes_vehiculos')
          .select('user_id,tipo,marca,modelo,anio,combustible')
          .in('user_id', ids)
          .order('created_at')
      ]);
      ids.forEach(id => (extra[id] = { apellido: '', telefono: '', veh: [] }));
      (pr.data || []).forEach(x => {
        extra[x.id].apellido = x.apellido || '';
      });
      (cp.data || []).forEach(x => {
        extra[x.user_id].telefono = x.telefono || '';
      });
      (ve.data || []).forEach(x => extra[x.user_id].veh.push(x));
    }
    return { socios: data, extra };
  }, [q]);
  const d = carga.data;
  const { fotos } = useFotos((d?.socios || []).map(s => s.user_id));
  const filas = (d?.socios || []).map(s => {
    const x = d.extra[s.user_id];
    return {
      key: s.user_id ?? s.numero,
      celdas: [
        s.numero,
        <ConFoto foto={fotos[s.user_id]}>
          {[s.nombre, x?.apellido].filter(Boolean).join(' ') || '—'}
        </ConFoto>,
        s.dni,
        x?.telefono ? verCel(x.telefono) : '—',
        s.email || '—',
        x?.veh.length
          ? x.veh.map((v, i) => (
              <span key={i}>
                {i > 0 && <br />}
                {TIPOS_VEH[v.tipo]?.[0] ?? v.tipo}{' '}
                {[v.marca, v.modelo, v.anio].filter(Boolean).join(' ')}
              </span>
            ))
          : '—',
        <b>{nf(s.saldo)}</b>,
        fecha(s.created_at),
        celdaAcc(
          <button
            type="button"
            className="ico"
            data-cargar-socio={s.numero}
            data-tip="Cargar consumo a este socio"
            aria-label={`Cargar consumo a ${s.nombre || s.numero}`}
            onClick={() => alElegir(s)}
          >
            <IconoSumar />
          </button>
        )
      ]
    };
  });
  return (
    <>
      <form className="filtros" id="socF" role="search" onSubmit={e => e.preventDefault()}>
        <label className="ancho">
          Buscar socio
          <input
            type="search"
            name="q"
            value={texto}
            onChange={e => cambiar(e.target.value)}
            placeholder="N° de socio, DNI, nombre o correo"
            autoComplete="off"
          />
        </label>
      </form>
      <p className="muted" id="socRes" style={{ margin: '0 0 10px' }}>
        {d ? (q ? `${d.socios.length} resultado(s).` : `Últimos ${d.socios.length} socios.`) : ''}
      </p>
      <div id="socTabla">
        <EstadoVista {...carga} />
        {d && (
          <Tabla
            cabeceras={[
              'N° de socio',
              'Nombre y apellido',
              'DNI',
              'Teléfono',
              'Correo',
              'Vehículos',
              'Puntos',
              'Alta',
              ''
            ]}
            filas={filas}
            vacio={q ? 'No hay socios con ese dato.' : 'Todavía no hay socios.'}
          />
        )}
      </div>
    </>
  );
}
