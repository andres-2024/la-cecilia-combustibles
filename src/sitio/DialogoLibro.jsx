/*
 * LIBRO DE QUEJAS Y SUGERENCIAS (lo puede usar cualquier visitante, sin cuenta).
 *   1. crear_reclamo guarda el mensaje en la base y devuelve el número de seguimiento.
 *   2. La función enviar-reclamo (en el servidor) arma un PDF y lo manda por correo.
 * Si falla el paso 2 el mensaje no se pierde: el personal lo reenvía desde el panel.
 */
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useUI } from '../contextos/UI.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { sb } from '../lib/supabase.js';
import { emailOk, telOk } from '../lib/utils.js';

// Valores iniciales del formulario.
const VACIO = {
  nombre: '',
  apellido: '',
  telefono: '',
  email: '',
  tipo: 'Queja',
  sector: 'Mini-Mercado',
  detalle: ''
};

/** Libro de quejas y sugerencias (ventana emergente). Al enviar, el cliente recibe un número de seguimiento. */
export default function DialogoLibro() {
  const { libro, cerrarLibro } = useUI();
  const confirmar = useConfirmar();
  const sucio = useRef(false); // lo informa el formulario cuando hay algo escrito sin enviar
  // ✕, Esc o Cancelar con un mensaje a medio escribir: se pregunta antes de perderlo.
  const intentarCerrar = () => {
    if (!sucio.current) return true;
    confirmar(PREGUNTA.salirSinGuardar()).then(si => {
      if (si) cerrarLibro();
    });
    return false;
  };
  return (
    <Dialogo
      id="libroD"
      className="ancho"
      aria-labelledby="libroT"
      abierto={libro}
      onCerrar={cerrarLibro}
      enfocar="[name=nombre]"
      intentarCerrar={intentarCerrar}
    >
      <CabeceraDialogo id="libroT">Libro de quejas y sugerencias</CabeceraDialogo>
      <Libro sucio={sucio} />
    </Dialogo>
  );
}

