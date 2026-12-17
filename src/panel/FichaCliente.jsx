/*
 * FICHA COMPLETA DE UN CLIENTE, con botones para pasar al anterior o al siguiente.
 */
import { useEffect } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import { IconoChat, IconoCopiar, IconoCorreo } from '../componentes/Iconos.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFotos } from '../hooks/useFotos.js';
import {
  cumpleTxt,
  edad,
  faltantesCliente,
  inicial,
  mesAnio,
  nomCompleto
} from '../lib/clientes.js';
import { hoyAR } from '../lib/club.js';
import { COMBUSTIBLES, MESES, PARENTESCOS, TIPOS_VEH } from '../lib/perfil.js';
import { ROLES, fecha, nf, verCel } from '../lib/utils.js';

// Renglón "etiqueta: valor".
const Dato = ({ k, children }) => (
  <div className="ficha-dato">
    <span>{k}</span>
    {children}
  </div>
);
// Sí (verde) o No (gris).
const Sino = ({ v }) => (v ? <b className="pos">Sí</b> : <span className="muted">No</span>);

/** Botón que copia un dato al portapapeles. */
function Copiar({ valor, que }) {
  const toast = useToast();
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      toast('Copiado: ' + valor);
    } catch {
      toast('No se pudo copiar. Selecciónalo y cópialo a mano.');
    }
  };
  return (
    <button
      type="button"
      className="ico chico"
      data-copiar={valor}
      data-tip={`Copiar ${que}`}
      aria-label={`Copiar ${que}`}
      onClick={copiar}
    >
      <IconoCopiar />
    </button>
  );
}

/**
 * Ficha completa de un cliente (ventana #fichaD) con navegación anterior / siguiente (también con las flechas del teclado).
 *   lista: clientes que cumplen los filtros · i: posición actual · familia: { [user_id]: [miembros] }
 */
