/*
 * CLIENTES: lista con buscador y filtros. Al tocar un cliente se abre FichaCliente.jsx.
 * El super admin ve además un tacho para eliminar clientes (pregunta antes y avisa al terminar).
 */
import { useEffect, useRef, useState } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import Dialogo from '../componentes/Dialogo.jsx';
import { IconoBorrar, IconoFicha } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { useFotos } from '../hooks/useFotos.js';
import {
  ENCABEZADOS_CSV_CLIENTES,
  FILTROS_CLIENTE,
  agruparFamilia,
  faltaMigracionClientes,
  faltaMigracionEliminar,
  filaCSVCliente,
  filtrarClientes,
  incompleto,
  inicial,
  nomCompleto,
  resumenEliminar,
  sePuedeEliminar
} from '../lib/clientes.js';
import { traducirError } from '../lib/errores.js';
import { FALLO, LISTO, PREGUNTA } from '../lib/mensajes.js';
import { exportarCSV } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { ROLES, nf } from '../lib/utils.js';
import FichaCliente from './FichaCliente.jsx';
import { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/** Clientes (encargado y super admin): lista con buscador y filtros; al tocar uno se abre su ficha completa. */
export default function VistaClientes() {
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('');
  const [ficha, setFicha] = useState(null); // null (cerrada) | { lista, i = posición }
  // Botón desde el que se abrió la ficha, para devolverle el foco al cerrarla.
  const ultimoFoco = useRef(null);
  const { esAdmin, user } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  const [borrando, setBorrando] = useState(null); // id del cliente que se está eliminando

  // La búsqueda se hace en la base, un instante después de dejar de escribir.
  useEffect(() => {
    const t = setTimeout(() => setQ(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);

  // La búsqueda la hace la base; "q" es el texto ya confirmado (con la pausa de 300 ms).
  const carga = useCarga(async () => {
    const { data, error } = await sb.rpc('clientes_listado', { p_texto: q.trim() || null });
    if (error) {
      if (faltaMigracionClientes(error)) return { falta: true };
      throw error;
    }
    // Familiares (10_familia.sql): se agregan a la ficha si la tabla existe.
    const fam = await sb
      .from('clientes_familia')
      .select('user_id,nombre,parentesco,dia,mes')
      .order('mes')
      .order('dia');
    return { filas: data, familia: agruparFamilia(fam.error ? [] : fam.data) };
  }, [q]);

  const d = carga.data;
  const { fotos } = useFotos((d?.filas || []).map(c => c.user_id));
  if (d?.falta)
    return (
      <>
        <h2 style={{ marginTop: 0 }}>Clientes</h2>
        <p className="note">
          Para ver la ficha completa de los clientes, ejecuta <b>supabase/09_clientes.sql</b> en el
          SQL Editor de Supabase (ver README).
        </p>
      </>
    );
  const lista = d ? filtrarClientes(d.filas, filtro) : [];

  // ELIMINAR: pregunta, borra en la base (con todo lo del cliente), quita sus archivos y avisa.
  const eliminar = async (c, boton) => {
    const nombre = nomCompleto(c);
    if (!(await confirmar(PREGUNTA.eliminarCliente(nombre, resumenEliminar(c))))) {
      boton?.focus?.();
      return;
    }
    setBorrando(c.user_id);
    const { error } = await sb.rpc('eliminar_cliente', { p_id: c.user_id });
    if (error) {
      setBorrando(null);
      boton?.focus?.();
      return toast(
        FALLO(
          faltaMigracionEliminar(error)
            ? 'Para eliminar clientes, ejecuta supabase/21_eliminar_cliente.sql en el SQL Editor de Supabase.'
            : traducirError(error)
        )
      );
    }
    await quitarArchivos(c.user_id);
    await carga.recargar();
    setBorrando(null);
    toast(LISTO.eliminarCliente(nombre));
    // El foco va al buscador (el botón del cliente ya no existe).
    document.querySelector('#cliF input')?.focus();
  };

  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>Clientes</h2>
        {lista.length > 0 && (
          <button
            type="button"
            className="btn"
            id="cliCsv"
            onClick={() =>
              exportarCSV(
                'clientes.csv',
                ENCABEZADOS_CSV_CLIENTES,
                lista.map(c => filaCSVCliente(c, d.familia))
              )
            }
          >
            Descargar CSV
          </button>
        )}
      </div>
      <p className="note">
        Datos personales de los clientes: úsalos solo para atenderlos. Para enviar promociones,
        respeta los permisos que cada uno eligió en "Mis datos" (filtro «Aceptan WhatsApp» y
        columnas del CSV) (Ley 25.326).
      </p>
      <form
        className="filtros"
        id="cliF"
        role="search"
        aria-label="Buscar clientes"
        onSubmit={e => e.preventDefault()}
      >
        <label className="ancho">
          Buscar
          <input
            type="search"
            name="q"
            value={texto}
            onChange={e => setTexto(e.target.value)}
            autoComplete="off"
            placeholder="Nombre, apellido, correo, DNI, N° de socio, teléfono o vehículo"
          />
        </label>
        <label>
          Mostrar
          <select name="filtro" value={filtro} onChange={e => setFiltro(e.target.value)}>
            {FILTROS_CLIENTE.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </form>
      <EstadoVista {...carga} />
      {d && (
        <>
          <p className="muted" style={{ margin: '0 0 10px' }} id="cliRes">
            {lista.length} de {d.filas.length} persona(s){q.trim() ? ` para “${q.trim()}”` : ''}.{' '}
            Toca un cliente para ver su ficha completa.
          </p>
          {lista.length ? (
            <ul className="cli-lista">
              {lista.map((c, i) => (
                <li key={c.user_id} className="cli-li">
                  <button
                    type="button"
                    className="cli-fila"
                    data-ficha={i}
                    aria-label={`Ver la información completa de ${nomCompleto(c)}`}
                    onClick={e => {
                      ultimoFoco.current = e.currentTarget;
                      // Se guarda la lista tal como se ve ahora: si llega el resultado de una búsqueda
                      // en curso, la posición "i" pasaría a ser la de otro cliente.
                      setFicha({ lista, i });
                    }}
                  >
                    <Avatar className="cli-av" foto={fotos[c.user_id]} inicial={inicial(c)} />
                    <span className="cli-nom">
                      <b>{nomCompleto(c)}</b>
                      <small>
                        {c.numero ? (
                          <>
                            <span className="cli-num cod">{c.numero}</span> · {nf(c.saldo)} pts
                          </>
                        ) : (
                          'Sin club'
                        )}
                        {c.rol !== 'cliente' ? ` · ${ROLES[c.rol] || c.rol}` : ''}
                      </small>
                    </span>
                    {incompleto(c) && (
                      <span className="cli-falta" title="Le faltan datos">
                        Faltan datos
                      </span>
                    )}
                    <span
                      className="ico cli-ver"
                      data-tip="Haz clic para ver la información completa"
                      aria-hidden="true"
                    >
                      <IconoFicha />
                    </span>
                  </button>
                  {esAdmin &&
                    (sePuedeEliminar(c, esAdmin, user?.id) ? (
                      <button
                        type="button"
                        className="ico cli-borrar"
                        data-tip="Eliminar cliente"
                        aria-label={`Eliminar a ${nomCompleto(c)}`}
                        disabled={borrando !== null}
                        aria-busy={borrando === c.user_id || undefined}
                        onClick={e => eliminar(c, e.currentTarget)}
                      >
                        <IconoBorrar />
                      </button>
                    ) : (
                      // Personal (o uno mismo): no se elimina desde aquí; el espacio mantiene la columna.
                      <span className="cli-borrar-no" aria-hidden="true" />
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty">
              {q.trim() || filtro
                ? 'No hay clientes que coincidan.'
                : 'Todavía no hay clientes registrados.'}
            </div>
          )}
        </>
      )}
      <Dialogo
        abierto={ficha !== null}
        onCerrar={() => {
          setFicha(null);
          ultimoFoco.current?.focus?.();
        }}
        id="fichaD"
        className="ancho ficha-d"
        aria-labelledby="fichaT"
      >
        {ficha !== null && (
          <FichaCliente
            lista={ficha.lista}
            i={ficha.i}
            setI={i => setFicha(f => ({ ...f, i }))}
            familia={d.familia}
          />
        )}
      </Dialogo>
    </>
  );
}

// Borra la foto de perfil, los tickets del club y los comprobantes del cliente eliminado.
// Si algo falla no se avisa: los datos ya se borraron y un archivo suelto no molesta a nadie.
async function quitarArchivos(id) {
  for (const bucket of ['avatares', 'club-tickets', 'comprobantes']) {
    try {
      const { data } = await sb.storage.from(bucket).list(id, { limit: 1000 });
      const rutas = (data || []).filter(f => f.name).map(f => `${id}/${f.name}`);
      if (rutas.length) await sb.storage.from(bucket).remove(rutas);
    } catch {
      // se ignora (ver arriba)
    }
  }
}
