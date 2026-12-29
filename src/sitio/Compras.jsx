/*
 * VENTANAS DE LAS COMPRAS DEL CLIENTE.
 *  · DialogoGracias: aparece al finalizar el pedido («¡Gracias por tu compra!»), con los datos
 *    para pagar. Desde «Mis pedidos» se abre la misma ventana, sin festejo, para pagar después.
 *  · DialogoMisPedidos: cada pedido con su estado, su pago, sus puntos y sus vouchers.
 */
import { useEffect, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Confeti from '../componentes/Confeti.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { IconoCopiar } from '../componentes/Iconos.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useCompras } from '../contextos/Compras.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useUI } from '../contextos/UI.jsx';
import {
  ESTADO_PEDIDO,
  esVoucherDeCarga,
  hayDatosDePago,
  mensajePago,
  valorVoucher,
  vouchersDelPedido
} from '../lib/compras.js';
import { WA_ESTACION } from '../lib/config.js';
import { traducirError } from '../lib/errores.js';
import { primerNombre } from '../lib/perfil.js';
import { fecha, money, nf, slug } from '../lib/utils.js';

const ESTADO_COMPROBANTE = {
  pendiente: 'Comprobante en revisión',
  aprobado: 'Comprobante aprobado',
  rechazado: 'Comprobante rechazado'
};

/* ------------------------------------------------- ¡Gracias por tu compra! */
export function DialogoGracias() {
  const { gracias, cerrarGracias } = useCompras();
  return (
    <Dialogo
      id="graciasD"
      className="gracias"
      aria-labelledby="grT"
      abierto={!!gracias}
      enfocar=".dlg-h [data-close]"
      onCerrar={cerrarGracias}
    >
      {gracias && <Gracias g={gracias} />}
    </Dialogo>
  );
}

function Gracias({ g }) {
  const { perfil } = useAuth();
  const { socio, disponible, abrirClub, cfg } = useClub();
  const { cerrarGracias, abrirMisPedidos } = useCompras();
  const festejo = g.modo !== 'pago';
  const nombre = primerNombre(perfil);
  const vouchers = g.vouchers ?? vouchersDelPedido(g.items);
  const ir = fn => () => {
    cerrarGracias();
    fn();
  };

  return (
    <>
      {festejo && <Confeti rafagas={2} />}
      <CabeceraDialogo id="grT">
        {festejo
          ? `¡Gracias por tu compra${nombre ? `, ${nombre}` : ''}!`
          : `Pagar el pedido N° ${g.id}`}
      </CabeceraDialogo>
      {festejo && (
        <p className="gr-lead">
          {g.id ? (
            <>
              Tu pedido <b>N° {g.id}</b> quedó registrado. Solo falta el pago y lo preparamos.
            </>
          ) : (
            'Tu pedido quedó registrado (modo demo).'
          )}
        </p>
      )}
      <ul className="gr-items" aria-label="Lo que compraste">
        {(g.items || []).map((i, k) => (
          <li key={k}>
            <span>
              {i.cantidad} × {i.nombre}
              {esVoucherDeCarga(i) && <small> · voucher de carga</small>}
            </span>
            <b>{money(i.precio * i.cantidad)}</b>
          </li>
        ))}
        <li className="gr-total">
          <span>Total a pagar</span>
          <b id="grTotal">{money(g.total)}</b>
        </li>
      </ul>

      {festejo && g.puntos > 0 && disponible !== false && (
        <p className="gr-extra" id="grPuntos">
          ⭐{' '}
          {socio ? (
            <>
              Cuando confirmemos el pago vas a sumar <b>{nf(g.puntos)} puntos</b> en La Cecilia
              Club. ¡Te avisamos acá mismo!
            </>
          ) : (
            <>
              Si te sumas a La Cecilia Club antes de pagar, esta compra te da{' '}
              <b>{nf(g.puntos)} puntos</b>, y {nf(cfg?.puntos_bienvenida ?? 10)} más de regalo.{' '}
              <button type="button" className="lnk" onClick={ir(() => abrirClub('objetivos'))}>
                Sumarme ahora
              </button>
            </>
          )}
        </p>
      )}
      {vouchers > 0 && (
        <p className="gr-extra" id="grVouchers">
          ⛽{' '}
          {vouchers === 1
            ? 'Tu voucher de carga llega a «Mis vouchers»'
            : `Tus ${vouchers} vouchers de carga llegan a «Mis vouchers»`}{' '}
          apenas confirmemos el pago, con su código para mostrar en la caja.
        </p>
      )}

      {g.id && <FormasDePago id={g.id} total={g.total} alPagar={cerrarGracias} />}

      <div className="gr-acc">
        <button type="button" className="btn" onClick={ir(abrirMisPedidos)}>
          Ver mis pedidos
        </button>
        <button type="button" className="btn" data-close>
          {festejo ? 'Seguir comprando' : 'Cerrar'}
        </button>
      </div>
    </>
  );
}

