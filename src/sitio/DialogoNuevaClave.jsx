/*
 * CREAR UNA NUEVA CONTRASEÑA. Se abre sola al volver desde el enlace "¿Olvidaste tu
 * contraseña?" del correo: en ese momento Supabase ya inició la sesión.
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
import { sb } from '../lib/supabase.js';

/** Nueva contraseña (al volver del enlace de recuperación del correo). */
export default function DialogoNuevaClave() {
  const { nuevaClave, cerrarNuevaClave } = useAuth();
  return (
    <Dialogo
      id="np"
      className="auth"
      aria-labelledby="npT"
      abierto={nuevaClave}
      onCerrar={cerrarNuevaClave}
      enfocar="[name=p1]"
    >
      <CabeceraDialogo id="npT">Crea tu nueva contraseña</CabeceraDialogo>
      <Formulario />
    </Dialogo>
  );
}

/** Pide la contraseña dos veces (p1 y p2) para evitar errores de tipeo. */
function Formulario() {
  const { cerrarNuevaClave } = useAuth();
  const confirmar = useConfirmar();
  const toast = useToast();
  const f = useFormulario({ p1: '', p2: '' });
  const [msg, setMsg] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // Valida que coincidan y guarda la nueva contraseña.
  const enviar = async e => {
    e.preventDefault();
    const { p1, p2 } = f.v;
    if (
      !f.validar([
        ['p1', p1.length >= 8, 'Mínimo 8 caracteres.'],
        ['p2', p1 === p2, 'Las contraseñas no coinciden.']
      ])
    )
      return;
    if (!(await confirmar(PREGUNTA.clave()))) return;
    setGuardando(true);
    const { error } = await sb.auth.updateUser({ password: p1 });
    setGuardando(false);
    if (error) return setMsg({ tipo: 'error', texto: traducirError(error) });
    cerrarNuevaClave();
    toast(LISTO.clave());
  };

  return (
    <form className="f" id="npF" noValidate onSubmit={enviar}>
      <p className="muted" style={{ margin: 0 }}>
        Elige una contraseña de al menos 8 caracteres.
      </p>
      <Campo
        f={f}
        nombre="p1"
        etiqueta="Nueva contraseña"
        clave
        minLength={8}
        required
        autoComplete="new-password"
      />
      <Campo
        f={f}
        nombre="p2"
        etiqueta="Repite la contraseña"
        clave
        minLength={8}
        required
        autoComplete="new-password"
      />
      <div id="npMsg" role="status">
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
      <div className="row">
        <button className="btn p" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
        <button className="btn" type="button" data-close>
          Cancelar
        </button>
      </div>
    </form>
  );
}
