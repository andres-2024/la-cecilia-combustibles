/*
 * AVISO "AGREGA TU CELULAR", para cuentas viejas que no lo tienen.
 * Cuándo se muestra lo decide contextos/Perfil.jsx (pedirCelular).
 */
import { useState } from 'react';
import Campo from '../componentes/Campo.jsx';
import Dialogo from '../componentes/Dialogo.jsx';
import { useAuth } from '../contextos/Auth.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFormulario } from '../hooks/useFormulario.js';
import { traducirError } from '../lib/errores.js';
import { LISTO, PREGUNTA } from '../lib/mensajes.js';
import { primerNombre } from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';
import { celOk, normalizarCel, verCel } from '../lib/utils.js';

/** Aviso "Agrega tu celular" para cuentas anteriores sin celular. "Ahora no" lo pospone 7 días (en este navegador). */
export default function DialogoCelular() {
  const { pedirCel, posponerCelular } = usePerfil();
  return (
    <Dialogo
      id="celD"
      className="cf cf-info cel-d"
      aria-labelledby="celT"
      aria-describedby="celX"
      abierto={pedirCel}
      enfocar="input"
      onCerrar={() => {}}
      intentarCerrar={() => {
        posponerCelular();
        return true;
      }}
    >
      {pedirCel && <Formulario />}
    </Dialogo>
  );
}

/** Un solo campo, con validación en vivo. */
function Formulario() {
  const { perfil } = useAuth();
  const { aplicar, cerrarPedirCel, posponerCelular } = usePerfil();
  const confirmar = useConfirmar();
  const toast = useToast();
  const f = useFormulario({ tel: '' });
  const [msgError, setMsgError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const nombre = primerNombre(perfil);

  // Valida y guarda el celular.
  const enviar = async e => {
    e.preventDefault();
    setMsgError('');
    const tel = normalizarCel(f.v.tel);
    if (
      !f.validar([
        [
          'tel',
          tel.length === 10,
          f.v.tel.trim()
            ? 'Revisa el número: código de área y celular suman 10 números (sin 0 ni 15).'
            : 'Ingresa tu celular.'
        ]
      ])
    )
      return;
    if (!(await confirmar(PREGUNTA.celular(tel)))) return;
    setGuardando(true);
    const { data, error } = await sb.rpc('perfil_guardar_celular', { p_telefono: tel });
    setGuardando(false);
    if (error) return setMsgError(traducirError(error));
    aplicar({ datos: data.perfil });
    cerrarPedirCel();
    toast(LISTO.celular());
  };

  return (
    <form className="f" noValidate style={{ maxWidth: 'none' }} onSubmit={enviar}>
      <div className="cf-cab">
        <span className="cf-ico" aria-hidden="true">
          📱
        </span>
        <h3 id="celT">{nombre ? `${nombre}, agrega` : 'Agrega'} tu celular</h3>
      </div>
      <p id="celX" className="cf-txt">
        Lo usamos para avisarte de tus pedidos, tu cumpleaños y los beneficios del club. No lo
        compartimos con nadie.
      </p>
      <Campo
        f={f}
        nombre="tel"
        etiqueta="Celular (con código de área)"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        maxLength={25}
        placeholder="Ej.: 351 555-1234"
        required
        aria-required="true"
        validar={celOk}
        mensaje="Revisa el número: código de área y celular suman 10 números (sin 0 ni 15)."
        formatear={v => verCel(normalizarCel(v))}
        extra={
          <small className="ayuda">
            Sin el 0 ni el 15. Ejemplos: <b>351 555-1234</b> o <b>11 2345-6789</b>.
          </small>
        }
      />
      {msgError && (
        <span className="err" aria-live="polite">
          {msgError}
        </span>
      )}
      <div className="cf-acc">
        <button type="button" className="btn" value="no" onClick={posponerCelular}>
          Ahora no
        </button>
        <button type="submit" className="btn p" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar celular'}
        </button>
      </div>
    </form>
  );
}
