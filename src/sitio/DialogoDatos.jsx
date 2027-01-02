/*
 * VENTANA "MIS DATOS". Se arma con tres componentes:
 *   DialogoDatos    la ventana y la pregunta "¿Salir sin guardar?"
 *   ContenidoDatos  pide los datos a la base y muestra "Cargando…" o el error
 *   Formulario      las secciones 1 a 5 y el botón "Guardar mis datos"
 * La foto, los vehículos y la familia tienen sus propios archivos y se guardan por separado, al
 * instante.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { hoyAR } from '../lib/club.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA, cambiosDeDatos } from '../lib/mensajes.js';
import {
  MESES,
  mayuscula,
  pasosPerfil,
  pctPerfil,
  primerNombre,
  sugerirNombre,
  validarNacimiento
} from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';
import { celOk, nf, normalizarCel, verCel } from '../lib/utils.js';
import SeccionFoto from './DatosFoto.jsx';
import SeccionFamilia from './DatosFamilia.jsx';
import SeccionVehiculos from './DatosVehiculos.jsx';

// Dónde está cada dato dentro de "Mis datos" (sección y campo a enfocar).
const DONDE = {
  apellido: ['pfS1', '[name=apellido]'],
  tel: ['pfS1', '[name=tel]'],
  cumple: ['pfS2', '[name=dia]'],
  veh: ['pfS3', '#vehNuevo, #vehF [name=marca]'],
  benef: ['pfS4', '[name=wa]'],
  familia: ['pfS5', '#famNuevo, #pfSinFam']
};
// Lleva al cliente al dato que falta: desplaza, resalta la sección y pone el cursor en el campo.
function irAlDato(clave) {
  const [sec, campo] = DONDE[clave] || [];
  const s = sec && document.getElementById(sec)?.closest('.pf-sec');
  if (!s) return;
  s.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'center'
  });
  s.classList.remove('resaltar');
  void s.offsetWidth;
  s.classList.add('resaltar');
  (s.querySelector(campo) || document.querySelector('#datosD ' + campo))?.focus({
    preventScroll: true
  });
}

/** "Mis datos": perfil del cliente (contacto, cumpleaños, vehículos, beneficios y familia). */
export default function DialogoDatos() {
  const { user } = useAuth();
  const { datosAbierto, cerrarDatos } = usePerfil();
  const confirmar = useConfirmar();
  const sucio = useRef(false); // lo informa el formulario cuando hay cambios sin guardar
  const subSucio = useRef(false); // lo mismo, pero del vehículo o familiar que se está editando

  // Cierra "Mis datos" (preguntando si hay cambios sin guardar) y sigue con otra acción.
  const salirDeDatos = async despues => {
    if ((sucio.current || subSucio.current) && !(await confirmar(PREGUNTA.salirSinGuardar())))
      return;
    sucio.current = false;
    subSucio.current = false;
    cerrarDatos();
    despues?.();
  };
  // Esc o ✕ con cambios sin guardar: se pregunta primero.
  const intentarCerrar = () => {
    if (!sucio.current && !subSucio.current) return true;
    salirDeDatos();
    return false;
  };

  return (
    <Dialogo
      id="datosD"
      className="ancho datos-d"
      aria-labelledby="datosT"
      abierto={datosAbierto}
      onCerrar={() => {
        sucio.current = false;
        cerrarDatos();
      }}
      intentarCerrar={intentarCerrar}
    >
      {datosAbierto && user && (
        <ContenidoDatos sucio={sucio} subSucio={subSucio} salirDeDatos={salirDeDatos} />
      )}
    </Dialogo>
  );
}

