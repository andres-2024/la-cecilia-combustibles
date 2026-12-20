/*
 * VENTANA DE INGRESO. Un solo formulario con tres modos: ingresar ('in'), crear cuenta ('up')
 * y recuperar la contraseña ('rec'). Según el modo se muestran u ocultan los campos.
 * Campos: n = nombre · a = apellido · e = correo · t = celular · p = contraseña
 */
import { useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { URL_SITIO, sb } from '../lib/supabase.js';
import { celOk, emailOk, normalizarCel, verCel } from '../lib/utils.js';

// Textos de cada modo de la ventana: ingresar, registrarse ("Soy Nuevo") y recuperar contraseña.
const MODOS = {
  in: {
    titulo: 'Ingresar',
    enviar: 'Ingresar',
    sep: '¿Primera vez en La Cecilia?',
    cambio: 'Soy Nuevo',
    va: 'up'
  },
  up: {
    titulo: 'Crear cuenta',
    enviar: 'Crear mi cuenta',
    sep: '¿Ya tienes cuenta?',
    cambio: 'Ya tengo cuenta',
    va: 'in',
    ayuda: 'Completa tus datos. La contraseña debe tener al menos 8 caracteres.'
  },
  rec: {
    titulo: 'Recuperar contraseña',
    enviar: 'Enviar enlace',
    sep: '¿La recordaste?',
    cambio: 'Volver a ingresar',
    va: 'in',
    ayuda:
      'Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva contraseña.'
  }
};
// Mensaje de error del celular.
const MSG_CEL = 'Revisa el número: código de área y celular suman 10 números (sin 0 ni 15).';

/** Ingresar / crear cuenta / recuperar contraseña. */
export default function DialogoLogin() {
  const { login, cerrarLogin } = useAuth();
  return (
    <Dialogo
      id="ld"
      className="auth"
      aria-labelledby="ldT"
      abierto={login.abierto}
      onCerrar={cerrarLogin}
      enfocar="[name=e]"
    >
      <Formulario inicial={login} />
    </Dialogo>
  );
}

/** Formulario con los tres modos. */
function Formulario({ inicial }) {
  const { ingresoListo } = useAuth();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [modo, setModo] = useState(inicial.modo);
  const [msg, setMsg] = useState(inicial.msg);
  const [enviando, setEnviando] = useState(false);
  const f = useFormulario({ n: '', a: '', e: '', t: '', p: '' });
  const M = MODOS[modo];

  // Pasa de un modo a otro sin perder lo escrito.
  const cambiarModo = nuevo => {
    setModo(nuevo);
    setMsg(null);
    f.limpiarErrores();
    f.enfocar(nuevo === 'up' ? 'n' : 'e');
  };

  // Valida, llama a Supabase según el modo y muestra el resultado.
  const enviar = async e => {
    e.preventDefault();
    const email = f.v.e.trim();
    const password = f.v.p;
    const nombre = f.v.n.trim();
    const apellido = f.v.a.trim();
    const telefono = normalizarCel(f.v.t);
    const reglas = [['e', emailOk(email), 'Ingresa un correo válido.']];
    if (modo === 'up')
      reglas.push([
        't',
        telefono.length === 10,
        f.v.t.trim() ? MSG_CEL : 'Ingresa tu celular: es obligatorio.'
      ]);
    if (modo !== 'rec') reglas.push(['p', password.length >= 8, 'Mínimo 8 caracteres.']);
    if (modo === 'up')
      reglas.unshift(
        ['n', nombre.length > 1, 'Ingresa tu nombre.'],
        ['a', apellido.length > 1, 'Ingresa tu apellido.']
      );
    if (!f.validar(reglas)) return;
    if (!sb)
      return setMsg({
        tipo: 'empty',
        texto: 'La base de datos aún no está configurada (modo demo).'
      });

    // Al crear la cuenta se muestran los datos: un correo mal escrito impide activarla.
    if (
      modo === 'up' &&
      !(await confirmar(PREGUNTA.crearCuenta({ nombre, apellido, email, tel: telefono })))
    )
      return;
    setEnviando(true);
    let r;
    if (modo === 'in') r = await sb.auth.signInWithPassword({ email, password });
    else if (modo === 'up')
      r = await sb.auth.signUp({
        email,
        password,
        options: { data: { nombre, apellido, telefono }, emailRedirectTo: URL_SITIO }
      });
    else r = await sb.auth.resetPasswordForEmail(email, { redirectTo: URL_SITIO });
    setEnviando(false);

    if (r.error) return setMsg({ tipo: 'error', texto: traducirError(r.error) });
    if (modo === 'rec') {
      // No se indica si el correo existe o no (protege la privacidad de los clientes).
      return setMsg({
        tipo: 'ok',
        texto:
          'Si ese correo tiene una cuenta, te enviamos un enlace para crear una nueva contraseña. Revisa tu bandeja de entrada y el correo no deseado.'
      });
    }
    if (modo === 'up') {
      // Si el correo ya tiene una cuenta, Supabase no da error: devuelve un usuario sin identidades.
      if (
        r.data.user &&
        Array.isArray(r.data.user.identities) &&
        r.data.user.identities.length === 0
      ) {
        setModo('in');
        return setMsg({
          tipo: 'empty',
          texto: `${email} ya tiene una cuenta. Ingresa con tu contraseña o usa «¿Olvidaste tu contraseña?».`
        });
      }
      if (!r.data.session) {
        // Se muestra el correo para que el cliente note si lo escribió mal.
        f.reiniciar();
        toast(LISTO.cuentaPorConfirmar());
        return setMsg({
          tipo: 'ok',
          texto: (
            <>
              Te enviamos un correo a <b>{email}</b> para confirmar tu cuenta. Después, vuelve e
              ingresa.
              <br />
              <span style={{ fontSize: 13 }}>
                ¿No es tu correo? Vuelve a registrarte con el correo correcto.
              </span>
            </>
          )
        });
      }
      toast(LISTO.cuenta(nombre));
    }
    ingresoListo();
  };

  return (
    <>
      <CabeceraDialogo id="ldT">{M.titulo}</CabeceraDialogo>
      <form className="f" id="lg" noValidate onSubmit={enviar}>
        <p className="muted" id="lgAyuda" style={{ margin: 0 }} hidden={!M.ayuda}>
          {M.ayuda || ''}
        </p>
        <div className="dos" id="lgN" hidden={modo !== 'up'}>
          <Campo f={f} nombre="n" etiqueta="Nombre" maxLength={80} autoComplete="given-name" />
          <Campo f={f} nombre="a" etiqueta="Apellido" maxLength={80} autoComplete="family-name" />
        </div>
        <Campo
          f={f}
          nombre="e"
          etiqueta="Correo"
          type="email"
          required
          autoComplete="email"
          validar={emailOk}
          mensaje="Ingresa un correo válido (ej.: nombre@gmail.com)."
        />
        <Campo
          f={f}
          nombre="t"
          etiqueta="Celular (con código de área)"
          idEtiqueta="lgTel"
          oculto={modo !== 'up'}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          maxLength={25}
          placeholder="Ej.: 351 555-1234"
          validar={celOk}
          mensaje={MSG_CEL}
          formatear={v => verCel(normalizarCel(v))}
          ayudaId="lgTelAy"
          ayuda="Sin el 0 ni el 15. Lo usamos solo para avisarte de tus pedidos y beneficios."
        />
        <Campo
          f={f}
          nombre="p"
          etiqueta="Contraseña"
          idEtiqueta="lgP"
          oculto={modo === 'rec'}
          clave
          minLength={8}
          required
          autoComplete={modo === 'up' ? 'new-password' : 'current-password'}
        />
        <button
          type="button"
          className="link olvide"
          id="olvide"
          hidden={modo !== 'in'}
          onClick={() => cambiarModo('rec')}
        >
          ¿Olvidaste tu contraseña?
        </button>
        <div id="lgMsg" role="status">
          {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
        </div>
        <div className="row">
          <button className="btn p" type="submit" id="lgSubmit" disabled={enviando}>
            {enviando ? 'Un momento…' : M.enviar}
          </button>
          <button className="btn" type="button" data-close>
            Cancelar
          </button>
        </div>
      </form>
      <div className="sep">
        <span id="lgSep">{M.sep}</span>
      </div>
      <button type="button" className="btn grande" id="lgCambio" onClick={() => cambiarModo(M.va)}>
        {M.cambio}
      </button>
    </>
  );
}
