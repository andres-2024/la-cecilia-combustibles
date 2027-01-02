/*
 * VENTANA "MI CLUB" (programa de puntos).
 *   ContenidoClub   pide los datos y decide qué mostrar
 *   Unirse          formulario para sumarse (todavía no es socio)
 *   PanelClub       tarjeta con QR y pestañas (ya es socio); cada pestaña es un componente Tab…
 *   DialogoVoucher  ventana aparte, con el código y el QR de un voucher
 * Canjes, puntos y validaciones los resuelve la base de datos con funciones club_….
 */
import logo from '../assets/logo.webp';
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import Qr from '../componentes/Qr.jsx';
import SinCortarCodigos from '../componentes/SinCortarCodigos.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import {
  CLUB_ULTIMOS,
  ESTADO_CONSUMO,
  TIPO_VOUCHER,
  diaAR,
  enRango,
  estadoVoucher,
  gruposCombustible,
  hoyAR,
  movimientos,
  pesosParaPuntos,
  porVencer,
  puntosDeTicket,
  rangoInvertido,
  sumarDias,
  verDia,
  vigente
} from '../lib/club.js';
import { traducirError } from '../lib/errores.js';
import { FALLO, LISTO, PREGUNTA } from '../lib/mensajes.js';
import { sb } from '../lib/supabase.js';
import { valorVoucher } from '../lib/compras.js';
import { digitos, money, nf, slug, uuid } from '../lib/utils.js';

// Tipos de archivo aceptados para la foto del ticket → extensión con la que se guardan.
const TIPOS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf'
};
// Peso máximo del archivo.
const MAX_MB = 5;
// Pestañas: [id, texto].
const TABS = [
  ['objetivos', 'Objetivos'],
  ['consumos', 'Consumos'],
  ['historial', 'Historial'],
  ['vouchers', 'Mis vouchers'],
  ['ticket', 'Informar un ticket']
];
// Filtros de las pestañas con listas (se conservan al pasar de una a otra).
const FILTROS_INICIALES = {
  consumos: { desde: '', hasta: '', producto: '', todo: false },
  historial: { desde: '', hasta: '', todo: false }
};

/** "Mi Club": tarjeta digital con QR, objetivos, consumos, historial, vouchers e informar un ticket. */
export default function DialogoClub() {
  const { user } = useAuth();
  const { miClub, cerrarMiClub } = useClub();
  return (
    <Dialogo
      id="clubD"
      className="ancho club-d"
      aria-labelledby="clubT"
      abierto={!!miClub}
      onCerrar={cerrarMiClub}
    >
      {miClub && user && <ContenidoClub pedido={miClub} />}
    </Dialogo>
  );
}