/** Carga los datos al abrir y decide qué mostrar. */
function ContenidoDatos({ sucio, subSucio, salirDeDatos }) {
  const { cargar } = usePerfil();
  const [estado, setEstado] = useState({ cargando: true, error: '', vacio: false });

  // Siempre se vuelve a pedir al abrir.
  useEffect(() => {
    let vivo = true;
    cargar()
      .then(() => vivo && setEstado({ cargando: false, error: '', vacio: false }))
      .catch(e => {
        if (!vivo) return;
        if (/perfil_resumen|schema cache|does not exist/i.test(e?.message || ''))
          setEstado({ cargando: false, error: '', vacio: true });
        else setEstado({ cargando: false, error: traducirError(e), vacio: false });
      });
    return () => {
      vivo = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  let cuerpo;
  if (estado.cargando) cuerpo = <div className="empty">Cargando…</div>;
  else if (estado.vacio)
    cuerpo = (
      <Aviso tipo="empty">
        Esta sección se activa cuando la estación termine de configurarla. ¡Vuelve pronto!
      </Aviso>
    );
  else if (estado.error) cuerpo = <Aviso tipo="error">{estado.error}</Aviso>;
  else cuerpo = <Formulario sucio={sucio} subSucio={subSucio} salirDeDatos={salirDeDatos} />;
  return (
    <>
      <CabeceraDialogo id="datosT">Mis datos</CabeceraDialogo>
      <div id="datosCuerpo">{cuerpo}</div>
    </>
  );
}

// Convierte lo que viene de la base en los valores del formulario.
const valoresDe = (perfil, datos) => {
  const { nombre, apellido } = sugerirNombre(perfil);
  return {
    nombre,
    apellido,
    tel: verCel(datos?.telefono),
    dia: '',
    mes: '',
    anio: '',
    wa: !!datos?.acepta_whatsapp,
    em: !!datos?.acepta_email
  };
};

/** Formulario principal. */
function Formulario({ sucio, subSucio, salirDeDatos }) {
  const { user, perfil, actualizarPerfil } = useAuth();
  const { cfg, abrirClub } = useClub();
  const {
    datos,
    familia,
    sinFamilia,
    pasos,
    faltan,
    pct,
    esSocio,
    aplicar,
    avisoPremio,
    avisoCumple
  } = usePerfil();
  const confirmar = useConfirmar();
  const toast = useToast();
  const hoy = hoyAR();
  const inicial = useMemo(() => valoresDe(perfil, datos), []); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useRef(inicial); // lo último guardado: para saber si hay cambios sin guardar
  // Estado del formulario (ver hooks/useFormulario.js).
  const f = useFormulario(inicial);
  const [errNac, setErrNac] = useState({ msg: '', foco: '' });
  const [errOpc, setErrOpc] = useState('');
  const [msg, setMsg] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [priv, setPriv] = useState(false);
  const d = datos || {};
  const pts = cfg?.puntos_perfil || 0;
  const cumplePct = cfg?.voucher_cumple_pct || 0;
  const sug = sugerirNombre(perfil);

  // ¿Hay cambios sin guardar? Se comparan los valores actuales con los últimos guardados.
  sucio.current = JSON.stringify(f.v) !== JSON.stringify(base.current);
  // Al cerrar la ventana ya no hay nada pendiente.
  useEffect(
    () => () => {
      sucio.current = false;
    },
    [sucio]
  );

  // { clave: true } por cada paso pendiente, para marcar las secciones incompletas.
  const falta = Object.fromEntries(faltan.map(x => [x[0], true]));
  // Clase de CSS de una sección a la que le falta alguno de esos datos.
  const marca = (...c) => (c.some(k => falta[k]) ? ' falta' : '');
  // Etiqueta "Falta completar" al lado del título.
  const chip = (...c) =>
    c.some(k => falta[k]) ? (
      <>
        {' '}
        <span className="pf-falta">Falta completar</span>
      </>
    ) : null;
  const [na, nm, nd] = (d.fecha_nacimiento || '--').split('-');
  // Lleva el cursor al día, al mes o al año de nacimiento.
  const focoNac = n => document.querySelector(`#datosD [name=${n}]`)?.focus();

  // GUARDAR: valida → muestra qué cambió y pregunta → guarda en la base → avisa y actualiza la pantalla con lo que la base devolvió.
  const guardar = async e => {
    e.preventDefault();
    setErrNac({ msg: '', foco: '' });
    setErrOpc('');
    setMsg(null);
    const tel = normalizarCel(f.v.tel);
    const nombre = f.v.nombre.trim().replace(/\s+/g, ' ');
    const apellido = f.v.apellido.trim().replace(/\s+/g, ' ');
    if (
      !f.validar([
        ['nombre', nombre.length >= 2, 'Ingresa tu nombre.'],
        ['apellido', apellido.length >= 2, 'Ingresa tu apellido.'],
        [
          'tel',
          tel.length === 10,
          f.v.tel.trim()
            ? 'Revisa el número: el código de área y el celular suman 10 números (sin 0 ni 15).'
            : 'Ingresa tu celular: es obligatorio.'
        ]
      ])
    )
      return;

    // Fecha de nacimiento (si todavía no está registrada)
    let nac = d.fecha_nacimiento || null;
    if (!d.fecha_nacimiento) {
      const r = validarNacimiento(f.v, hoy);
      if (r.msg) {
        setErrNac(r);
        focoNac(r.foco);
        return;
      }
      if (r.fecha) nac = r.fecha;
    }
    if (f.v.wa && !tel) {
      setErrOpc('Para recibir beneficios por WhatsApp, ingresa tu celular arriba.');
      return;
    }
    // Solo se pregunta si hay algo distinto de lo que ya está guardado.
    const cambios = cambiosDeDatos(
      {
        nombre: perfil?.nombre,
        apellido: perfil?.apellido,
        tel: d.telefono,
        nac: d.fecha_nacimiento,
        wa: d.acepta_whatsapp,
        em: d.acepta_email
      },
      { nombre, apellido, tel, nac, wa: f.v.wa, em: f.v.em }
    );
    const fechaNueva = !!nac && !d.fecha_nacimiento;
    if (
      cambios.length &&
      !(await confirmar(PREGUNTA.datos(primerNombre({ nombre }), cambios, fechaNueva)))
    )
      return;

    setGuardando(true);
    const antes = !!d.premio_at;
    // Parámetros de la función perfil_guardar de la base.
    const params = {
      p_telefono: tel || null,
      p_nacimiento: nac,
      p_whatsapp: f.v.wa,
      p_email: f.v.em
    };
    let { data, error } = await sb.rpc('perfil_guardar', {
      ...params,
      p_nombre: nombre,
      p_apellido: apellido
    });
    let nombreGuardado = !error;
    // Si todavía no se ejecutó 09_clientes.sql, la función no acepta nombre y apellido: se guarda el resto.
    if (
      error &&
      /perfil_guardar|schema cache|function/i.test(error.message || '') &&
      error.code !== 'P0001'
    ) {
      ({ data, error } = await sb.rpc('perfil_guardar', params));
      nombreGuardado = false;
    }
    setGuardando(false);
    if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });

    if (nombreGuardado) actualizarPerfil({ nombre, apellido });
    aplicar({ datos: data.perfil, vehiculos: data.vehiculos || [] });
    const nuevos = { ...valoresDe({ nombre, apellido }, data.perfil), nombre, apellido };
    base.current = nuevos;
    f.reiniciar(nuevos);
    const completo =
      pctPerfil(
        pasosPerfil({
          perfil: nombreGuardado ? { ...perfil, nombre, apellido } : perfil,
          datos: data.perfil,
          vehiculos: data.vehiculos || [],
          familia,
          sinFamilia
        })
      ) === 100;
    if (!antes && data.perfil?.premio_at) avisoPremio(data.premio_nuevo || pts);
    else
      toast(cambios.length ? LISTO.datos(primerNombre({ nombre }), completo) : LISTO.sinCambios());
    if (data.voucher_cumple) avisoCumple(data.voucher_cumple);
  };

  // El año solo acepta números.
  const soloAnio = e => f.cambiar('anio', e.target.value.replace(/\D/g, ''));
  return (
    <>
      <div className="pf-prog">
        <div className="pf-prog-top">
          <b>{pct === 100 ? '¡Tu perfil está completo!' : `Tu perfil está al ${pct}%`}</b>
          {d.premio_at ? (
            <span className="pf-premio listo">✓ Perfil completo</span>
          ) : pts && esSocio ? (
            <span className="pf-premio">🎁 +{nf(pts)} puntos al completarlo</span>
          ) : null}
        </div>
        <div
          className="barra"
          role="progressbar"
          aria-label="Perfil completo"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <span style={{ width: `${pct}%` }} />
        </div>
        <ol className="pf-pasos">
          {pasos.map(([k, t, ok]) =>
            ok ? (
              <li className="hecho" key={k}>
                ✓ {t}
              </li>
            ) : (
              <li key={k}>
                <button
                  type="button"
                  data-ir={k}
                  aria-label={`Completar: ${t}`}
                  onClick={() => irAlDato(k)}
                >
                  {t}
                </button>
              </li>
            )
          )}
        </ol>
        {pct < 100 && (
          <button
            type="button"
            className="btn p s pf-ir"
            data-ir={faltan[0][0]}
            onClick={() => irAlDato(faltan[0][0])}
          >
            Completar lo que falta →
          </button>
        )}
        {!esSocio && (pts || cumplePct) ? (
          <p className="pf-club">
            ⭐ Súmate a La Cecilia Club para recibir{' '}
            {cumplePct ? `tu regalo de cumpleaños (${cumplePct}%)` : ''}
            {cumplePct && pts ? ' y ' : ''}
            {pts ? `${nf(pts)} puntos por completar tus datos` : ''}.{' '}
            <button
              type="button"
              className="link"
              id="pfUnirse"
              onClick={() => salirDeDatos(() => abrirClub())}
            >
              Sumarme gratis
            </button>
          </p>
        ) : null}
      </div>

      <form id="pfF" noValidate onSubmit={guardar} />
      <div className="f pf-form">
        {/* Sección 1: foto, nombre, apellido, correo y celular */}
        <section className={`pf-sec${marca('apellido', 'tel')}`} aria-labelledby="pfS1">
          <h4 id="pfS1">
            <span className="pf-num" aria-hidden="true">
              1
            </span>
            Contacto{chip('apellido', 'tel')}
          </h4>
          <SeccionFoto />
          <div className="dos">
            <Campo
              f={f}
              nombre="nombre"
              etiqueta="Nombre"
              form="pfF"
              maxLength={80}
              autoComplete="given-name"
            />
            <Campo
              f={f}
              nombre="apellido"
              etiqueta="Apellido"
              form="pfF"
              maxLength={80}
              autoComplete="family-name"
              placeholder="Completa tu apellido"
            />
          </div>
          {!perfil?.apellido && sug.apellido && (
            <small className="ayuda">
              Separamos tu nombre y apellido: revisa que estén bien y guarda.
            </small>
          )}
          <label>
            Correo electrónico
            <input
              form="pfF"
              type="email"
              className="valido"
              value={user.email}
              readOnly
              aria-describedby="pfMailAy"
            />
            <small className="ayuda" id="pfMailAy">
              Es el correo de tu cuenta (ya confirmado).
            </small>
          </label>
          <Campo
            f={f}
            nombre="tel"
            etiqueta={
              <>
                Celular (con código de área)
                <span className="oblig" aria-hidden="true">
                  *
                </span>
              </>
            }
            form="pfF"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            maxLength={25}
            required
            aria-required="true"
            placeholder="Ej.: 351 555-1234"
            ayudaId="pfTelAy"
            validar={celOk}
            mensaje="Revisa el número: el código de área y el celular suman 10 números (sin 0 ni 15)."
            formatear={v => verCel(normalizarCel(v))}
          />
          <small className="ayuda" id="pfTelAy">
            Sin el 0 ni el 15. Ejemplos: <b className="cod">351 555-1234</b> o{' '}
            <b className="cod">11 2345-6789</b>.
          </small>
        </section>

        {/* Sección 2: cumpleaños (una vez guardado, queda bloqueado) */}
        <section className={`pf-sec${marca('cumple')}`} aria-labelledby="pfS2">
          <h4 id="pfS2">
            <span className="pf-num" aria-hidden="true">
              2
            </span>
            Tu cumpleaños{chip('cumple')}
          </h4>
          {cumplePct ? (
            <p className="ayuda">
              🎂 En tu mes de cumpleaños te regalamos un <b>voucher del {cumplePct}%</b>
              {esSocio ? '' : ' (socios del club)'}.
            </p>
          ) : null}
          {d.fecha_nacimiento ? (
            <div className="pf-fijo">
              <span aria-hidden="true">🔒</span>
              <div>
                <b>
                  {Number(nd)} de {MESES[Number(nm) - 1]} de {na}
                </b>
                <small>
                  Ya está registrada. Si hay un error, pide que la corrijan en la estación.
                </small>
              </div>
            </div>
          ) : (
            <>
              <fieldset className="pf-fecha" aria-describedby="pfNacAy">
                <legend>
                  Fecha de nacimiento <span className="muted">(opcional)</span>
                </legend>
                <label>
                  Día
                  <select
                    form="pfF"
                    name="dia"
                    autoComplete="bday-day"
                    value={f.v.dia}
                    aria-invalid={errNac.foco === 'dia' ? 'true' : undefined}
                    onChange={e => f.cambiar('dia', e.target.value)}
                  >
                    <option value="">Día</option>
                    {Array.from({ length: 31 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Mes
                  <select
                    form="pfF"
                    name="mes"
                    autoComplete="bday-month"
                    value={f.v.mes}
                    aria-invalid={errNac.foco === 'mes' ? 'true' : undefined}
                    onChange={e => f.cambiar('mes', e.target.value)}
                  >
                    <option value="">Mes</option>
                    {MESES.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {mayuscula(m)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Año
                  <input
                    form="pfF"
                    name="anio"
                    inputMode="numeric"
                    autoComplete="bday-year"
                    maxLength={4}
                    placeholder="1990"
                    value={f.v.anio}
                    aria-invalid={errNac.foco === 'anio' ? 'true' : undefined}
                    onChange={soloAnio}
                  />
                </label>
              </fieldset>
              <span className="err" id="pfNacErr">
                {errNac.msg}
              </span>
              <small className="ayuda" id="pfNacAy">
                Revísala bien: por seguridad, una vez guardada no se puede cambiar desde aquí. Para
                recibir el regalo, debe estar cargada al menos 30 días antes de tu cumpleaños.
              </small>
            </>
          )}
        </section>

        {/* Sección 3: vehículos (DatosVehiculos.jsx) */}
        <section className={`pf-sec${marca('veh')}`} aria-labelledby="pfS3">
          <h4 id="pfS3">
            <span className="pf-num" aria-hidden="true">
              3
            </span>
            Mis vehículos{chip('veh')}
          </h4>
          <p className="ayuda">
            Te avisamos cuándo te toca el cambio de aceite y te enviamos ofertas para tu vehículo.
          </p>
          <SeccionVehiculos salirDeDatos={salirDeDatos} subSucio={subSucio} />
        </section>

        {/* Sección 4: por dónde quiere recibir los beneficios */}
        <section className={`pf-sec${marca('benef')}`} aria-labelledby="pfS4">
          <h4 id="pfS4">
            <span className="pf-num" aria-hidden="true">
              4
            </span>
            ¿Cómo quieres recibir tus beneficios?{chip('benef')}
          </h4>
          <label className="pf-opcion">
            <input
              form="pfF"
              type="checkbox"
              name="wa"
              checked={f.v.wa}
              onChange={e => {
                f.cambiar('wa', e.target.checked);
                setErrOpc('');
              }}
            />
            <span>
              <b>WhatsApp</b>
              <small>Saludo y regalo de cumpleaños, aviso del cambio de aceite y ofertas.</small>
            </span>
          </label>
          <label className="pf-opcion">
            <input
              form="pfF"
              type="checkbox"
              name="em"
              checked={f.v.em}
              onChange={e => f.cambiar('em', e.target.checked)}
            />
            <span>
              <b>Correo electrónico</b>
              <small>Las mismas novedades, a {user.email}.</small>
            </span>
          </label>
          <span className="err" id="pfOptErr">
            {errOpc}
          </span>
          <p className="pf-priv">
            🔒 Usamos tus datos solo para enviarte beneficios de La Cecilia. No los compartimos con
            nadie. Te escribimos como máximo 2 veces por mes y puedes cambiar esto cuando quieras.{' '}
            <button
              type="button"
              className="link"
              id="pfPrivBtn"
              aria-expanded={priv}
              aria-controls="pfPriv"
              onClick={() => setPriv(!priv)}
            >
              Más información
            </button>
          </p>
          <div className="bases" id="pfPriv" hidden={!priv}>
            <p>
              <b>Tus datos personales</b>
            </p>
            <p>
              La Cecilia Combustibles guarda tu celular, tu fecha de nacimiento, los datos de tus
              vehículos y, si los cargas, los cumpleaños de tu familia para enviarte beneficios y
              avisos relacionados con la estación, solo por los medios que elijas. Si agregas tu
              foto, sirve para que el personal te reconozca al atenderte: no es pública. Puedes ver,
              corregir o eliminar tus datos desde esta sección o pidiéndolo en la estación, de
              acuerdo con la Ley 25.326 de Protección de los Datos Personales. Completar esta
              sección es opcional y no es necesario para comprar ni para sumar puntos.
            </p>
          </div>
        </section>

        {familia && (
          <section className={`pf-sec pf-familia${marca('familia')}`} aria-labelledby="pfS5">
            <h4 id="pfS5">
              <span className="pf-num" aria-hidden="true">
                5
              </span>
              Mi familia
              {sinFamilia === null ? (
                <>
                  {' '}
                  <span className="pf-opc">Opcional</span>
                </>
              ) : (
                chip('familia')
              )}
            </h4>
            <p className="ayuda">
              🎂 Cuéntanos cuándo cumplen años tus hijos, tu pareja o tus padres y te avisamos con
              ofertas para festejarlo (tortas, bebidas, hielo y más). Los mensajes te llegan siempre
              a ti.
            </p>
            <SeccionFamilia subSucio={subSucio} />
          </section>
        )}
      </div>
      <div className="pf-pie">
        <div id="pfMsg" role="status" aria-live="polite">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <button className="btn p lg" type="submit" form="pfF" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar mis datos'}
        </button>
      </div>
    </>
  );
}