/** Las dos formas de pagar: transferencia (con alias y CBU, o pidiéndolos) y en la estación. */
function FormasDePago({ id, total, alPagar }) {
  const { tienda } = useCompras();
  const { abrirComprobante } = useUI();
  const toast = useToast();
  const conDatos = hayDatosDePago(tienda);
  const copiar = async (texto, que) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast({ titulo: '¡Copiado!', texto: `${que} quedó copiado. Pégalo en la app de tu banco.` });
    } catch {
      toast(`${que}: ${texto}`);
    }
  };
  const enviar = () => {
    alPagar();
    abrirComprobante(id, total);
  };

  return (
    <div className="gr-pagos">
      <h4>¿Cómo quieres pagar?</h4>
      <section className="gr-pago" aria-labelledby="grTr">
        <b id="grTr">Por transferencia</b>
        {conDatos ? (
          <>
            <dl className="gr-datos">
              {[
                ['Alias', tienda.alias],
                ['CBU / CVU', tienda.cbu]
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>
                      <code>{v}</code>
                      <button
                        type="button"
                        className="btn s"
                        aria-label={`Copiar ${k}`}
                        onClick={() => copiar(v, k === 'Alias' ? 'El alias' : 'El CBU')}
                      >
                        <IconoCopiar /> Copiar
                      </button>
                    </dd>
                  </div>
                ))}
              {tienda.titular && (
                <div>
                  <dt>Titular</dt>
                  <dd>{tienda.titular}</dd>
                </div>
              )}
              {tienda.banco && (
                <div>
                  <dt>Banco</dt>
                  <dd>{tienda.banco}</dd>
                </div>
              )}
            </dl>
            <p className="muted">
              Transfiere <b>{money(total)}</b> y envíanos el comprobante: lo revisamos y te
              avisamos.
            </p>
            <button type="button" className="btn p" data-gr-principal onClick={enviar}>
              Ya transferí: enviar comprobante
            </button>
          </>
        ) : (
          <>
            <p className="muted">Escríbenos y te pasamos los datos para transferir.</p>
            <a
              className="btn p"
              data-gr-principal
              href={`https://wa.me/${WA_ESTACION}?text=${encodeURIComponent(mensajePago(id, total))}`}
              target="_blank"
              rel="noopener"
            >
              Pedir los datos por WhatsApp
            </a>
            <button type="button" className="btn" onClick={enviar}>
              Ya transferí: enviar comprobante
            </button>
          </>
        )}
      </section>
      <section className="gr-pago" aria-labelledby="grLoc">
        <b id="grLoc">En la estación</b>
        <p className="muted">Pagas cuando retires tu pedido. Te lo tenemos listo.</p>
      </section>
    </div>
  );
}

/* --------------------------------------------------------------- Mis pedidos */
export function DialogoMisPedidos() {
  const { user } = useAuth();
  const { misPedidos, cerrarMisPedidos } = useCompras();
  return (
    <Dialogo
      id="mpD"
      className="ancho mis-pedidos"
      aria-labelledby="mpT"
      abierto={misPedidos}
      onCerrar={cerrarMisPedidos}
    >
      <CabeceraDialogo id="mpT">Mis pedidos</CabeceraDialogo>
      {misPedidos && user && <ListaPedidos />}
    </Dialogo>
  );
}