/** Contenido de la ventana. */
function ContenidoClub({ pedido }) {
  const club = useClub();
  const { socio, recargarSocio, disponible, cfg } = club;
  const [estado, setEstado] = useState({ cargando: true, error: '' });
  const [tab, setTab] = useState(pedido.tab);
  // Si la ventana ya estaba abierta y se pide otra pestaña (ej.: «Ver mis puntos»), se cambia.
  useEffect(() => setTab(pedido.tab), [pedido]);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);

  // Siempre se vuelve a pedir al abrir: el personal pudo haber sumado puntos desde la última vez.
  useEffect(() => {
    let vivo = true;
    recargarSocio()
      .then(() => vivo && setEstado({ cargando: false, error: '' }))
      .catch(e => vivo && setEstado({ cargando: false, error: traducirError(e) }));
    return () => {
      vivo = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cambia solo los filtros indicados de una pestaña.
  const cambiarFiltro = (clave, cambios) =>
    setFiltros(p => ({ ...p, [clave]: { ...p[clave], ...cambios } }));

  // Se elige qué mostrar, del caso más general al más específico.
  let cuerpo;
  if (disponible === false)
    cuerpo = <Aviso tipo="error">El club no está disponible por ahora. Intenta más tarde.</Aviso>;
  else if (estado.error) cuerpo = <Aviso tipo="error">{estado.error}</Aviso>;
  else if (estado.cargando || !cfg) cuerpo = <div className="empty">Cargando…</div>;
  else if (!socio && tab === 'vouchers' && club.vouchers.length)
    // Sin ser socio también puede tener vouchers (los de carga se compran en la web).
    cuerpo = (
      <>
        <TabVouchers />
        <p className="muted club-invita">
          ¿Todavía no eres socio?{' '}
          <button type="button" className="lnk" onClick={() => setTab('objetivos')}>
            Súmate a La Cecilia Club
          </button>{' '}
          y gana puntos con cada compra.
        </p>
      </>
    );
  else if (!socio)
    cuerpo = (
      <Unirse
        alUnirse={async data => {
          setTab(data.voucher ? 'vouchers' : 'objetivos');
          try {
            await recargarSocio();
          } catch (e) {
            console.warn('[Club]', e);
          }
        }}
      />
    );
  else
    cuerpo = (
      <PanelClub tab={tab} setTab={setTab} filtros={filtros} cambiarFiltro={cambiarFiltro} />
    );

  return (
    <>
      <CabeceraDialogo id="clubT">
        {socio
          ? 'Mi Club'
          : tab === 'vouchers' && club.vouchers.length
            ? 'Mis vouchers'
            : 'La Cecilia Club'}
      </CabeceraDialogo>
      <div id="clubCuerpo">{cuerpo}</div>
    </>
  );
}

/* ---------------------------------------------------------------- Unirse */
function Unirse({ alUnirse }) {
  const { cfg, productos, canjes, verVoucher, celebrando, trasFiesta } = useClub();
  const confirmar = useConfirmar();
  const toast = useToast();
  const f = useFormulario({ dni: '' });
  const [acepto, setAcepto] = useState(false);
  const [errAcepto, setErrAcepto] = useState('');
  const [bases, setBases] = useState(false);
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Valida el DNI y la aceptación de las bases, y da de alta al socio.
  const enviar = async e => {
    e.preventDefault();
    const dni = digitos(f.v.dni);
    const okDni = f.validar([
      ['dni', /^\d{7,8}$/.test(dni), 'Ingresa tu DNI: 7 u 8 números, sin puntos.']
    ]);
    setErrAcepto(acepto ? '' : 'Debes aceptar las bases y condiciones.');
    if (!okDni || !acepto) return;
    if (!(await confirmar(PREGUNTA.unirse(dni)))) return;
    setEnviando(true);
    setMsg(null);
    const { data, error } = await sb.rpc('club_unirme', { p_dni: dni });
    setEnviando(false);
    if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
    await alUnirse(data);
    // Primero el festejo por los puntos y, al cerrarlo, el voucher de regalo.
    if (!celebrando()) toast(LISTO.unirse(data.puntos, data.voucher?.porcentaje));
    if (data.voucher)
      trasFiesta(() => verVoucher(data.voucher, '¡Y hay más! Este voucher también es tu regalo:'));
  };

  const vb = cfg.voucher_bienvenida_pct;
  return (
    <div className="unirse">
      <div className="unirse-hero">
        <div className="unirse-ic" aria-hidden="true">
          ⭐
        </div>
        <div>
          <h4>
            Súmate y recibe <b>{nf(cfg.puntos_bienvenida)} puntos</b>
            {vb ? (
              <>
                {' '}
                y un <b>voucher del {vb}%</b> para tu primera carga
              </>
            ) : (
              ' de regalo'
            )}
          </h4>
          <p className="muted">
            Acumula en cada carga y compra, y canjea tus puntos por descuentos.
          </p>
        </div>
      </div>
      <ul className="beneficios">
        {productos.map(p => (
          <li key={p.codigo}>
            <b>
              {p.puntos_por_mil} {p.puntos_por_mil === 1 ? 'punto' : 'puntos'}
            </b>{' '}
            cada $1.000 en {p.nombre}
          </li>
        ))}
        {canjes.map(k => (
          <li key={k.id}>
            Canjea <b>{nf(k.puntos)} puntos</b> por un {k.nombre.toLowerCase()}
          </li>
        ))}
      </ul>
      <form className="f" id="unirseF" noValidate onSubmit={enviar}>
        <Campo
          f={f}
          nombre="dni"
          etiqueta="DNI (sin puntos)"
          inputMode="numeric"
          maxLength={10}
          autoComplete="off"
          placeholder="Ej.: 30123456"
          validar={v => /^\d{7,8}$/.test(digitos(v))}
          mensaje="Ingresa tu DNI: 7 u 8 números, sin puntos."
        />
        <label className="chk">
          <input
            type="checkbox"
            name="acepto"
            checked={acepto}
            onChange={e => {
              setAcepto(e.target.checked);
              if (e.target.checked) setErrAcepto('');
            }}
          />{' '}
          Acepto las&nbsp;
          <button
            type="button"
            className="link"
            id="verBases"
            aria-expanded={bases}
            onClick={() => setBases(!bases)}
          >
            bases y condiciones
          </button>
        </label>
        <span className="err" id="aceptoErr" style={{ marginTop: -8 }}>
          {errAcepto}
        </span>
        <div className="bases" id="bases" hidden={!bases}>
          <p>
            <b>Bases y condiciones de La Cecilia Club</b>
          </p>
          <p>
            La adhesión es gratuita y personal: cada persona puede sumarse una sola vez con su DNI.
            Al sumarte recibes {nf(cfg.puntos_bienvenida)} puntos
            {vb
              ? ` y un voucher del ${vb}% para tu primera carga de combustible, válido por ${cfg.dias_voucher_bienvenida} días y por única vez`
              : ''}
            . Se suman puntos por cada $1.000 completos de cada compra, según el producto,
            presentando la tarjeta digital o el DNI al pagar. Los puntos vencen a los{' '}
            {cfg.meses_vencimiento} meses de cada compra y no tienen valor en dinero. Los vouchers
            se generan desde tu cuenta, son válidos por {cfg.dias_voucher} días, se usan una sola
            vez y aplican a pagos en efectivo.
            {cfg.voucher_cumple_pct
              ? ` En tu mes de cumpleaños recibes un voucher del ${cfg.voucher_cumple_pct}% si cargaste tu fecha de nacimiento en «Mis datos» al menos 30 días antes (uno por año).`
              : ''}{' '}
            La Cecilia Combustibles puede modificar estas condiciones informándolo en el sitio.
          </p>
        </div>
        <div id="unirseMsg" role="status">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <button className="btn p lg" type="submit" disabled={enviando}>
          {enviando
            ? 'Sumándote…'
            : vb
              ? `Sumarme y recibir mi voucher del ${vb}%`
              : `Sumarme y recibir ${nf(cfg.puntos_bienvenida)} puntos`}
        </button>
      </form>
    </div>
  );
}

/* ----------------------------------------------------------- Panel del socio */
function PanelClub({ tab, setTab, filtros, cambiarFiltro }) {
  const { socio, lotes, consumos, saldo } = useClub();
  const { user, perfil } = useAuth();
  const nombre = perfil?.nombre || user.email;
  const venc = porVencer(lotes);
  const pendientes = consumos.filter(c => c.estado === 'pendiente').length;
  const ids = TABS.map(t => t[0]);

  // Flechas, Inicio y Fin para moverse entre las pestañas con el teclado.
  const teclas = e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const i = ids.indexOf(tab);
    const j =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? ids.length - 1
          : (i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
    setTab(ids[j]);
    requestAnimationFrame(() => document.querySelector(`#clubD [data-ctab="${ids[j]}"]`)?.focus());
  };

  return (
    <>
      <div className="club-top">
        <div className="tarjeta-club">
          <div className="tc-top">
            <img className="tc-logo" src={logo} alt="" width="34" height="34" />
            <span>La Cecilia Club</span>
          </div>
          <div className="tc-pts">
            <b>{nf(saldo)}</b>
            <small>puntos disponibles</small>
          </div>
          <div className="tc-pie">
            <div>
              <small>Socio</small>
              <b>{nombre}</b>
            </div>
            <div>
              <small>N° de socio</small>
              <b>{socio.numero}</b>
            </div>
          </div>
        </div>
        <div className="tc-qr">
          <div className="qr">
            <Qr texto={socio.numero} />
          </div>
          <small>Muestra este código (o tu DNI) al pagar para sumar puntos.</small>
        </div>
      </div>
      {venc.puntos > 0 && (
        <div className="alerta-venc" role="note">
          ⏳ <b>{nf(venc.puntos)} puntos</b> vencen el {verDia(diaAR(venc.lista[0].vence_at))}
          {venc.lista.length > 1 ? ' y en los próximos días' : ''}. ¡Aprovéchalos!
        </div>
      )}
      <div
        className="tabs club-tabs"
        role="tablist"
        aria-label="Secciones de Mi Club"
        onKeyDown={teclas}
      >
        {TABS.map(([id, t]) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-ctab={id}
            aria-selected={tab === id}
            aria-controls="clubTab"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => setTab(id)}
          >
            {t}
            {id === 'consumos' && pendientes > 0 && (
              <>
                {' '}
                <span className="badge">{pendientes}</span>
              </>
            )}
          </button>
        ))}
      </div>
      <div id="clubTab" role="tabpanel">
        {tab === 'objetivos' && <TabObjetivos setTab={setTab} />}
        {tab === 'consumos' && (
          <TabConsumos F={filtros.consumos} cambiar={c => cambiarFiltro('consumos', c)} />
        )}
        {tab === 'historial' && (
          <TabHistorial F={filtros.historial} cambiar={c => cambiarFiltro('historial', c)} />
        )}
        {tab === 'vouchers' && <TabVouchers />}
        {tab === 'ticket' && <TabTicket alEnviar={() => setTab('consumos')} />}
      </div>
    </>
  );
}

