/*
 * "MI CUENTA": tarjetas de acceso a las funciones del cliente.
 */
import { useEffect } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import {
  IconoCamara,
  IconoCarrito,
  IconoEstrella,
  IconoLista,
  IconoPanel,
  IconoSalir,
  IconoSubir,
  IconoTicket,
  IconoUsuario
} from '../componentes/Iconos.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useCompras } from '../contextos/Compras.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useUI } from '../contextos/UI.jsx';
import { PREGUNTA } from '../lib/mensajes.js';
import { conY, primerNombre } from '../lib/perfil.js';
import { ROLES, inicialDe, nf } from '../lib/utils.js';

/** "Mi cuenta": accesos del cliente (club, datos, comprobantes, vouchers) y cierre de sesión. */
export default function DialogoCuenta() {
  const { cuenta, cerrarCuenta, abrirComprobante, verMisComprobantes } = useUI();
  const { user, perfil, esPersonal, cerrarSesion } = useAuth();
  const { disponible, abrirClub, socio, saldo, cfg, recargarSocio } = useClub();
  const { cargado, faltan, pct, premio, familia, sinFamilia, foto, abrirMisDatos } = usePerfil();

  const { pendientes, abrirMisPedidos } = useCompras();
  const confirmar = useConfirmar();

  // Siempre se recarga al abrir: el personal pudo haber sumado puntos desde la última vez.
  useEffect(() => {
    if (cuenta && disponible) recargarSocio().catch(e => console.warn('[Club]', e));
  }, [cuenta]); // eslint-disable-line react-hooks/exhaustive-deps

  const nombre = [perfil?.nombre, perfil?.apellido].filter(Boolean).join(' ') || user?.email || '';
  // Cierra esta ventana y ejecuta la acción de la tarjeta elegida.
  const ir = fn => () => {
    cerrarCuenta();
    fn();
  };

  // Tarjeta "Mis datos": qué falta, número de pendientes y leyenda al pasar el mouse.
  let resumenDatos = { texto: 'Celular, cumpleaños y vehículos', tip: undefined, aria: undefined };
  if (cargado) {
    let texto;
    let tip;
    if (faltan.length) {
      texto = `Te ${faltan.length === 1 ? 'falta 1 dato' : `faltan ${faltan.length} datos`}: ${conY(faltan.map(x => x[1].toLowerCase()))}`;
      tip = `Completa tu perfil: falta ${conY(faltan.map(x => x[3]))}.${premio ? ` ¡Ganas ${nf(premio)} puntos!` : ''}`;
    } else {
      const sumar = sinFamilia === null && familia && !familia.length; // sin la migración 13: la familia es opcional
      texto = sumar ? '✓ Perfil completo · Suma a tu familia' : '✓ Perfil completo';
      tip = sumar
        ? 'Opcional: carga los cumpleaños de tu familia y te avisamos con ofertas para festejarlos.'
        : '¡Tu perfil está completo! Gracias.';
    }
    resumenDatos = { texto, tip, aria: `Mis datos. ${texto}. ${tip}` };
  }

  return (
    <Dialogo
      id="acc"
      className="ancho cuenta"
      aria-labelledby="accT"
      abierto={cuenta}
      onCerrar={cerrarCuenta}
    >
      <CabeceraDialogo id="accT">Mi cuenta</CabeceraDialogo>
      <div className="acc-user">
        {/* La foto es un botón: lleva a "Mis datos", donde se agrega o se cambia */}
        <button
          type="button"
          className="acc-foto"
          id="accFoto"
          data-tip={foto ? 'Cambiar tu foto' : 'Agregar tu foto'}
          aria-label={foto ? 'Cambiar tu foto' : 'Agregar tu foto'}
          onClick={ir(abrirMisDatos)}
        >
          <Avatar id="accAvatar" foto={foto} inicial={inicialDe(nombre)} />
          <span className="acc-foto-ic">
            <IconoCamara />
          </span>
        </button>
        <div id="accInfo">
          <b>{nombre}</b>
          <br />
          <span className="muted">
            {user?.email} · {ROLES[perfil?.rol] || 'Cliente'}
          </span>
        </div>
      </div>
      <div className="acc-grid">
        {disponible !== false && (
          <button
            type="button"
            className="acc-card destacada"
            data-acc="club"
            onClick={ir(() => abrirClub())}
          >
            <span className="ic">
              <IconoEstrella />
            </span>
            <b>Mi Club</b>
            <small id="accClub">
              {socio ? (
                <>
                  {nf(saldo)} puntos · <span className="cod">{socio.numero}</span>
                </>
              ) : (
                `Súmate y gana ${nf(cfg?.puntos_bienvenida ?? 10)} puntos`
              )}
            </small>
          </button>
        )}
        <button
          type="button"
          className={`acc-card datos${cargado && faltan.length ? ' pendiente' : ''}`}
          data-acc="datos"
          onClick={ir(abrirMisDatos)}
          data-pend={cargado && faltan.length ? faltan.length : undefined}
          data-tip={resumenDatos.tip}
          aria-label={resumenDatos.aria}
        >
          <span className="ic">
            <IconoUsuario />
          </span>
          <b>Mis datos</b>
          <small id="accDatos">{resumenDatos.texto}</small>
          {cargado && (
            <span className={`acc-prog${pct === 100 ? ' lleno' : ''}`} aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </span>
          )}
        </button>
        <button
          type="button"
          className={`acc-card${pendientes ? ' pendiente' : ''}`}
          data-acc="pedidos"
          data-pend={pendientes || undefined}
          onClick={ir(abrirMisPedidos)}
        >
          <span className="ic">
            <IconoCarrito />
          </span>
          <b>Mis pedidos</b>
          <small id="accPedidos">
            {pendientes
              ? `${pendientes === 1 ? '1 pedido espera' : `${pendientes} pedidos esperan`} tu pago`
              : 'Estado de tus compras y cómo pagarlas'}
          </small>
        </button>
        <button
          type="button"
          className="acc-card"
          data-acc="comp"
          onClick={ir(() => abrirComprobante())}
        >
          <span className="ic">
            <IconoSubir />
          </span>
          <b>Enviar comprobante</b>
          <small>Sube la foto o el PDF de tu pago</small>
        </button>
        <button type="button" className="acc-card" data-acc="mis" onClick={ir(verMisComprobantes)}>
          <span className="ic">
            <IconoLista />
          </span>
          <b>Mis comprobantes</b>
          <small>Revisa el estado de tus pagos</small>
        </button>
        {disponible !== false && (
          <button
            type="button"
            className="acc-card"
            data-acc="vouchers"
            onClick={ir(() => abrirClub('vouchers'))}
          >
            <span className="ic">
              <IconoTicket />
            </span>
            <b>Mis vouchers</b>
            <small>Descuentos y vouchers de carga</small>
          </button>
        )}
        <a className="acc-card" id="panelLink" href="admin.html" hidden={!esPersonal}>
          <span className="ic">
            <IconoPanel />
          </span>
          <b>Panel de gestión</b>
          <small>Administración de la estación</small>
        </a>
        <button
          type="button"
          className="acc-card salir"
          data-acc="salir"
          onClick={async () => {
            if (!(await confirmar(PREGUNTA.salir(primerNombre(perfil))))) return;
            await cerrarSesion();
            cerrarCuenta();
          }}
        >
          <span className="ic">
            <IconoSalir />
          </span>
          <b>Cerrar sesión</b>
          <small>Salir de tu cuenta</small>
        </button>
      </div>
    </Dialogo>
  );
}
