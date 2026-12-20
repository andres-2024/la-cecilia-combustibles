/*
 * SECCIÓN "MI FAMILIA" de "Mis datos": lista de familiares, alta, edición y borrado.
 * "editando" indica qué formulario se ve: null (ninguno), 'nuevo' o el id de un familiar.
 */
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import { IconoBorrar, IconoEditar } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useCancelar } from '../hooks/useCancelar.js';
import { useFormulario } from '../hooks/useFormulario.js';
import { hoyAR } from '../lib/club.js';
import { traducirError } from '../lib/errores.js';
import { FALLO, GUARDADO_SIN_LISTA, LISTO, PREGUNTA } from '../lib/mensajes.js';
import {
  MAX_FAMILIA,
  MESES,
  PARENTESCOS,
  mayuscula,
  proximoCumple,
  validarCumpleFamiliar
} from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';

/** Sección "Mi familia": cumpleaños del grupo familiar (para ofertas de festejo). Los mensajes le llegan siempre al cliente. */
export default function SeccionFamilia({ subSucio }) {
  const { familia: lista, sinFamilia, cargar, aplicar, avisoPremio } = usePerfil();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [editando, setEditando] = useState(null); // null | 'nuevo' | id
  const [bloqueada, setBloqueada] = useState(false); // mientras se guarda "No tengo familiares"
  // Casilla "No tengo familiares", para devolverle el foco después de guardar.
  const sinRef = useRef(null);
  const hoy = hoyAR();

  // La llama el formulario después de guardar: actualiza la lista y lo cierra.
  const guardado = async (id, nombre) => {
    try {
      await cargar();
    } catch (e) {
      // El dato YA se guardó; lo que falló es volver a pedir la lista. El formulario se cierra
      // igual: si quedara abierto, al tocar "Guardar" otra vez se cargaría repetido.
      console.warn('[Mis datos]', e);
      setEditando(null);
      toast(GUARDADO_SIN_LISTA);
      return;
    }
    setEditando(null);
    if (sinFamilia) aplicar({ sinFamilia: false });
    toast(LISTO.familiar(nombre, !id));
  };

  // Guarda al instante "No tengo familiares para cargar" (no depende del botón "Guardar mis datos").
  const marcarSin = async e => {
    const marcado = e.target.checked;
    if (!(await confirmar(PREGUNTA.sinFamilia(marcado)))) return;
    const antes = sinFamilia;
    aplicar({ sinFamilia: marcado }); // se ve al instante; si falla, vuelve atrás
    setBloqueada(true);
    const { data, error } = await sb.rpc('perfil_sin_familia', { p_sin: marcado });
    setBloqueada(false);
    if (error) {
      aplicar({ sinFamilia: antes });
      setTimeout(() => sinRef.current?.focus(), 0);
      return toast(FALLO(traducirError(error)));
    }
    aplicar({ sinFamilia: !!data.sin_familia });
    if (data.premio_nuevo > 0) avisoPremio(data.premio_nuevo);
    setTimeout(() => sinRef.current?.focus(), 0);
    if (!(data.premio_nuevo > 0)) toast(LISTO.sinFamilia(!!data.sin_familia));
  };

  // Pregunta, borra en la base y quita al familiar de la lista.
  const borrar = async m => {
    if (!(await confirmar(PREGUNTA.quitarFamiliar(m.nombre)))) return;
    const r = await sb.from('clientes_familia').delete().eq('id', m.id).select('id');
    if (r.error || !r.data?.length)
      return toast(FALLO(traducirError(r.error || 'permission denied')));
    aplicar({ familia: lista.filter(x => String(x.id) !== String(m.id)) });
    toast(LISTO.quitarFamiliar(m.nombre));
  };

  return (
    <div id="pfFam">
      {lista.length > 0 ? (
        <ul className="veh-lista">
          {lista.map(m => {
            if (String(editando) === String(m.id))
              return (
                <li className="veh-form-li" key={m.id}>
                  <FormFamiliar
                    m={m}
                    alGuardar={guardado}
                    alCancelar={() => setEditando(null)}
                    subSucio={subSucio}
                  />
                </li>
              );
            const [ic, par] = PARENTESCOS[m.parentesco] || ['🎈', m.parentesco];
            const px = proximoCumple(m.dia, m.mes, hoy);
            const edad = m.anio ? px.anio - m.anio : null;
            const cuando =
              px.faltan === 0
                ? '🎉 ¡Hoy es su cumpleaños!'
                : px.faltan <= 30
                  ? `🎂 Faltan ${px.faltan} día${px.faltan === 1 ? '' : 's'}`
                  : '';
            return (
              <li className="veh" key={m.id}>
                <span className="veh-ic" aria-hidden="true">
                  {ic}
                </span>
                <div className="veh-txt">
                  <b>{m.nombre}</b>
                  <small>
                    {par} · {m.dia} de {MESES[m.mes - 1]}
                    {edad != null ? ` · cumple ${edad}` : ''}
                  </small>
                  {cuando && <span className="veh-aceite toca">{cuando}</span>}
                </div>
                <div className="icos" style={{ margin: 0 }}>
                  <button
                    type="button"
                    className="ico"
                    data-fam-editar={m.id}
                    data-tip="Editar familiar"
                    aria-label={`Editar a ${m.nombre}`}
                    onClick={() => setEditando(String(m.id))}
                  >
                    <IconoEditar />
                  </button>
                  <button
                    type="button"
                    className="ico peligro"
                    data-fam-borrar={m.id}
                    data-tip="Quitar familiar"
                    aria-label={`Quitar a ${m.nombre}`}
                    onClick={() => borrar(m)}
                  >
                    <IconoBorrar />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        editando !== 'nuevo' &&
        !sinFamilia && <div className="empty chico">Todavía no cargaste familiares.</div>
      )}
      {editando === 'nuevo' ? (
        <FormFamiliar
          m={{}}
          alGuardar={guardado}
          alCancelar={() => setEditando(null)}
          subSucio={subSucio}
        />
      ) : (
        !(sinFamilia && !lista.length) &&
        lista.length < MAX_FAMILIA &&
        editando === null && (
          <button
            type="button"
            className="btn agregar"
            id="famNuevo"
            onClick={() => setEditando('nuevo')}
          >
            ＋ {lista.length ? 'Agregar otro familiar' : 'Agregar un familiar'}
          </button>
        )
      )}
      {lista.length >= MAX_FAMILIA && editando === null && (
        <p className="ayuda">Llegaste al máximo de {MAX_FAMILIA} familiares.</p>
      )}
      {/* Sin familiares cargados: primero la acción principal y, separada por un "o", la casilla para quien no tiene. */}
      {!lista.length && editando === null && sinFamilia !== null && (
        <>
          {!sinFamilia && (
            <div className="sep fam-o" aria-hidden="true">
              <span>o</span>
            </div>
          )}
          <label className="pf-opcion pf-sinfam">
            <input
              type="checkbox"
              id="pfSinFam"
              ref={sinRef}
              checked={!!sinFamilia}
              disabled={bloqueada}
              onChange={marcarSin}
            />
            <span>
              <b>No tengo familiares para cargar</b>
              <small>
                {sinFamilia
                  ? 'Listo, este paso quedó completo. Si en algún momento quieres sumar a alguien, desmarca la casilla.'
                  : 'Márcalo si vives solo/a o prefieres no cargar familiares. Puedes cambiarlo cuando quieras.'}
              </small>
            </span>
          </label>
        </>
      )}
    </div>
  );
}

/** Formulario para agregar o editar un familiar (m = familiar; {} si es nuevo). */
function FormFamiliar({ m, alGuardar, alCancelar, subSucio }) {
  const confirmar = useConfirmar();
  const hoy = hoyAR();
  const f = useFormulario({
    nombre: m.nombre || '',
    parentesco: m.parentesco || 'hijo',
    dia: m.dia ? String(m.dia) : '',
    mes: m.mes ? String(m.mes) : '',
    anio: m.anio != null ? String(m.anio) : ''
  });
  const cancelar = useCancelar(f.v, subSucio, alCancelar);
  const [acepto, setAcepto] = useState(!!m.id);
  const [errFecha, setErrFecha] = useState('');
  const [errAcepto, setErrAcepto] = useState('');
  const [msg, setMsg] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const ref = useRef(null);

  // Al abrirse, se acerca a la vista y el cursor va al nombre.
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    const t = setTimeout(() => ref.current?.querySelector('[name=nombre]')?.focus(), 0);
    return () => clearTimeout(t);
  }, []);

  // Valida en orden (nombre, fecha, autorización) y guarda.
  const enviar = async e => {
    e.preventDefault();
    setErrFecha('');
    setErrAcepto('');
    setMsg(null);
    const nombre = f.v.nombre.trim().replace(/\s+/g, ' ');
    if (!f.validar([['nombre', nombre.length >= 2, 'Escribe su nombre o apodo.']])) return;
    const fallo = validarCumpleFamiliar(f.v, hoy);
    if (fallo) {
      setErrFecha(fallo.msg);
      ref.current.querySelector(`[name=${fallo.foco}]`)?.focus();
      return;
    }
    if (!acepto) {
      setErrAcepto('Para guardarlo, confirma que tienes autorización.');
      ref.current.querySelector('[name=acepto]')?.focus();
      return;
    }
    const anio = f.v.anio.trim();
    const datos = {
      nombre,
      parentesco: f.v.parentesco,
      dia: Number(f.v.dia),
      mes: Number(f.v.mes),
      anio: anio ? Number(anio) : null
    };
    if (!(await confirmar(PREGUNTA.familiar(datos, !m.id)))) return;
    setGuardando(true);
    const { error } = await sb.rpc('familia_guardar', {
      p_id: m.id ? Number(m.id) : null,
      p_nombre: nombre,
      p_parentesco: datos.parentesco,
      p_dia: datos.dia,
      p_mes: datos.mes,
      p_anio: datos.anio,
      p_acepto: true
    });
    if (error) {
      setGuardando(false);
      return setMsg({ tipo: 'error', texto: traducirError(error) });
    }
    await alGuardar(m.id, nombre);
  };

  // Crea la función onChange de un desplegable y borra el error de la fecha.
  const sel = n => e => {
    f.cambiar(n, e.target.value);
    if (errFecha) setErrFecha('');
  };
  return (
    <form
      className="f veh-form"
      id="famF"
      ref={ref}
      noValidate
      onSubmit={enviar}
      data-id={m.id || ''}
    >
      <b className="veh-form-t">{m.id ? 'Editar familiar' : 'Nuevo familiar'}</b>
      <Campo
        f={f}
        nombre="nombre"
        etiqueta="Nombre o apodo"
        maxLength={40}
        placeholder="Ej.: Sofi"
        autoComplete="off"
        ayudaId="famNomAy"
      />
      <small className="ayuda" id="famNomAy">
        Solo el nombre: no hace falta apellido ni DNI.
      </small>
      <fieldset className="opts">
        <legend>Parentesco</legend>
        {Object.entries(PARENTESCOS).map(([k, [ic, txt]]) => (
          <label className="opt" key={k}>
            <input
              type="radio"
              name="parentesco"
              value={k}
              checked={f.v.parentesco === k}
              onChange={() => f.cambiar('parentesco', k)}
            />
            <span>
              <i aria-hidden="true">{ic}</i>
              {txt}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="pf-fecha">
        <legend>Cumpleaños</legend>
        <label>
          Día
          <select
            name="dia"
            value={f.v.dia}
            aria-invalid={errFecha ? 'true' : undefined}
            onChange={sel('dia')}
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
            name="mes"
            value={f.v.mes}
            aria-invalid={errFecha ? 'true' : undefined}
            onChange={sel('mes')}
          >
            <option value="">Mes</option>
            {MESES.map((x, i) => (
              <option key={x} value={i + 1}>
                {mayuscula(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Año <span className="muted">(opcional)</span>
          <input
            name="anio"
            inputMode="numeric"
            maxLength={4}
            placeholder="2015"
            value={f.v.anio}
            aria-invalid={errFecha ? 'true' : undefined}
            onChange={e => {
              f.cambiar('anio', e.target.value.replace(/\D/g, ''));
              if (errFecha) setErrFecha('');
            }}
          />
        </label>
      </fieldset>
      <span className="err" id="famFechaErr">
        {errFecha}
      </span>
      <small className="ayuda">
        Con el año sabemos qué edad cumple (por ejemplo, para ofertas de cumpleaños infantiles).
      </small>
      <label className="pf-opcion">
        <input
          type="checkbox"
          name="acepto"
          checked={acepto}
          onChange={e => {
            setAcepto(e.target.checked);
            setErrAcepto('');
          }}
        />
        <span>
          <b>Tengo autorización para compartir estos datos</b>
          <small>
            Si es menor de edad, soy su madre, padre o responsable. Se usan solo para enviarme
            ofertas por su cumpleaños (Ley 25.326).
          </small>
        </span>
      </label>
      <span className="err" id="famAceptoErr">
        {errAcepto}
      </span>
      <div id="famMsg" role="status">
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
      <div className="row acciones">
        <button type="button" className="btn" id="famCancelar" onClick={cancelar}>
          Cancelar
        </button>
        <button className="btn p" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar familiar'}
        </button>
      </div>
    </form>
  );
}