/** Formulario y pantalla de éxito. */
function Libro({ sucio }) {
  const confirmar = useConfirmar();
  const toast = useToast();
  const f = useFormulario(VACIO);
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [ok, setOk] = useState(null); // { tipo, nro } cuando se envió con éxito
  const { v } = f;
  sucio.current = !ok && [v.nombre, v.apellido, v.telefono, v.email, v.detalle].some(x => x.trim());
  useEffect(
    () => () => {
      sucio.current = false;
    },
    [sucio]
  );

  // Al escribir un dato de contacto se borra el aviso "teléfono o correo" de ambos campos.
  useEffect(() => {
    f.setErrores(p => {
      const q = { ...p };
      for (const c of ['telefono', 'email']) if (/teléfono o un correo/.test(q[c] || '')) q[c] = '';
      return q;
    });
  }, [v.telefono, v.email]); // eslint-disable-line react-hooks/exhaustive-deps

  // Valida los datos, guarda el mensaje y pide el envío del PDF.
  const enviar = async e => {
    e.preventDefault();
    const nombre = v.nombre.trim();
    const apellido = v.apellido.trim();
    const tel = v.telefono.trim();
    const mail = v.email.trim().toLowerCase();
    const detalle = v.detalle.trim();
    const sinContacto = !tel && !mail;
    const valido = f.validar([
      ['nombre', nombre.length >= 2, 'Ingresa tu nombre.'],
      ['apellido', apellido.length >= 2, 'Ingresa tu apellido.'],
      [
        'telefono',
        !sinContacto && (!tel || telOk(tel)),
        sinContacto
          ? 'Ingresa un teléfono o un correo.'
          : 'Revisa el número (entre 8 y 15 dígitos).'
      ],
      [
        'email',
        !sinContacto && (!mail || emailOk(mail)),
        sinContacto ? 'Ingresa un teléfono o un correo.' : 'Ingresa un correo válido.'
      ],
      ['detalle', detalle.length >= 10, 'Escribe al menos 10 caracteres.']
    ]);
    if (!valido) return;
    if (!(await confirmar(PREGUNTA.libro(v.tipo)))) return;

    setMsg(null);
    setEnviando(true);
    let nro;
    try {
      if (sb) {
        const { data, error } = await sb.rpc('crear_reclamo', {
          p_nombre: nombre,
          p_apellido: apellido,
          p_telefono: tel || null,
          p_email: mail || null,
          p_tipo: v.tipo,
          p_sector: v.sector,
          p_detalle: detalle
        });
        if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
        nro = data;
        // Envía el PDF al correo institucional. Si fallara, el mensaje igual
        // quedó guardado y el personal puede reenviarlo desde el panel.
        try {
          const r = await Promise.race([
            sb.functions.invoke('enviar-reclamo', { body: { numero: nro } }),
            new Promise((_, rej) =>
              setTimeout(() => rej(new Error('Tiempo de espera agotado')), 20000)
            )
          ]);
          if (r.error) console.warn('[Libro de quejas] El PDF no se envió:', r.error);
        } catch (err) {
          console.warn('[Libro de quejas] El PDF no se envió:', err);
        }
      } else {
        nro =
          'LC-' +
          new Date().getFullYear() +
          '-' +
          String(Math.floor(Math.random() * 1e6)).padStart(6, '0') +
          ' (demo)';
      }
    } finally {
      setEnviando(false);
    }
    setOk({ tipo: v.tipo.toLowerCase(), nro });
    toast(LISTO.libro(v.tipo));
  };

  if (ok) {
    return (
      <div id="libroOk" className="exito" role="status">
        <div className="check" aria-hidden="true">
          ✓
        </div>
        <h3>¡Mensaje enviado con éxito!</h3>
        <p>
          Recibimos tu <span id="libroTipo">{ok.tipo}</span>. Tu número de seguimiento es:
        </p>
        <p className="nro" id="libroNro">
          {ok.nro}
        </p>
        <p className="muted">Guárdalo para cualquier consulta sobre tu mensaje.</p>
        <button type="button" className="btn p" data-close autoFocus>
          Cerrar
        </button>
      </div>
    );
  }
  return (
    <form className="f" id="libroF" noValidate onSubmit={enviar}>
      <p className="muted" style={{ margin: 0 }}>
        Los campos con <b>*</b> son obligatorios. Deja al menos un <b>teléfono o correo</b> para
        poder responderte.
      </p>
      <div className="dos">
        <Campo
          f={f}
          nombre="nombre"
          etiqueta="Nombre *"
          required
          maxLength={80}
          autoComplete="given-name"
        />
        <Campo
          f={f}
          nombre="apellido"
          etiqueta="Apellido *"
          required
          maxLength={80}
          autoComplete="family-name"
        />
      </div>
      <div className="dos">
        <Campo
          f={f}
          nombre="telefono"
          etiqueta="Teléfono"
          type="tel"
          inputMode="tel"
          maxLength={25}
          autoComplete="tel"
          placeholder="Ej.: 3772 406053"
        />
        <Campo
          f={f}
          nombre="email"
          etiqueta="Correo electrónico"
          type="email"
          maxLength={120}
          autoComplete="email"
          placeholder="tu@correo.com"
        />
      </div>
      <div className="dos">
        <Campo f={f} nombre="tipo" etiqueta="Tipo *" tipo="select">
          <option>Queja</option>
          <option>Sugerencia</option>
          <option>Felicitación</option>
        </Campo>
        <Campo f={f} nombre="sector" etiqueta="Sector *" tipo="select">
          <option>Mini-Mercado</option>
          <option>Playa de combustibles</option>
        </Campo>
      </div>
      <Campo
        f={f}
        nombre="detalle"
        etiqueta="Detalle *"
        tipo="textarea"
        rows={5}
        required
        minLength={10}
        maxLength={2000}
        placeholder="Cuéntanos qué pasó, cuándo y dónde."
        extra={
          <small className="cont" id="libroCont">
            {v.detalle.length} / 2000
          </small>
        }
      />
      <div id="libroMsg" role="status">
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
      <div className="row acciones">
        <button type="button" className="btn" id="libroCancelar" disabled={enviando} data-close>
          Cancelar
        </button>
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
    </form>
  );
}
