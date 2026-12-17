/*
 * COMPROBANTES DE PAGO que enviaron los clientes: verlos, aprobarlos, rechazarlos o borrarlos.
 */
import { useState } from 'react';
import { IconoOjo } from '../componentes/Iconos.jsx';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { filtrar } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { fecha, money } from '../lib/utils.js';
import {
  BotonBorrar,
  Cliente,
  SelectorEstado,
  abrirArchivo,
  celdaAcc,
  conFilas
} from './comunes.jsx';
import ListaFiltrada from './ListaFiltrada.jsx';
import { useCarga } from './useCarga.js';

/** Abre el archivo del comprobante en otra pestaña con un enlace firmado que dura 2 minutos. */
export const verArchivo = (path, toast) => abrirArchivo('comprobantes', path, toast);

/** Vista de la pestaña "Comprobantes". */
export default function VistaComprobantes() {
  const { esAdmin, filtros } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  // F = filtros elegidos { desde, hasta, estado, todo }.
  const F = filtros.comprobantes;
  // Se vuelve a consultar cuando cambia alguno de los filtros.
  const carga = useCarga(async () => {
    const { data, error, count } = await filtrar(
      sb
        .from('comprobantes')
        .select('*, profiles!comprobantes_user_id_fkey(nombre,email)', { count: 'exact' }),
      F
    );
    if (error) throw error;
    return { filas: data, total: count ?? data.length };
  }, [F.desde, F.hasta, F.estado, F.todo]);
  const [ocupado, setOcupado] = useState(null);

  // Cambia el estado. Si se rechaza, primero pide el motivo (lo ve el cliente).
  const cambiar = async (c, estado) => {
    const cambios = { estado };
    if (estado === 'rechazado') {
      const nota = await confirmar({
        titulo: '¿Rechazar el comprobante?',
        aceptar: 'Rechazar',
        tono: 'peligro',
        motivo: {
          etiqueta: 'Motivo del rechazo (lo verá el cliente)',
          placeholder: 'Ej.: el monto no coincide con el pedido'
        }
      });
      if (nota === null) return carga.recargar();
      cambios.nota = nota.slice(0, 300) || null;
    }
    setOcupado(c.id);
    try {
      await conFilas(sb.from('comprobantes').update(cambios).eq('id', c.id));
      toast('Estado actualizado.');
    } catch (err) {
      toast(traducirError(err));
    }
    setOcupado(null);
    carga.recargar();
  };

  // Borra el registro y también su archivo.
  const borrar = async c => {
    if (
      !(await confirmar({
        titulo: '¿Borrar el comprobante?',
        texto: 'Se borran el registro y su archivo. Esta acción no se puede deshacer.',
        aceptar: 'Sí, borrar',
        tono: 'peligro'
      }))
    )
      return;
    try {
      await conFilas(sb.from('comprobantes').delete().eq('id', c.id));
      const { error } = await sb.storage.from('comprobantes').remove([c.archivo_path]);
      if (error) console.error(error);
      toast('Comprobante borrado.');
      carga.recargar();
    } catch (err) {
      toast(traducirError(err));
    }
  };

  // Una fila por comprobante.
  const filas = (carga.data?.filas || []).map(c => {
    const tipoArch = c.archivo_tipo === 'application/pdf' ? 'PDF' : 'foto';
    return {
      key: c.id,
      celdas: [
        fecha(c.created_at),
        <Cliente perfil={c.profiles} />,
        c.pedido_id ? 'N° ' + c.pedido_id : '—',
        money(c.monto),
        c.concepto || '—',
        <SelectorEstado
          tabla="comprobantes"
          id={c.id}
          actual={c.estado}
          ocupado={ocupado === c.id}
          alCambiar={e => cambiar(c, e)}
        />,
        c.nota || '—',
        celdaAcc(
          <div className="icos" style={{ margin: 0 }}>
            <button
              type="button"
              className="ico"
              data-ver={c.archivo_path}
              data-tip={`Ver ${tipoArch} del comprobante`}
              aria-label={`Ver ${tipoArch} del comprobante`}
              onClick={() => verArchivo(c.archivo_path, toast)}
            >
              <IconoOjo />
            </button>
            {esAdmin && (
              <BotonBorrar
                data-borrar-comp={c.id}
                data-path={c.archivo_path}
                leyenda="Eliminar comprobante"
                onClick={() => borrar(c)}
              />
            )}
          </div>
        )
      ]
    };
  });
  const nota = esAdmin ? null : (
    <p className="note">Puedes ver los comprobantes. La aprobación la realiza un super admin.</p>
  );
  return (
    <ListaFiltrada
      t="comprobantes"
      titulo="Comprobantes de pago"
      plural="comprobantes"
      carga={carga}
      extra={nota}
      cabeceras={['Fecha', 'Cliente', 'Pedido', 'Monto', 'Concepto', 'Estado', 'Nota', 'Acciones']}
      filas={filas}
    />
  );
}
