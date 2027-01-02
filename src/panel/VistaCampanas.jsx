/*
 * CAMPAÑAS. Cuatro pestañas, cada una en su componente: Resumen, Cumple (cumpleaños de
 * clientes), Familia (cumpleaños de familiares) y Aceite (cambio de aceite).
 * El sistema no envía mensajes solo: abre WhatsApp o el correo con el texto ya escrito y lo
 * manda la persona. Los textos se arman en lib/campanas.js.
 */
import { useState } from 'react';
import { IconoChat, IconoCorreo } from '../componentes/Iconos.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import {
  CLASE_VOUCHER,
  CLAVE_OFERTA_FAMILIA,
  DIAS_FAMILIA,
  ENCABEZADOS_ACEITE,
  ENCABEZADOS_CUMPLE,
  ENCABEZADOS_FAMILIA,
  ESTADOS_ACEITE,
  ESTADO_VOUCHER,
  SUBS_CAMP,
  barras,
  claveEnviadoFamilia,
  contactables,
  filasCSVAceite,
  filasCSVCumple,
  filasCSVFamilia,
  llevaRegalo,
  mensajeAceite,
  mensajeCumple,
  mensajeFamilia,
  migracionFaltante,
  nombreComb,
  nombreCompleto,
  nombreParentesco,
  ofertaReciente,
  porcentaje,
  puedeMail,
  puedeWA,
  regaloCumple,
  tipoConEmoji,
  urlMailto,
  urlWhatsApp,
  vehiculoTxt,
  mayus1
} from '../lib/campanas.js';
import { mesAnio } from '../lib/clientes.js';
import { diaAR, hoyAR, verDia } from '../lib/club.js';
import { COMBUSTIBLES, MESES, TIPOS_VEH } from '../lib/perfil.js';
import { exportarCSV } from '../lib/panel.js';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';
import { nf, verCel } from '../lib/utils.js';
import { celdaAcc } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

// Leer y guardar en este navegador, sin fallar si el almacenamiento está bloqueado.
const leerLocal = (k, def = '') => {
  try {
    return localStorage.getItem(k) ?? def;
  } catch {
    return def;
  }
};
const guardarLocal = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* sin almacenamiento */
  }
};

// Qué falta ejecutar en Supabase para usar cada sección.
const AVISO = {
  familia: (
    <>
      Para ver los cumpleaños familiares, ejecuta <b>supabase/10_familia.sql</b> en el SQL Editor de
      Supabase (ver README).
    </>
  ),
  campanas: (
    <>
      Para activar las campañas, ejecuta <b>supabase/06_mis_datos.sql</b> en el SQL Editor de
      Supabase (ver README).
    </>
  )
};

/** Como useCarga, pero si falta una migración devuelve { falta } para mostrar el aviso en lugar de un error. */
function useCargaCamp(sub, cargar, deps) {
  return useCarga(async () => {
    try {
      return await cargar();
    } catch (e) {
      const falta = migracionFaltante(e, sub);
      if (falta) return { falta };
      throw e;
    }
  }, deps);
}