/* ------------------------------------------------------------- Objetivos */
function TabObjetivos({ setTab }) {
  const { cfg, productos, canjes, lotes, vouchers, saldo, recargarSocio, verVoucher } = useClub();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [canjeando, setCanjeando] = useState(null);
  const { base, mejor } = gruposCombustible(productos);
  const hace30 = sumarDias(diaAR(Date.now()), -30);
  const ultimos30 = lotes
    .filter(l => l.origen !== 'ajuste' && diaAR(l.created_at) >= hace30)
    .reduce((a, l) => a + l.puntos, 0);
  const proximos = lotes.filter(l => vigente(l) && l.restantes > 0).slice(0, 4);
  const paraUsar = vouchers.filter(v => v.estado === 'vigente' && vigente(v)).length;

  // Canjea puntos por un voucher: confirma, llama a la base y muestra el código.
  const canjear = async k => {
    if (!(await confirmar(PREGUNTA.canje(k, cfg.dias_voucher)))) return;
    setCanjeando(k.id);
    const { data, error } = await sb.rpc('club_canjear', { p_canje_id: k.id });
    if (error) {
      setCanjeando(null);
      return toast(FALLO(traducirError(error)));
    }
    try {
      await recargarSocio();
    } catch (e) {
      console.warn('[Club]', e);
    }
    setTab('vouchers');
    verVoucher(data);
    toast(LISTO.canje(k.puntos));
  };

  return (
    <>
      <div className="club-stats">
        <div>
          <b>{nf(saldo)}</b>
          <small>puntos disponibles</small>
        </div>
        <div>
          <b>{nf(ultimos30)}</b>
          <small>sumados en los últimos 30 días</small>
        </div>
        <div>
          <b>{nf(paraUsar)}</b>
          <small>vouchers para usar</small>
        </div>
      </div>
      <h4 className="club-h">Tus objetivos</h4>
      {canjes.length ? (
        canjes.map(k => {
          const ok = saldo >= k.puntos;
          const pct = Math.min(100, Math.round((saldo / k.puntos) * 100));
          const falta = k.puntos - saldo;
          return (
            <div className={`objetivo${ok ? ' listo' : ''}`} key={k.id}>
              <div className="obj-cab">
                <div className="pct">{k.porcentaje}%</div>
                <div className="obj-txt">
                  <b>{k.nombre}</b>
                  <small>
                    {nf(k.puntos)} puntos · {k.condicion}
                  </small>
                </div>
                <button
                  type="button"
                  className={`btn${ok ? ' p' : ''}`}
                  data-canjear={k.id}
                  disabled={!ok || canjeando !== null}
                  onClick={() => canjear(k)}
                >
                  {canjeando === k.id ? 'Canjeando…' : 'Canjear'}
                </button>
              </div>
              <div
                className="barra"
                role="progressbar"
                aria-label={`Avance hacia ${k.nombre}`}
                aria-valuemin={0}
                aria-valuemax={k.puntos}
                aria-valuenow={Math.min(saldo, k.puntos)}
              >
                <span style={{ width: `${pct}%` }} />
              </div>
              <small className="muted">
                {ok ? (
                  '¡Ya puedes canjearlo!'
                ) : (
                  <>
                    Te faltan <b>{nf(falta)} puntos</b>
                    {base && (
                      <>
                        : unos {money(pesosParaPuntos(falta, base))} en {base.nombre}
                      </>
                    )}
                    {mejor && base && mejor.puntos_por_mil > base.puntos_por_mil && (
                      <>
                        , o {money(pesosParaPuntos(falta, mejor))} en {mejor.nombre}
                      </>
                    )}
                    .
                  </>
                )}
              </small>
            </div>
          );
        })
      ) : (
        <div className="empty">Pronto habrá opciones de canje.</div>
      )}
      <h4 className="club-h">Próximos vencimientos</h4>
      {proximos.length ? (
        <ul className="venc">
          {proximos.map(l => (
            <li key={l.id}>
              <b>{nf(l.restantes)} puntos</b>{' '}
              <span className="muted">vencen el {verDia(diaAR(l.vence_at))}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No tienes puntos por vencer.</p>
      )}
    </>
  );
}

/* ----------------------------------------------- Filtros por fecha (listas) */
function Filtros({ clave, F, cambiar, children }) {
  const hay = F.desde || F.hasta || F.producto;
  const hoy = diaAR(Date.now());
  return (
    <form
      className="filtros club-fil"
      data-fil={clave}
      role="search"
      aria-label="Filtrar"
      onSubmit={e => e.preventDefault()}
    >
      <label>
        Desde
        <input
          type="date"
          name="desde"
          value={F.desde}
          max={hoy}
          onChange={e => cambiar({ desde: e.target.value })}
        />
      </label>
      <label>
        Hasta
        <input
          type="date"
          name="hasta"
          value={F.hasta}
          max={hoy}
          onChange={e => cambiar({ hasta: e.target.value })}
        />
      </label>
      {children}
      {hay && (
        <button
          type="button"
          className="btn"
          data-limpiar-fil
          onClick={() => cambiar({ desde: '', hasta: '', producto: '' })}
        >
          Limpiar filtros
        </button>
      )}
    </form>
  );
}
// Aviso cuando las fechas del filtro están al revés.
const AvisoRango = ({ F }) =>
  rangoInvertido(F) && (
    <p className="note">
      La fecha "Desde" es posterior a "Hasta": se muestran todos los registros.
    </p>
  );

/** Cantidad de registros y botón "Ver todos". */
function PieLista({ clave, F, total, mostrados, cambiar }) {
  const filtrada = F.desde || F.hasta || F.producto;
  return (
    <div className="row">
      <span className="muted">
        {mostrados === total ? total : `${mostrados} de ${total}`} registro(s)
        {filtrada ? ' con los filtros aplicados' : ''}.
      </span>
      {total > CLUB_ULTIMOS && (
        <button
          type="button"
          className="btn"
          data-ver-todo={clave}
          onClick={() => cambiar({ todo: !F.todo })}
        >
          {F.todo ? `Ver solo los últimos ${CLUB_ULTIMOS}` : `Ver los ${total}`}
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- Consumos */
function TabConsumos({ F, cambiar }) {
  const { consumos, productos } = useClub();
  // Nombre del producto a partir de su código.
  const nombre = c => productos.find(p => p.codigo === c)?.nombre || c;
  const lista = consumos.filter(
    c => enRango(c.fecha, F) && (!F.producto || c.producto === F.producto)
  );
  const ver = F.todo ? lista : lista.slice(0, CLUB_ULTIMOS);
  const acred = lista.filter(c => c.estado === 'acreditado');
  return (
    <>
      <Filtros clave="consumos" F={F} cambiar={cambiar}>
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
      </Filtros>
      <AvisoRango F={F} />
      <div className="club-stats chico">
        <div>
          <b>{money(acred.reduce((a, c) => a + Number(c.monto), 0))}</b>
          <small>consumido (acreditado)</small>
        </div>
        <div>
          <b>{nf(acred.reduce((a, c) => a + c.puntos, 0))}</b>
          <small>puntos sumados</small>
        </div>
      </div>
      {ver.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Producto</th>
                <th scope="col">Ticket</th>
                <th scope="col">Monto</th>
                <th scope="col">Puntos</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {ver.map(c => (
                <tr key={c.id}>
                  <td>{verDia(c.fecha)}</td>
                  <td>{nombre(c.producto)}</td>
                  <td>{c.ticket}</td>
                  <td>{money(c.monto)}</td>
                  <td>
                    {c.estado === 'acreditado' ? (
                      '+' + nf(c.puntos)
                    ) : (
                      <span className="muted">{nf(c.puntos)}</span>
                    )}
                  </td>
                  <td>
                    <span className={`st ${slug(c.estado)}`}>
                      {ESTADO_CONSUMO[c.estado] || c.estado}
                    </span>
                    {c.nota && (
                      <>
                        <br />
                        <span className="muted">{c.nota}</span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          {consumos.length
            ? 'No hay consumos en ese período.'
            : 'Todavía no tienes consumos. ¡Muestra tu tarjeta al pagar para empezar a sumar!'}
        </div>
      )}
      <PieLista
        clave="consumos"
        F={F}
        total={lista.length}
        mostrados={ver.length}
        cambiar={cambiar}
      />
    </>
  );
}

/* ------------------------------------------------------------- Historial */
const ICONO_MOV = { suma: '＋', canje: '🎟', vence: '⏳', anula: '✕', regalo: '🎁' };
/** Todos los movimientos de puntos (los arma movimientos(), en lib/club.js). */
function TabHistorial({ F, cambiar }) {
  const { lotes, consumos, vouchers, productos, novedad } = useClub();
  const lista = movimientos({ lotes, consumos, vouchers, productos }).filter(m =>
    enRango(m.dia, F)
  );
  const ver = F.todo ? lista : lista.slice(0, CLUB_ULTIMOS);
  const suma = lista.filter(m => m.pts > 0).reduce((a, m) => a + m.pts, 0);
  const resta = lista.filter(m => m.pts < 0).reduce((a, m) => a - m.pts, 0);
  return (
    <>
      <Filtros clave="historial" F={F} cambiar={cambiar} />
      <AvisoRango F={F} />
      <div className="club-stats chico">
        <div>
          <b className="pos">+{nf(suma)}</b>
          <small>puntos sumados</small>
        </div>
        <div>
          <b className="neg">−{nf(resta)}</b>
          <small>canjeados, vencidos o anulados</small>
        </div>
      </div>
      {ver.length ? (
        <ul className="movs">
          {ver.map((m, i) => (
            <li className={`mov ${m.tipo}`} key={i}>
              <span className="mov-ic" aria-hidden="true">
                {ICONO_MOV[m.tipo]}
              </span>
              <div>
                <b>
                  <SinCortarCodigos texto={m.texto} />
                  {novedad > 0 && m.tipo === 'suma' && m.lote > novedad && (
                    <span className="mov-nuevo">Nuevo</span>
                  )}
                </b>
                <small>{verDia(m.dia)}</small>
              </div>
              <span className={`mov-pts ${m.pts < 0 ? 'neg' : 'pos'}`}>
                {m.pts === 0 ? 'Regalo' : (m.pts > 0 ? '+' : '−') + nf(Math.abs(m.pts))}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">No hay movimientos en ese período.</div>
      )}
      <PieLista
        clave="historial"
        F={F}
        total={lista.length}
        mostrados={ver.length}
        cambiar={cambiar}
      />
    </>
  );
}

/* --------------------------------------------------------------- Vouchers */
function TabVouchers() {
  const { vouchers, verVoucher } = useClub();
  if (!vouchers.length)
    return (
      <div className="empty">
        Todavía no tienes vouchers. Los consigues canjeando puntos en la pestaña <b>Objetivos</b> o
        comprando un voucher de carga en la Playa.
      </div>
    );
  return (
    <div className="vouchers">
      {vouchers.map(v => {
        const [cls, txt] = estadoVoucher(v);
        return (
          <div className={`vch-club ${cls}`} key={v.codigo}>
            <div className={`pct${v.tipo === 'carga' ? ' monto' : ''}`}>{valorVoucher(v)}</div>
            <div className="vch-txt">
              <b>{v.nombre}</b>
              <code>{v.codigo}</code>
              <small>
                {txt} ·{' '}
                {v.tipo === 'carga'
                  ? `Comprado en la web${v.pedido_id ? ` (pedido N° ${v.pedido_id})` : ''}`
                  : TIPO_VOUCHER[v.tipo] || `${nf(v.puntos)} puntos`}
              </small>
            </div>
            {cls === 'vigente' ? (
              <button
                type="button"
                className="btn p"
                data-ver-voucher={v.codigo}
                onClick={() => verVoucher(v)}
              >
                Ver código
              </button>
            ) : (
              <span className={`st ${cls === 'usado' ? 'aprobado' : 'rechazado'}`}>
                {cls === 'usado' ? 'Usado' : cls === 'vencido' ? 'Vencido' : 'Anulado'}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Ventana con el código y el QR de un voucher (se muestra al canjear, al sumarse o desde "Ver código"). */
export function DialogoVoucher() {
  const { voucher, cerrarVoucher } = useClub();
  return (
    <Dialogo
      id="vqD"
      className="voucher-d"
      aria-labelledby="vqT"
      abierto={!!voucher}
      onCerrar={cerrarVoucher}
    >
      <CabeceraDialogo id="vqT">Tu voucher</CabeceraDialogo>
      <div id="vqCuerpo">{voucher && <CuerpoVoucher v={voucher.v} titulo={voucher.titulo} />}</div>
    </Dialogo>
  );
}

/** Código y QR de un voucher. */
function CuerpoVoucher({ v, titulo }) {
  const [cls, txt] = estadoVoucher(v);
  return (
    <>
      {titulo && (
        <p className="ok" style={{ marginTop: 0 }}>
          {titulo}
        </p>
      )}
      <div className={`voucher-ver ${cls}`}>
        <div className="v-pct">{valorVoucher(v)}</div>
        <b>{v.nombre}</b>
        <div className="qr grande">
          <Qr texto={v.codigo} />
        </div>
        <div className="v-cod">{v.codigo}</div>
        <small>
          {v.condicion} {txt}.
        </small>
        <p className="muted">
          {v.tipo === 'carga'
            ? 'Muestra este código en la caja al cargar combustible. Se puede usar una sola vez.'
            : 'Muestra este código en la caja al pagar. Se puede usar una sola vez.'}
        </p>
        <button type="button" className="btn" data-close>
          Cerrar
        </button>
      </div>
    </>
  );
}

/* ----------------------------------------------------- Informar un ticket */
function TabTicket({ alEnviar }) {
  const { cfg, productos, recargarSocio } = useClub();
  const { user } = useAuth();
  const confirmar = useConfirmar();
  const toast = useToast();
  const dias = cfg.dias_ticket;
  const hoy = hoyAR();
  const f = useFormulario({
    producto: productos[0]?.codigo || '',
    monto: '',
    ticket: '',
    fecha: hoy
  });
  // Campo del archivo (se lee a través de una ref).
  const archivo = useRef(null);
  const [errArchivo, setErrArchivo] = useState('');
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const pts = puntosDeTicket(
    Number(f.v.monto),
    productos.find(p => p.codigo === f.v.producto)
  );

  // Envía en dos pasos: sube la foto y registra el ticket. Si falla el segundo, borra la foto.
  const enviar = async e => {
    e.preventDefault();
    const file = archivo.current.files[0];
    const monto = Number(f.v.monto);
    const fecha = f.v.fecha;
    const err = !file
      ? 'Adjunta la foto o el PDF del ticket.'
      : !TIPOS[file.type]
        ? 'Solo se aceptan fotos JPG, PNG, WEBP o archivos PDF.'
        : file.size > MAX_MB * 1048576
          ? `El archivo supera los ${MAX_MB} MB.`
          : '';
    const okFecha = !!fecha && fecha <= hoy && fecha >= sumarDias(hoy, -dias);
    const ok = f.validar([
      ['monto', monto > 0 && monto <= 10000000, 'Ingresa el monto del ticket.'],
      ['ticket', f.v.ticket.replace(/\s/g, '').length >= 3, 'Ingresa el número de ticket.'],
      ['fecha', okFecha, `La fecha debe ser de los últimos ${dias} días.`]
    ]);
    setErrArchivo(err);
    if (!ok || err) {
      if (ok && err) archivo.current.focus();
      return;
    }

    const pregunta = PREGUNTA.ticket({
      producto: productos.find(p => p.codigo === f.v.producto)?.nombre,
      monto,
      ticket: f.v.ticket.trim(),
      fecha: verDia(fecha),
      puntos: pts
    });
    if (!(await confirmar(pregunta))) return;
    setEnviando(true);
    setMsg(null);
    const path = `${user.id}/${uuid()}.${TIPOS[file.type]}`;
    const up = await sb.storage
      .from('club-tickets')
      .upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) {
      setEnviando(false);
      return setMsg({ tipo: 'error', texto: traducirError(up.error) });
    }
    const { data, error } = await sb.rpc('club_reclamar_consumo', {
      p_producto: f.v.producto,
      p_monto: monto,
      p_ticket: f.v.ticket.trim(),
      p_fecha: fecha,
      p_archivo_path: path,
      p_archivo_tipo: file.type
    });
    if (error) {
      setEnviando(false);
      await sb.storage.from('club-tickets').remove([path]); // limpia el archivo si no se registró
      return setMsg({ tipo: 'error', texto: traducirError(error) });
    }
    toast(LISTO.ticket(data.puntos));
    alEnviar();
    try {
      await recargarSocio();
    } catch (e2) {
      console.warn('[Club]', e2);
    }
  };

  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        ¿Cargaste combustible o compraste y no se sumaron tus puntos? Envíanos el ticket (de los
        últimos {dias} días) y lo revisamos.
      </p>
      <form className="f" id="ticketF" noValidate onSubmit={enviar}>
        <div className="dos">
          <Campo f={f} nombre="producto" etiqueta="Producto" tipo="select">
            {productos.map(p => (
              <option key={p.codigo} value={p.codigo}>
                {p.nombre}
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
        <label>
          Foto o PDF del ticket (máx. 5 MB)
          <input
            ref={archivo}
            name="archivo"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            aria-invalid={errArchivo ? 'true' : undefined}
            onChange={() => setErrArchivo('')}
          />
          <span className="err">{errArchivo}</span>
        </label>
        <div className="estimado" id="tkEst" aria-live="polite">
          {pts > 0 || Number(f.v.monto) > 0 ? (
            <>
              Sumarías <b>{nf(pts)} puntos</b> si el ticket es aprobado.
            </>
          ) : null}
        </div>
        <div id="tkMsg" role="status">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <div className="row acciones">
          <button className="btn p" type="submit" disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar ticket'}
          </button>
        </div>
      </form>
    </>
  );
}
