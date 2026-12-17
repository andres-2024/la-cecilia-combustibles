/*
 * PIEZAS QUE COMPARTEN LAS VISTAS DEL PANEL: borrar con confirmación, abrir archivos
 * privados, mostrar al cliente y cambiar el estado de un registro.
 */
import { useCallback } from 'react';
import Avatar from '../componentes/Avatar.jsx';
import { IconoBorrar } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { estadosPermitidos } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { EstadoTag, celda } from './Tabla.jsx';

/**
 * Supabase no da error si RLS impide un UPDATE/DELETE: simplemente afecta 0 filas.
 * Por eso se piden las filas afectadas y se verifica.
 */
export async function conFilas(query, columna = 'id') {
  const { data, error } = await query.select(columna);
  if (error) throw error;
  if (!data?.length) throw new Error('permission denied');
  return data;
}

/**
 * Abre un archivo privado (comprobante, foto de ticket) en otra pestaña con un enlace firmado de 2 minutos.
 * La pestaña se abre ANTES de esperar al servidor, para que el navegador no la bloquee.
 */
export async function abrirArchivo(bucket, path, toast) {
  const w = window.open('', '_blank');
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 120);
  if (error) {
    w?.close();
    return toast(traducirError(error));
  }
  if (w) {
    w.opener = null;
    w.location.href = data.signedUrl;
  } else location.href = data.signedUrl;
}

/** Botón de ícono para eliminar (solo se dibuja para el super admin). Los data-* los usan las pruebas. */
export function BotonBorrar({ leyenda, ...datos }) {
  return (
    <button
      type="button"
      className="ico peligro"
      {...datos}
      data-tip={leyenda}
      aria-label={leyenda}
    >
      <IconoBorrar />
    </button>
  );
}

/**
 * Borrado con confirmación: pregunta, elimina la fila, avisa y recarga la vista.
 *   const borrar = useBorrar(recargar);   await borrar({ tabla, id, titulo, ok, imagen, bucket })
 */
export function useBorrar(recargar) {
  const confirmar = useConfirmar();
  const toast = useToast();
  return useCallback(
    async ({ tabla, id, titulo, ok, imagen, bucket }) => {
      if (
        !(await confirmar({
          titulo: titulo || '¿Borrar este registro?',
          texto: 'Esta acción no se puede deshacer.',
          aceptar: 'Sí, eliminar',
          tono: 'peligro'
        }))
      )
        return false;
      try {
        await conFilas(sb.from(tabla).delete().eq('id', id));
        if (imagen)
          sb.storage
            .from(bucket)
            .remove([imagen])
            .catch(() => {});
        toast(ok || 'Borrado.');
        recargar?.();
        return true;
      } catch (err) {
        toast(traducirError(err));
        return false;
      }
    },
    [confirmar, toast, recargar]
  );
}

/** Pone la foto del cliente al lado del contenido de una celda. Si no tiene foto, no cambia nada. */
export const ConFoto = ({ foto, children }) =>
  foto ? (
    <span className="con-foto">
      <Avatar className="cli-av" foto={foto} />
      <span>{children}</span>
    </span>
  ) : (
    children
  );

/** Celda "Cliente": su foto (si tiene), el nombre y el correo debajo. */
export const Cliente = ({ perfil, foto }) => (
  <ConFoto foto={foto}>
    {perfil?.nombre || '—'}
    <br />
    <span className="muted">{perfil?.email || ''}</span>
  </ConFoto>
);

/**
 * Estado de un registro: si el rol puede cambiarlo, un desplegable; si no, la etiqueta.
 * alCambiar(nuevo) lo resuelve cada vista (confirmaciones, llamadas a la base).
 */
export function SelectorEstado({ tabla, id, actual, alCambiar, ocupado }) {
  const { rol } = usePanel();
  const ops = estadosPermitidos(rol, tabla, actual);
  if (!ops) return <EstadoTag estado={actual} />;
  return (
    <select
      data-estado={tabla}
      data-id={id}
      value={actual}
      disabled={ocupado}
      aria-label={tabla === 'pedidos' ? 'Cambiar estado del pedido' : 'Cambiar estado'}
      onChange={e => alCambiar(e.target.value)}
    >
      {ops.map(e => (
        <option key={e}>{e}</option>
      ))}
    </select>
  );
}

/** Celda de la columna "Acciones". */
export const celdaAcc = nodo => celda(nodo, 'acc');
