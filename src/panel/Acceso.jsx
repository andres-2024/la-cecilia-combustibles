/*
 * INGRESO AL PANEL. También explica por qué una cuenta de cliente no puede entrar.
 */
import { useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';
import { emailOk } from '../lib/utils.js';

/** Pantalla de ingreso al panel (o el motivo por el que esta cuenta no puede entrar). */
export default function Acceso() {
  const { user, esPersonal, errorPerfil } = usePanel();
  // Campos: e = correo · p = contraseña
  const f = useFormulario({ e: '', p: '' });
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  // Ingresa con correo y contraseña. Al lograrlo, Panel.jsx se entera solo y muestra el panel.
  const enviar = async ev => {
    ev.preventDefault();
    const email = f.v.e.trim();
    if (
      !f.validar([
        ['e', emailOk(email), 'Ingresa un correo válido.'],
        ['p', f.v.p.length > 0, 'Ingresa tu contraseña.']
      ])
    )
      return;
    setOcupado(true);
    setMsg(null);
    const { error } = await sb.auth.signInWithPassword({ email, password: f.v.p });
    setOcupado(false);
    if (error) setMsg({ tipo: 'error', texto: traducirError(error) });
    else f.reiniciar({ e: '', p: '' });
  };

  // Hay sesión pero no se puede entrar: porque falló la conexión o porque no es personal.
  const sinAcceso = errorPerfil
    ? 'No pudimos comprobar tu rol. Revisa tu conexión a internet y vuelve a cargar la página.'
    : user && !esPersonal
      ? 'Tu cuenta no tiene acceso al panel de gestión. Si eres personal de la estación, pide a un super admin que te asigne un rol.'
      : '';
  const aviso = !sb
    ? {
        tipo: 'error',
        texto:
          'Supabase no está configurado. Completa las variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver README).'
      }
    : sinAcceso
      ? { tipo: 'error', texto: sinAcceso }
      : msg;
  return (
    <section id="gate">
      <h2 style={{ marginTop: 0 }}>Ingresar al panel</h2>
      <div id="gateMsg">{aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}</div>
      {sb && !user && (
        <form className="f" id="lg" noValidate onSubmit={enviar}>
          <Campo f={f} nombre="e" etiqueta="Correo" type="email" autoComplete="email" />
          <Campo f={f} nombre="p" etiqueta="Contraseña" clave autoComplete="current-password" />
          <a className="link olvide" href="index.html#recuperar">
            ¿Olvidaste tu contraseña?
          </a>
          <button className="btn p" type="submit" disabled={ocupado}>
            {ocupado ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>
      )}
    </section>
  );
}