function ListaPedidos() {
  const { pedidos, comprobantes, recargar, mostrarGracias, cerrarMisPedidos } = useCompras();
  const { vouchers, consumos, verVoucher } = useClub();
  const { abrirComprobante } = useUI();
  const [estado, setEstado] = useState({ cargando: true, error: '' });

  // Siempre se vuelve a pedir al abrir: el personal pudo haber confirmado un pago.
  useEffect(() => {
    let vivo = true;
    recargar()
      .then(() => vivo && setEstado({ cargando: false, error: '' }))
      .catch(e => vivo && setEstado({ cargando: false, error: traducirError(e) }));
    return () => {
      vivo = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (estado.error) return <Aviso tipo="error">{estado.error}</Aviso>;
  if (estado.cargando && !pedidos.length) return <div className="empty">Cargando…</div>;
  if (!pedidos.length)
    return (
      <div className="empty">
        Todavía no hiciste pedidos. Elige lo que necesites en el Mini-Mercado o en la Playa y
        finaliza desde el carrito.
      </div>
    );

  return (
    <div id="mpLista">
      {pedidos.map(p => {
        const [txt, cls] = ESTADO_PEDIDO[p.estado] || [p.estado, ''];
        const comp = comprobantes.find(c => c.pedido_id === p.id); // el más nuevo
        const suyos = vouchers.filter(v => v.pedido_id === p.id && v.estado !== 'anulado');
        const pts = consumos.find(c => c.pedido_id === p.id && c.estado === 'acreditado');
        const esperan = vouchersDelPedido(p.items);
        const pagar = () => {
          cerrarMisPedidos();
          mostrarGracias({ ...p, modo: 'pago' });
        };
        return (
          <article className="mp-ped" key={p.id} data-pedido={p.id}>
            <header>
              <b>Pedido N° {p.id}</b>
              <span className={`st ${cls}`}>{txt}</span>
            </header>
            <small className="muted">
              {fecha(p.created_at)} · <b>{money(p.total)}</b>
            </small>
            <ul>
              {(p.items || []).map((i, k) => (
                <li key={k}>
                  {i.cantidad} × {i.nombre}
                </li>
              ))}
            </ul>
            {comp && (
              <p className="mp-nota">
                <span className={`st ${slug(comp.estado)}`}>{ESTADO_COMPROBANTE[comp.estado]}</span>
                {comp.estado === 'rechazado' && comp.nota && <> Motivo: {comp.nota}</>}
              </p>
            )}
            {pts && (
              <p className="mp-nota ok">
                ⭐ Sumaste <b>{nf(pts.puntos)} puntos</b> con esta compra.
              </p>
            )}
            {suyos.length > 0 && (
              <div className="mp-vouchers">
                {suyos.map(v => (
                  <div className="mp-v" key={v.codigo}>
                    <span className="pct monto">{valorVoucher(v)}</span>
                    <code>{v.codigo}</code>
                    {v.estado === 'vigente' ? (
                      <button
                        type="button"
                        className="btn s p"
                        onClick={() => verVoucher(v)}
                        data-ver-voucher={v.codigo}
                      >
                        Ver código
                      </button>
                    ) : (
                      <span className="st aprobado">Usado</span>
                    )}
                  </div>
                ))}
              </div>
            )}
            {p.estado === 'pendiente' && esperan > 0 && (
              <p className="mp-nota muted">
                ⛽ {esperan === 1 ? 'Tu voucher de carga llega' : `Tus ${esperan} vouchers llegan`}{' '}
                cuando confirmemos el pago.
              </p>
            )}
            {p.estado === 'pendiente' && (
              <div className="mp-acc">
                <button type="button" className="btn p s" data-pagar={p.id} onClick={pagar}>
                  Cómo pagar
                </button>
                {comp?.estado !== 'pendiente' && (
                  <button
                    type="button"
                    className="btn s"
                    onClick={() => {
                      cerrarMisPedidos();
                      abrirComprobante(p.id, p.total);
                    }}
                  >
                    Enviar comprobante
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
