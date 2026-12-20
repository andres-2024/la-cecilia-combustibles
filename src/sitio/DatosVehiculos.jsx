/*
 * SECCIÓN "MIS VEHÍCULOS" de "Mis datos": lista, alta, edición y borrado.
 * "editando" indica qué formulario se ve: null (ninguno), 'nuevo' o el id de un vehículo.
 */
import { useEffect, useRef, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Campo from '../componentes/Campo.jsx';
import { IconoBorrar, IconoEditar } from '../componentes/Iconos.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePerfil } from '../contextos/Perfil.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useCancelar } from '../hooks/useCancelar.js';
import { useFormulario } from '../hooks/useFormulario.js';
import { hoyAR } from '../lib/club.js';
import { traducirError } from '../lib/errores.js';
import { FALLO, GUARDADO_SIN_LISTA, LISTO, PREGUNTA } from '../lib/mensajes.js';
import {
  COMBUSTIBLES,
  MARCAS,
  MAX_VEHICULOS,
  MESES,
  TIPOS_VEH,
  estadoAceite,
  formatoKm,
  mayuscula,
  validarUltimoAceite
} from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';
import { nf } from '../lib/utils.js';

// Vehículo en una línea: "Toyota Corolla 2018".
const nombreVeh = v => [v.marca, v.modelo, v.anio].filter(Boolean).join(' ');