export default function FichaCliente({ lista, i, setI, familia }) {
  const n = lista.length;
  // El % n da la vuelta a la lista: después del último viene el primero.
  const pos = ((i % n) + n) % n;
  const c = lista[pos];
  // Va a otra posición de la lista.
  const ir = k => setI(((k % n) + n) % n);
  const { fotos } = useFotos([c?.user_id]);
  // Al cambiar de cliente, la ventana vuelve arriba.
  useEffect(() => {
    document.getElementById('fichaD')?.scrollTo?.(0, 0);
  }, [pos]);
  if (!c) return null;

  const fam = familia[c.user_id] || [];
  const falta = faltantesCliente(c);
  const anios = edad(c.fecha_nacimiento, hoyAR());
  // Flechas ← → del teclado (salvo que se esté escribiendo en un campo).
  const teclas = e => {
    if (e.target.matches('input,textarea,select')) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      ir(pos + 1);
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      ir(pos - 1);
    }
  };
  return (
    <div onKeyDown={teclas}>
      <div className="dlg-h">
        <h3 id="fichaT">Ficha del cliente</h3>
        <button type="button" className="x" data-close aria-label="Cerrar">
          ✕
        </button>
      </div>
      <div id="fichaCuerpo">
        <div className="ficha-cab">
          <Avatar foto={fotos[c.user_id]} inicial={inicial(c)} />
          <div>
            <b className="ficha-nom">{nomCompleto(c)}</b>
            <small>
              {c.numero ? (
                <>
                  Socio <b>{c.numero}</b>
                </>
              ) : (
                'No es socio del club'
              )}
              {c.rol !== 'cliente' ? ` · ${ROLES[c.rol] || c.rol}` : ''} · Cliente desde el{' '}
              {fecha(c.alta).split(',')[0]}
            </small>
          </div>
          {c.numero && (
            <div className="ficha-pts">
              <b>{nf(c.saldo)}</b>
              <small>puntos</small>
            </div>
          )}
        </div>
        {falta.length > 0 && (
          <p className="ficha-aviso">
            ⚠️ Le falta: <b>{falta.join(', ')}</b>. Puedes pedírselo cuando venga a la estación.
          </p>
        )}
        <div className="ficha-grid">
          <section className="ficha-sec">
            <h4>Contacto</h4>
            <Dato k="Celular">
              {c.telefono ? (
                <>
                  <b>{verCel(c.telefono)}</b>
                  <Copiar valor={verCel(c.telefono)} que="celular" />
                </>
              ) : (
                <span className="muted">Sin celular</span>
              )}
            </Dato>
            <Dato k="Correo">
              {c.email ? (
                <>
                  <b className="corta">{c.email}</b>
                  <Copiar valor={c.email} que="correo" />
                </>
              ) : (
                <span className="muted">—</span>
              )}
            </Dato>
            <div className="ficha-acc">
              {c.telefono && (
                <a
                  className="btn s wa-btn"
                  href={`https://wa.me/549${c.telefono}`}
                  target="_blank"
                  rel="noopener"
                >
                  <IconoChat /> WhatsApp
                </a>
              )}
              {c.email && (
                <a className="btn s" href={`mailto:${c.email}`}>
                  <IconoCorreo /> Correo
                </a>
              )}
            </div>
            <small className="muted">
              Acepta promociones por WhatsApp: <Sino v={c.acepta_whatsapp} /> · por correo:{' '}
              <Sino v={c.acepta_email} />
            </small>
          </section>
          <section className="ficha-sec">
            <h4>La Cecilia Club</h4>
            {c.numero ? (
              <>
                <Dato k="N° de socio">
                  <b>{c.numero}</b>
                  <Copiar valor={c.numero} que="N° de socio" />
                </Dato>
                <Dato k="DNI">
                  <b>{c.dni}</b>
                </Dato>
                <Dato k="Puntos">
                  <b>{nf(c.saldo)}</b>
                </Dato>
              </>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Todavía no se sumó al club. Invítalo: recibe puntos y un voucher de bienvenida.
              </p>
            )}
          </section>
          <section className="ficha-sec">
            <h4>Cumpleaños y familia</h4>
            <Dato k="Cumpleaños">
              {c.fecha_nacimiento ? (
                <>
                  <b>{cumpleTxt(c.fecha_nacimiento)}</b>
                  {anios != null && <span className="muted">({anios} años)</span>}
                </>
              ) : (
                <span className="muted">Sin cargar</span>
              )}
            </Dato>
            {fam.length ? (
              <ul className="ficha-lista">
                {fam.map((m, k) => (
                  <li key={k}>
                    <b>{m.nombre}</b>{' '}
                    <span className="muted">
                      {PARENTESCOS[m.parentesco]?.[1] || m.parentesco} · {m.dia} de{' '}
                      {MESES[m.mes - 1]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Sin familiares cargados.
              </p>
            )}
          </section>
          <section className="ficha-sec">
            <h4>Vehículos</h4>
            {c.vehiculos.length ? (
              <ul className="ficha-lista">
                {c.vehiculos.map((v, k) => (
                  <li key={k}>
                    <b>
                      {TIPOS_VEH[v.tipo]?.[0] ?? v.tipo}{' '}
                      {[v.marca, v.modelo, v.anio].filter(Boolean).join(' ')}
                    </b>
                    <span className="muted">
                      {COMBUSTIBLES[v.combustible] || v.combustible}
                      {v.km != null ? ` · ${nf(v.km)} km` : ''}
                      {v.ultimo_aceite ? ` · último aceite: ${mesAnio(v.ultimo_aceite)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Sin vehículos cargados.
              </p>
            )}
          </section>
          <section className="ficha-sec">
            <h4>Actividad</h4>
            <Dato k="Pedidos web">
              <b>{nf(c.pedidos)}</b>
            </Dato>
            <Dato k="Alta">
              <b>{fecha(c.alta)}</b>
            </Dato>
          </section>
        </div>
      </div>
      <div className="ficha-pie">
        <button
          type="button"
          className="btn"
          data-nav="-1"
          disabled={n < 2}
          onClick={() => ir(pos - 1)}
        >
          ‹ Anterior
        </button>
        <span className="muted" id="fichaPos">
          {pos + 1} de {n}
        </span>
        <button
          type="button"
          className="btn"
          data-nav="1"
          disabled={n < 2}
          onClick={() => ir(pos + 1)}
        >
          Siguiente ›
        </button>
      </div>
    </div>
  );
}