/** Campañas: resumen, cumpleaños, cumpleaños familiares y cambio de aceite. Los permisos los valida la base. */
export default function VistaCampanas({ sub: subMenu }) {
  // La parte la elige el menú lateral; sin menú, se usan las pestañas propias.
  const [subPropio, setSub] = useState('resumen');
  const sub = subMenu || subPropio;
  const [mes, setMes] = useState(() => Number(hoyAR().slice(5, 7)));
  const [famDias, setFamDias] = useState(30);
  const [aceite, setAceite] = useState({ estado: 'toca', tipo: '', combustible: '' });
  // Reglas del club: porcentajes y plazos de los vouchers de regalo.
  const cfg = useCarga(async () => {
    const { data, error } = await sb.from('club_config').select('*').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data;
  }, []);
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>Campañas</h2>
      </div>
      {!subMenu && (
        <div className="tabs sub-tabs" role="toolbar" aria-label="Secciones de campañas">
          {SUBS_CAMP.map(([id, t]) => (
            <button
              type="button"
              key={id}
              data-camp={id}
              aria-pressed={sub === id}
              onClick={() => setSub(id)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <EstadoVista {...cfg} />
      <div id="campBox">
        {cfg.estado === 'ok' && (
          <>
            {sub === 'resumen' && <Resumen cfg={cfg.data} />}
            {sub === 'cumple' && <Cumple cfg={cfg.data} mes={mes} setMes={setMes} />}
            {sub === 'familia' && <Familia dias={famDias} setDias={setFamDias} />}
            {sub === 'aceite' && <Aceite cfg={cfg.data} F={aceite} setF={setAceite} />}
          </>
        )}
      </div>
    </>
  );
}

/* ---------- Piezas comunes ---------- */
const Contacto = ({ f }) => (
  <>
    {f.telefono && (
      <>
        <span className="cod">{verCel(f.telefono)}</span>
        {f.acepta_whatsapp && (
          <>
            {' '}
            <span className="ok-chip">WhatsApp ✓</span>
          </>
        )}
        <br />
      </>
    )}
    <span className="muted">{f.email || ''}</span>
    {f.acepta_email && (
      <>
        {' '}
        <span className="ok-chip">Correo ✓</span>
      </>
    )}
  </>
);

/** Botones de WhatsApp y correo, solo si la persona aceptó ese medio. */
function BotonesContacto({ i, f, extra = '', enviar }) {
  const wa = puedeWA(f);
  const mail = puedeMail(f);
  return (
    <div className="icos" style={{ margin: 0 }}>
      {wa && (
        <button
          type="button"
          className="ico wa-ico"
          data-msg="wa"
          data-i={i}
          data-tip={`Enviar por WhatsApp${extra}`}
          aria-label={`Enviar por WhatsApp a ${f.nombre}`}
          onClick={() => enviar('wa', f)}
        >
          <IconoChat />
        </button>
      )}
      {mail && (
        <button
          type="button"
          className="ico"
          data-msg="mail"
          data-i={i}
          data-tip={`Enviar por correo${extra}`}
          aria-label={`Enviar por correo a ${f.nombre}`}
          onClick={() => enviar('mail', f)}
        >
          <IconoCorreo />
        </button>
      )}
      {!wa && !mail && <span className="muted">No acepta mensajes</span>}
    </div>
  );
}

/**
 * Prepara y abre el mensaje. La ventana de WhatsApp se abre ANTES de esperar al servidor, para que el navegador no la bloquee.
 *   armar: async () => ({ asunto, texto })   (puede generar un voucher en la base)
 */
function useEnviar() {
  const toast = useToast();
  return async (canal, f, armar) => {
    const ventana = canal === 'wa' ? window.open('', '_blank') : null;
    let m;
    try {
      m = await armar();
    } catch (err) {
      ventana?.close();
      toast(traducirError(err));
      return false;
    }
    if (canal === 'wa') {
      const url = urlWhatsApp(f.telefono, m.texto);
      if (ventana) {
        ventana.opener = null; // la página que se abre no puede controlar el panel
        ventana.location.href = url;
      } else location.href = url;
    } else location.href = urlMailto(f.email, m.asunto, m.texto);
    return true;
  };
}
// Aviso de que falta ejecutar un archivo SQL.
const FaltaMigracion = ({ falta }) => <p className="note">{AVISO[falta]}</p>;
// Botón para descargar la lista.
const BotonCSV = ({ id, nombre, encabezados, filas }) => (
  <button
    type="button"
    className="btn"
    id={id}
    onClick={() => exportarCSV(nombre, encabezados, filas)}
  >
    Descargar CSV
  </button>
);

/* ---------- Resumen ---------- */
function Barras({ obj, nombres }) {
  const b = barras(obj, nombres);
  if (!b.length) return <div className="empty chico">Todavía no hay vehículos cargados.</div>;
  return (
    <ul className="camp-barras">
      {b.map(x => (
        <li key={x.k}>
          <span>{x.nombre}</span>
          <div className="barra">
            <span style={{ width: `${x.ancho}%` }} />
          </div>
          <b>{nf(x.n)}</b>
        </li>
      ))}
    </ul>
  );
}

/** Cantidades generales y guía de uso. */
function Resumen({ cfg }) {
  const { esAdmin } = usePanel();
  // Totales calculados por la base.
  const carga = useCargaCamp(
    'resumen',
    async () => {
      const { data, error } = await sb.rpc('campana_resumen');
      if (error) throw error;
      return data;
    },
    []
  );
  const r = carga.data;
  if (r?.falta) return <FaltaMigracion falta={r.falta} />;
  const tipos = Object.fromEntries(
    Object.entries(TIPOS_VEH).map(([k, [e, n]]) => [k, `${e} ${n}`])
  );
  return (
    <>
      <EstadoVista {...carga} />
      {r && (
        <>
          <div className="camp-kpis">
            <div>
              <b>{nf(r.con_perfil)}</b>
              <small>clientes con "Mis datos" (de {nf(r.clientes)} registrados)</small>
            </div>
            <div>
              <b>{nf(r.whatsapp)}</b>
              <small>aceptan WhatsApp · {porcentaje(r.whatsapp, r.con_perfil)}%</small>
            </div>
            <div>
              <b>{nf(r.email)}</b>
              <small>aceptan correo · {porcentaje(r.email, r.con_perfil)}%</small>
            </div>
            <div>
              <b>{nf(r.cumple_mes)}</b>
              <small>cumplen años en {MESES[Number(hoyAR().slice(5, 7)) - 1]}</small>
            </div>
            <div>
              <b>{nf(r.vehiculos)}</b>
              <small>vehículos registrados</small>
            </div>
            {r.familiares != null && (
              <div>
                <b>{nf(r.familiares)}</b>
                <small>
                  familiares cargados · {nf(r.familia_30)} cumplen en los próximos 30 días
                </small>
              </div>
            )}
          </div>
          <div className="camp-dos">
            <section>
              <h3>Vehículos por tipo</h3>
              <Barras obj={r.por_tipo} nombres={tipos} />
            </section>
            <section>
              <h3>Por combustible</h3>
              <Barras obj={r.por_combustible} nombres={COMBUSTIBLES} />
            </section>
          </div>
          <h3>Cómo usar las campañas</h3>
          <ol className="camp-guia">
            <li>
              <b>Cumpleaños:</b> al comenzar cada mes, revisa la lista y envía el saludo. El sistema
              genera el voucher de regalo ({cfg.voucher_cumple_pct}%) y lo incluye en el mensaje. El
              cliente también lo recibe solo al entrar a la web.
            </li>
            <li>
              <b>Cumpleaños familiares:</b> una vez por semana, revisa quiénes cumplen en los
              próximos días y envía al cliente una oferta para el festejo (tortas, bebidas, hielo…).
              El descuento lo decides tú: escríbelo en «Oferta a incluir».
            </li>
            <li>
              <b>Cambio de aceite:</b> una vez por semana, ofrece el descuento (
              {cfg.voucher_aceite_pct}%) a los vehículos a los que les toca. Cada cliente recibe
              como máximo una oferta cada 60 días.
            </li>
            <li>
              Solo aparecen los botones de WhatsApp y correo de quienes lo aceptaron. Los vouchers
              se validan en <b>Club → Validar voucher</b>.
            </li>
            <li>
              Porcentajes y plazos: <b>Club → Reglas → Campañas</b>
              {esAdmin ? '' : ' (solo super admin)'}.
            </li>
          </ol>
        </>
      )}
    </>
  );
}

/* ---------- Cumpleaños ---------- */
function Cumple({ cfg, mes, setMes }) {
  const enviarMsg = useEnviar();
  const mesActual = Number(hoyAR().slice(5, 7));
  const esteMes = mes === mesActual;
  // Cumpleaños del mes elegido.
  const carga = useCargaCamp(
    'cumple',
    async () => {
      const { data, error } = await sb.rpc('campana_cumpleanos', { p_mes: mes });
      if (error) throw error;
      return data;
    },
    [mes]
  );
  const data = carga.data;
  if (data?.falta) return <FaltaMigracion falta={data.falta} />;
  const lista = Array.isArray(data) ? data : [];
  const cont = contactables(lista);

  // Genera el voucher de regalo (si corresponde) y abre el mensaje. Después recarga la lista
  // para que se vea el código.
  const enviar = async (canal, f) => {
    const ok = await enviarMsg(canal, f, async () => {
      if (!llevaRegalo(f)) return mensajeCumple(f, null);
      const { data: v, error } = await sb.rpc('campana_voucher_cumple', { p_user: f.user_id });
      if (error) throw error;
      return mensajeCumple(f, v);
    });
    if (ok) setTimeout(() => carga.recargar(), 800);
  };
  // Contenido de la columna "Regalo".
  const regalo = f => {
    const g = regaloCumple(f, esteMes);
    if (g.tipo === 'no_socio') return <span className="muted">No es socio</span>;
    if (g.tipo === 'voucher')
      return (
        <>
          <span className={`st ${CLASE_VOUCHER[g.estado] || 'rechazado'}`}>
            {ESTADO_VOUCHER[g.estado] || g.estado}
          </span>
          <br />
          <code>{g.codigo}</code>
        </>
      );
    if (g.tipo === 'reciente')
      return <span className="muted">Fecha cargada hace menos de 30 días</span>;
    return <span className="muted">{g.texto}</span>;
  };
  const filas = lista.map((f, i) => ({
    key: f.user_id,
    celdas: [
      <b className="dia-cumple">{f.dia}</b>,
      <>
        {f.nombre || '—'}
        <br />
        <span className="muted cod">{f.numero || 'Sin club'}</span>
      </>,
      `${f.cumple} años`,
      <Contacto f={f} />,
      regalo(f),
      ...(esteMes
        ? [
            celdaAcc(
              <BotonesContacto
                i={i}
                f={f}
                extra={llevaRegalo(f) ? ' con su regalo' : ''}
                enviar={enviar}
              />
            )
          ]
        : [])
    ]
  }));
  return (
    <>
      <form className="filtros" id="cumF" onSubmit={e => e.preventDefault()}>
        <label>
          Mes
          <select name="mes" value={mes} onChange={e => setMes(Number(e.target.value))}>
            {MESES.map((m, i) => (
              <option key={m} value={i + 1}>
                {mayus1(m)}
                {i + 1 === mesActual ? ' (este mes)' : ''}
              </option>
            ))}
          </select>
        </label>
        {cont.length > 0 && (
          <BotonCSV
            id="cumCsv"
            nombre={`cumpleanos-${MESES[mes - 1]}.csv`}
            encabezados={ENCABEZADOS_CUMPLE}
            filas={filasCSVCumple(lista)}
          />
        )}
      </form>
      <EstadoVista {...carga} />
      {data && (
        <>
          <p className="muted">
            {lista.length} cumpleaños en {MESES[mes - 1]} · {cont.length} aceptan mensajes.{' '}
            {esteMes
              ? `Regalo: voucher del ${cfg.voucher_cumple_pct}% válido por ${cfg.dias_voucher_cumple} días (solo socios).`
              : 'Los saludos se envían durante el mes del cumpleaños.'}
          </p>
          <Tabla
            cabeceras={[
              'Día',
              'Cliente',
              'Cumple',
              'Contacto',
              'Regalo',
              ...(esteMes ? ['Enviar'] : [])
            ]}
            filas={filas}
            vacio={`Nadie registró su cumpleaños en ${MESES[mes - 1]}.`}
          />
        </>
      )}
    </>
  );
}

/* ---------- Cumpleaños familiares ---------- */
function Familia({ dias, setDias }) {
  const enviarMsg = useEnviar();
  // La oferta la escribe el personal; se recuerda en este navegador.
  const [oferta, setOferta] = useState(() => leerLocal(CLAVE_OFERTA_FAMILIA));
  const [marcas, setMarcas] = useState(0); // fuerza el redibujado de los "✓ Enviado" guardados en el navegador
  const anio = hoyAR().slice(0, 4);
  // Familiares que cumplen años en los próximos días.
  const carga = useCargaCamp(
    'familia',
    async () => {
      const { data, error } = await sb.rpc('campana_cumple_familia', { p_dias: dias });
      if (error) throw error;
      return data;
    },
    [dias]
  );
  const data = carga.data;
  if (data?.falta) return <FaltaMigracion falta={data.falta} />;
  const lista = Array.isArray(data) ? data : [];
  const cont = contactables(lista);

  // Guarda la oferta mientras se escribe.
  const cambiarOferta = v => {
    setOferta(v);
    guardarLocal(CLAVE_OFERTA_FAMILIA, v.trim());
  };
  // Abre el mensaje y recuerda en este navegador que ya se envió.
  const enviar = async (canal, f) => {
    const ok = await enviarMsg(canal, f, async () => mensajeFamilia(f, oferta.trim()));
    if (ok) {
      guardarLocal(claveEnviadoFamilia(f, anio), verDia(hoyAR()));
      setMarcas(m => m + 1);
      setTimeout(() => carga.recargar(), 800);
    }
  };
  // Cuánto falta para el cumpleaños.
  const cuando = f =>
    f.faltan === 0 ? (
      <b className="pos">¡Hoy!</b>
    ) : f.faltan === 1 ? (
      <b>Mañana</b>
    ) : (
      `en ${f.faltan} días`
    );
  const filas = lista.map((f, i) => {
    const env = leerLocal(claveEnviadoFamilia(f, anio));
    return {
      key: f.familiar_id,
      celdas: [
        <>
          <b className="dia-cumple">{f.dia}</b> {MESES[f.mes - 1].slice(0, 3)}.<br />
          <span className="muted">{cuando(f)}</span>
        </>,
        <>
          <b>{f.familiar}</b>
          <br />
          <span className="muted">
            {nombreParentesco(f.parentesco)}
            {f.cumple != null ? ` · cumple ${f.cumple}` : ''}
          </span>
        </>,
        <>
          {nombreCompleto(f) || '—'}
          <br />
          <span className="muted cod">{f.numero || 'Sin club'}</span>
        </>,
        <Contacto f={f} />,
        celdaAcc(
          <>
            <BotonesContacto i={i} f={f} enviar={enviar} />
            {env && (
              <span className="muted fam-env" data-m={marcas}>
                ✓ Enviado el {env}
              </span>
            )}
          </>
        )
      ]
    };
  });
  return (
    <>
      <form className="filtros" id="cfamF" noValidate onSubmit={e => e.preventDefault()}>
        <label>
          Cumplen en los próximos
          <select name="dias" value={dias} onChange={e => setDias(Number(e.target.value))}>
            {DIAS_FAMILIA.map(d => (
              <option key={d} value={d}>
                {d} días
              </option>
            ))}
          </select>
        </label>
        <label className="ancho">
          Oferta a incluir (opcional)
          <input
            name="oferta"
            maxLength={160}
            value={oferta}
            onChange={e => cambiarOferta(e.target.value)}
            placeholder="Ej.: 10% de descuento en el Mini-Mercado mostrando este mensaje"
          />
        </label>
        {cont.length > 0 && (
          <BotonCSV
            id="famCsv"
            nombre={`cumpleanos-familiares-${dias}-dias.csv`}
            encabezados={ENCABEZADOS_FAMILIA}
            filas={filasCSVFamilia(lista)}
          />
        )}
      </form>
      <EstadoVista {...carga} />
      {data && (
        <>
          <p className="muted">
            {lista.length} cumpleaños de familiares · {cont.length} con titulares que aceptan
            mensajes. El mensaje siempre le llega al cliente titular, nunca al familiar.
          </p>
          <Tabla
            cabeceras={['Cuándo', 'Familiar', 'Cliente', 'Contacto', 'Enviar']}
            filas={filas}
            vacio={`No hay cumpleaños de familiares en los próximos ${dias} días.`}
          />
        </>
      )}
    </>
  );
}

/* ---------- Cambio de aceite ---------- */
function Aceite({ cfg, F, setF }) {
  const enviarMsg = useEnviar();
  // Vehículos según los filtros elegidos (F).
  const carga = useCargaCamp(
    'aceite',
    async () => {
      const { data, error } = await sb.rpc('campana_aceite', {
        p_estado: F.estado,
        p_tipo: F.tipo || null,
        p_combustible: F.combustible || null
      });
      if (error) throw error;
      return data;
    },
    [F.estado, F.tipo, F.combustible]
  );
  const data = carga.data;
  if (data?.falta) return <FaltaMigracion falta={data.falta} />;
  const lista = Array.isArray(data) ? data : [];
  const cont = contactables(lista);
  const hoy = hoyAR();

  // Genera el voucher de aceite (solo socios) y abre el mensaje.
  const enviar = async (canal, f) => {
    const ok = await enviarMsg(canal, f, async () => {
      if (!f.numero) return mensajeAceite(f, null);
      const { data: v, error } = await sb.rpc('campana_voucher_aceite', { p_user: f.user_id });
      if (error) throw error;
      return mensajeAceite(f, v);
    });
    if (ok) setTimeout(() => carga.recargar(), 800);
  };
  const filas = lista.map((f, i) => {
    const reciente = ofertaReciente(f);
    return {
      key: f.vehiculo_id ?? `${f.user_id}-${i}`,
      celdas: [
        <>
          {f.nombre || '—'}
          <br />
          <span className="muted cod">{f.numero || 'Sin club'}</span>
        </>,
        <>
          {tipoConEmoji(f.tipo)}
          <br />
          <b>{vehiculoTxt(f)}</b>
          <br />
          <span className="muted">
            {nombreComb(f.combustible)}
            {f.km != null ? ' · ' + nf(f.km) + ' km' : ''}
          </span>
        </>,
        f.ultimo_aceite ? mesAnio(f.ultimo_aceite) : <span className="muted">Sin dato</span>,
        f.proximo ? (
          <span className={f.proximo <= hoy ? 'neg' : ''}>{mesAnio(f.proximo)}</span>
        ) : (
          '—'
        ),
        <Contacto f={f} />,
        f.ultima_oferta ? (
          <>
            {verDia(diaAR(f.ultima_oferta))}
            {reciente && (
              <>
                <br />
                <span className="muted">(menos de 60 días)</span>
              </>
            )}
          </>
        ) : (
          '—'
        ),
        celdaAcc(
          <BotonesContacto i={i} f={f} extra={f.numero ? ' con descuento' : ''} enviar={enviar} />
        )
      ]
    };
  });
  // Opciones de un desplegable. Los eléctricos no llevan aceite: se excluyen.
  const opciones = (obj, todos) => (
    <>
      <option value="">{todos}</option>
      {Object.entries(obj)
        .filter(([k]) => k !== 'electrico')
        .map(([k, t]) => (
          <option key={k} value={k}>
            {t}
          </option>
        ))}
    </>
  );
  const tipos = Object.fromEntries(
    Object.entries(TIPOS_VEH).map(([k, [e, n]]) => [k, `${e} ${n}`])
  );
  return (
    <>
      <form className="filtros" id="aceF" onSubmit={e => e.preventDefault()}>
        <label>
          Mostrar
          <select
            name="estado"
            value={F.estado}
            onChange={e => setF({ ...F, estado: e.target.value })}
          >
            {ESTADOS_ACEITE.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tipo
          <select name="tipo" value={F.tipo} onChange={e => setF({ ...F, tipo: e.target.value })}>
            {opciones(tipos, 'Todos')}
          </select>
        </label>
        <label>
          Combustible
          <select
            name="combustible"
            value={F.combustible}
            onChange={e => setF({ ...F, combustible: e.target.value })}
          >
            {opciones(COMBUSTIBLES, 'Todos')}
          </select>
        </label>
        {cont.length > 0 && (
          <BotonCSV
            id="aceCsv"
            nombre="cambio-de-aceite.csv"
            encabezados={ENCABEZADOS_ACEITE}
            filas={filasCSVAceite(lista)}
          />
        )}
      </form>
      <EstadoVista {...carga} />
      {data && (
        <>
          <p className="muted">
            {lista.length} vehículo(s) · {cont.length} con dueños que aceptan mensajes. Se
            recomienda el cambio cada {cfg.meses_aceite} meses. Oferta: {cfg.voucher_aceite_pct}% en
            lubricantes y cambio de aceite (solo socios, una cada 60 días).
          </p>
          <Tabla
            cabeceras={[
              'Cliente',
              'Vehículo',
              'Último cambio',
              'Próximo',
              'Contacto',
              'Última oferta',
              'Ofrecer'
            ]}
            filas={filas}
            vacio={
              F.estado === 'todos'
                ? 'Todavía no hay vehículos cargados.'
                : 'No hay vehículos con ese filtro. ¡Todo al día!'
            }
          />
        </>
      )}
    </>
  );
}