/** Sección "Mis vehículos": lista con aviso de cambio de aceite y formulario para agregar o editar. */
export default function SeccionVehiculos({ salirDeDatos, subSucio }) {
  const { vehiculos, cargar, avisoPremio, datos } = usePerfil();
  const { cfg } = useClub();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [editando, setEditando] = useState(null); // null | 'nuevo' | id
  const hoy = hoyAR();

  // La llama el formulario al guardar: actualiza la lista, lo cierra y avisa. "antes" dice si
  // el premio por completar el perfil ya se había entregado (para no anunciarlo dos veces).
  const guardado = async (id, antes, nombre) => {
    let data;
    try {
      data = await cargar();
    } catch (e) {
      // El dato YA se guardó; lo que falló es volver a pedir la lista. El formulario se cierra
      // igual: si quedara abierto, al tocar "Guardar" otra vez se cargaría repetido.
      console.warn('[Mis datos]', e);
      setEditando(null);
      toast(GUARDADO_SIN_LISTA);
      return;
    }
    setEditando(null);
    if (!antes && data.perfil?.premio_at && !(data.premio_nuevo > 0))
      avisoPremio(cfg?.puntos_perfil);
    else if (!(data.premio_nuevo > 0)) toast(LISTO.vehiculo(nombre, !id));
  };

  // Pregunta, borra en la base y vuelve a pedir la lista.
  const borrar = async v => {
    const nombre = [v.marca, v.modelo].filter(Boolean).join(' ');
    if (!(await confirmar(PREGUNTA.quitarVehiculo(nombre)))) return;
    const r = await sb.from('clientes_vehiculos').delete().eq('id', v.id).select('id');
    if (r.error || !r.data?.length)
      return toast(FALLO(traducirError(r.error || 'permission denied')));
    try {
      await cargar();
    } catch (e) {
      console.warn('[Mis datos]', e);
    }
    toast(LISTO.quitarVehiculo(nombre));
  };

  return (
    <div id="pfVeh">
      {vehiculos.length > 0 ? (
        <ul className="veh-lista">
          {vehiculos.map(v => {
            if (String(editando) === String(v.id))
              return (
                <li className="veh-form-li" key={v.id}>
                  <FormVehiculo
                    v={v}
                    alGuardar={guardado}
                    alCancelar={() => setEditando(null)}
                    subSucio={subSucio}
                    antes={!!datos?.premio_at}
                  />
                </li>
              );
            const [ic, tipo] = TIPOS_VEH[v.tipo] || ['🚗', v.tipo];
            const nombre = nombreVeh(v);
            const ac = estadoAceite(v, hoy, cfg?.meses_aceite || 6);
            return (
              <li className="veh" key={v.id}>
                <span className="veh-ic" aria-hidden="true">
                  {ic}
                </span>
                <div className="veh-txt">
                  <b>{nombre}</b>
                  <small>
                    {tipo} · {COMBUSTIBLES[v.combustible] || v.combustible}
                    {v.km != null ? ` · ${nf(v.km)} km` : ''}
                  </small>
                  {ac && (
                    <span className={`veh-aceite ${ac.cls}`}>
                      {ac.txt}
                      {ac.cls === 'toca' && (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="link"
                            data-ver-aceites
                            onClick={() =>
                              salirDeDatos(() =>
                                document
                                  .querySelector('#playa')
                                  ?.scrollIntoView({ behavior: 'smooth' })
                              )
                            }
                          >
                            Ver aceites
                          </button>
                        </>
                      )}
                    </span>
                  )}
                </div>
                <div className="icos" style={{ margin: 0 }}>
                  <button
                    type="button"
                    className="ico"
                    data-veh-editar={v.id}
                    data-tip="Editar vehículo"
                    aria-label={`Editar ${nombre}`}
                    onClick={() => setEditando(String(v.id))}
                  >
                    <IconoEditar />
                  </button>
                  <button
                    type="button"
                    className="ico peligro"
                    data-veh-borrar={v.id}
                    data-tip="Quitar vehículo"
                    aria-label={`Quitar ${nombre}`}
                    onClick={() => borrar(v)}
                  >
                    <IconoBorrar />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        editando !== 'nuevo' && <div className="empty chico">Todavía no cargaste vehículos.</div>
      )}
      {editando === 'nuevo' ? (
        <FormVehiculo
          v={{}}
          alGuardar={guardado}
          alCancelar={() => setEditando(null)}
          subSucio={subSucio}
          antes={!!datos?.premio_at}
        />
      ) : (
        vehiculos.length < MAX_VEHICULOS &&
        editando === null && (
          <button
            type="button"
            className="btn agregar"
            id="vehNuevo"
            onClick={() => setEditando('nuevo')}
          >
            ＋ {vehiculos.length ? 'Agregar otro vehículo' : 'Agregar mi vehículo'}
          </button>
        )
      )}
    </div>
  );
}

/**
 * Grupo de botones de opción a partir de una lista { valor: texto } o { valor: [ícono, texto]
 * }.
 */
function Opciones({ nombre, lista, valor, cambiar }) {
  return Object.entries(lista).map(([k, val]) => {
    const [ic, txt] = Array.isArray(val) ? val : ['', val];
    return (
      <label className="opt" key={k}>
        <input
          type="radio"
          name={nombre}
          value={k}
          checked={valor === k}
          onChange={() => cambiar(nombre, k)}
        />
        <span>
          {ic && <i aria-hidden="true">{ic}</i>}
          {txt}
        </span>
      </label>
    );
  });
}

/** Formulario para agregar o editar un vehículo (v = vehículo; {} si es nuevo). */
function FormVehiculo({ v, alGuardar, alCancelar, subSucio, antes }) {
  const confirmar = useConfirmar();
  const hoy = hoyAR();
  const anioHoy = Number(hoy.slice(0, 4));
  const [ua, um] = (v.ultimo_aceite || '-').split('-');
  const f = useFormulario({
    tipo: v.tipo || 'auto',
    marca: v.marca || '',
    modelo: v.modelo || '',
    anio: v.anio != null ? String(v.anio) : '',
    km: v.km != null ? nf(v.km) : '',
    combustible: v.combustible || 'nafta',
    umes: um ? String(Number(um)) : '',
    uanio: ua || ''
  });
  const cancelar = useCancelar(f.v, subSucio, alCancelar);
  const [errAceite, setErrAceite] = useState('');
  const [msg, setMsg] = useState(null);
  const [guardando, setGuardando] = useState(false);
  // Acceso al formulario real, para mover el foco.
  const ref = useRef(null);
  const elec = f.v.combustible === 'electrico';
  const anios = Array.from({ length: 6 }, (_, i) => anioHoy - i);

  // Al abrir el formulario, el foco va a la opción elegida (o a la marca) y se acerca a la vista.
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    const t = setTimeout(
      () =>
        (
          ref.current?.querySelector(':checked') || ref.current?.querySelector('[name=marca]')
        )?.focus(),
      0
    );
    return () => clearTimeout(t);
  }, []);

  // Crea la función onChange de un campo que solo acepta números, con un largo máximo.
  const soloNumeros = (n, max) => e =>
    f.cambiar(n, e.target.value.replace(/\D/g, '').slice(0, max));

  // Valida los datos y guarda (update si ya existía, insert si es nuevo).
  const enviar = async e => {
    e.preventDefault();
    setErrAceite('');
    setMsg(null);
    const marca = f.v.marca.trim();
    const anio = f.v.anio.trim();
    const km = f.v.km.replace(/\D/g, '');
    if (
      !f.validar([
        ['marca', marca.length >= 2, 'Ingresa la marca (ej.: Toyota).'],
        [
          'anio',
          !anio || (Number(anio) >= 1950 && Number(anio) <= anioHoy + 1),
          `Ingresa un año entre 1950 y ${anioHoy + 1}.`
        ],
        ['km', !km || Number(km) <= 3000000, 'Revisa los kilómetros.']
      ])
    )
      return;
    let ultimo = null;
    if (!elec) {
      const r = validarUltimoAceite({ mes: f.v.umes, anio: f.v.uanio }, hoy);
      if (r.msg) {
        setErrAceite(r.msg);
        ref.current.querySelector(`[name=${r.foco}]`)?.focus();
        return;
      }
      ultimo = r.valor;
    }
    const datos = {
      tipo: f.v.tipo,
      marca,
      modelo: f.v.modelo.trim() || null,
      anio: anio ? Number(anio) : null,
      combustible: f.v.combustible,
      km: km ? Number(km) : null,
      ultimo_aceite: elec ? null : ultimo
    };
    if (!(await confirmar(PREGUNTA.vehiculo(datos, !v.id)))) return;
    setGuardando(true);
    const r = v.id
      ? await sb.from('clientes_vehiculos').update(datos).eq('id', v.id).select('id')
      : await sb.from('clientes_vehiculos').insert(datos).select('id');
    if (r.error || !r.data?.length) {
      setGuardando(false);
      return setMsg({ tipo: 'error', texto: traducirError(r.error || 'permission denied') });
    }
    await alGuardar(v.id, antes, [marca, datos.modelo].filter(Boolean).join(' '));
  };

  return (
    <form
      className="f veh-form"
      id="vehF"
      ref={ref}
      noValidate
      onSubmit={enviar}
      data-id={v.id || ''}
    >
      <b className="veh-form-t">{v.id ? 'Editar vehículo' : 'Nuevo vehículo'}</b>
      <fieldset className="opts">
        <legend>Tipo de vehículo</legend>
        <Opciones nombre="tipo" lista={TIPOS_VEH} valor={f.v.tipo} cambiar={f.cambiar} />
      </fieldset>
      <div className="dos">
        <Campo
          f={f}
          nombre="marca"
          etiqueta="Marca"
          list="pfMarcas"
          maxLength={40}
          placeholder="Ej.: Toyota"
          autoComplete="off"
        />
        <label>
          Modelo <span className="muted">(opcional)</span>
          <input
            name="modelo"
            maxLength={60}
            value={f.v.modelo}
            placeholder="Ej.: Corolla"
            autoComplete="off"
            onChange={e => f.cambiar('modelo', e.target.value)}
          />
        </label>
      </div>
      <datalist id="pfMarcas">
        {MARCAS.map(m => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <div className="dos">
        <Campo
          f={f}
          nombre="anio"
          etiqueta={
            <>
              Año <span className="muted">(opcional)</span>
            </>
          }
          inputMode="numeric"
          maxLength={4}
          placeholder="Ej.: 2018"
          onChange={soloNumeros('anio', 4)}
        />
        <Campo
          f={f}
          nombre="km"
          etiqueta={
            <>
              Kilómetros aprox. <span className="muted">(opcional)</span>
            </>
          }
          inputMode="numeric"
          maxLength={9}
          placeholder="Ej.: 85.000"
          onChange={e => f.cambiar('km', formatoKm(e.target.value))}
        />
      </div>
      <fieldset className="opts">
        <legend>Combustible</legend>
        <Opciones
          nombre="combustible"
          lista={COMBUSTIBLES}
          valor={f.v.combustible}
          cambiar={f.cambiar}
        />
      </fieldset>
      <fieldset className="pf-fecha dos-col" id="vehAceite" hidden={elec}>
        <legend>
          Último cambio de aceite <span className="muted">(opcional)</span>
        </legend>
        <label>
          Mes
          <select name="umes" value={f.v.umes} onChange={e => f.cambiar('umes', e.target.value)}>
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
          <select name="uanio" value={f.v.uanio} onChange={e => f.cambiar('uanio', e.target.value)}>
            <option value="">Año</option>
            {anios.map(a => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
            {ua && !anios.includes(Number(ua)) && <option value={ua}>{ua}</option>}
          </select>
        </label>
      </fieldset>
      <span className="err" id="vehAceiteErr">
        {errAceite}
      </span>
      <small className="ayuda" id="vehAceiteAy" hidden={elec}>
        ¿No lo recuerdas? Déjalo vacío. Con este dato te avisamos cuándo te toca el próximo.
      </small>
      <div id="vehMsg" role="status">
        {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      </div>
      <div className="row acciones">
        <button type="button" className="btn" id="vehCancelar" onClick={cancelar}>
          Cancelar
        </button>
        <button className="btn p" type="submit" disabled={guardando}>
          {guardando ? 'Guardando…' : 'Guardar vehículo'}
        </button>
      </div>
    </form>
  );
}
