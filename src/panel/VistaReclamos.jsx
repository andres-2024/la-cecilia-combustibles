/*
 * LIBRO DE QUEJAS Y SUGERENCIAS: mensajes recibidos, su estado y su PDF.
 * Descargar y reenviar el PDF lo hace la función enviar-reclamo, que corre en el servidor.
 */
import { useState } from 'react';
import { IconoDescargar, IconoEnviar } from '../componentes/Iconos.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { descargarBlob, filtrar } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { fecha } from '../lib/utils.js';
import { BotonBorrar, SelectorEstado, celdaAcc, conFilas, useBorrar } from './comunes.jsx';
import ListaFiltrada from './ListaFiltrada.jsx';
import { useCarga } from './useCarga.js';

// Convierte el PDF recibido como texto (base64) en un archivo que se puede descargar.
const base64ABlob = b64 =>
  new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'application/pdf' });

/** Vista de la pestaña "Libro de quejas". */
export default function VistaReclamos() {
  const { esAdmin, filtros } = usePanel();
  const toast = useToast();
  // F = filtros elegidos { desde, hasta, estado, todo }.
  const F = filtros.reclamos;
  // Dos consultas a la vez: los mensajes y cuántos quedaron sin enviar por correo.
  const carga = useCarga(async () => {
    const [{ data, error, count }, sinPdf] = await Promise.all([
      filtrar(sb.from('reclamos').select('*', { count: 'exact' }), F),
      sb.from('reclamos').select('id', { count: 'exact', head: true }).eq('pdf_enviado', false)
    ]);
    if (error) throw error;
    return { filas: data, total: count ?? data.length, pendientes: sinPdf.count || 0 };
  }, [F.desde, F.hasta, F.estado, F.todo]);
  const borrar = useBorrar(carga.recargar);
  const [ocupado, setOcupado] = useState(null); // 'd:N°' | 'r:N°' | id (cambio de estado)

  // Cambia el estado del mensaje.
  const cambiar = async (r, estado) => {
    setOcupado(r.id);
    try {
      await conFilas(sb.from('reclamos').update({ estado }).eq('id', r.id));
      toast('Estado actualizado.');
    } catch (err) {
      toast(traducirError(err));
    }
    setOcupado(null);
    carga.recargar();
  };
  // Descarga el PDF de un mensaje (n = número de seguimiento).
  const descargar = async n => {
    setOcupado('d:' + n);
    const { data, error } = await sb.functions.invoke('enviar-reclamo', {
      body: { numero: n, descargar: true }
    });
    setOcupado(null);
    if (error || !data?.pdf) {
      console.error(error || data);
      return toast(
        'No se pudo descargar el PDF. ¿Actualizaste la función enviar-reclamo? (ver README)'
      );
    }
    descargarBlob(base64ABlob(data.pdf), data.nombre || n + '.pdf');
    toast('PDF descargado.');
  };
  // Envía otra vez el PDF al correo institucional.
  const reenviar = async n => {
    setOcupado('r:' + n);
    const { data, error } = await sb.functions.invoke('enviar-reclamo', {
      body: { numero: n, reenviar: true }
    });
    setOcupado(null);
    if (error || !data?.ok) {
      console.error(error || data);
      toast('No se pudo enviar el PDF. Revisa la configuración del correo (ver README).');
    } else toast('PDF enviado al correo institucional.');
    carga.recargar();
  };

  // Columna PDF: si se envió o no, y los botones para descargar y reenviar.
  const estadoPdf = r => (
    <>
      {r.pdf_enviado ? (
        <>
          <span className="st aprobado">Enviado</span>
          {r.pdf_enviado_at && (
            <>
              <br />
              <span className="muted">{fecha(r.pdf_enviado_at)}</span>
            </>
          )}
        </>
      ) : (
        <>
          <span className="st rechazado">No enviado</span>
          {r.pdf_error && (
            <>
              <br />
              <span className="muted" title={r.pdf_error}>
                {r.pdf_error.slice(0, 60)}
              </span>
            </>
          )}
        </>
      )}
      {r.numero && (
        <div className="icos">
          <button
            type="button"
            className={`ico${ocupado === 'd:' + r.numero ? ' girando' : ''}`}
            data-descargar={r.numero}
            data-tip="Descargar PDF"
            aria-label={`Descargar PDF de ${r.numero}`}
            disabled={ocupado === 'd:' + r.numero}
            onClick={() => descargar(r.numero)}
          >
            <IconoDescargar />
          </button>
          <button
            type="button"
            className={`ico${ocupado === 'r:' + r.numero ? ' girando' : ''}`}
            data-reenviar={r.numero}
            data-tip={r.pdf_enviado ? 'Reenviar PDF por correo' : 'Enviar PDF por correo'}
            aria-label={`${r.pdf_enviado ? 'Reenviar PDF por correo' : 'Enviar PDF por correo'} (${r.numero})`}
            disabled={ocupado === 'r:' + r.numero}
            onClick={() => reenviar(r.numero)}
          >
            <IconoEnviar />
          </button>
        </div>
      )}
    </>
  );

  // Una fila por mensaje.
  const filas = (carga.data?.filas || []).map(r => ({
    key: r.id,
    celdas: [
      r.numero ? <span className="cod">{r.numero}</span> : '—',
      fecha(r.created_at),
      `${r.nombre} ${r.apellido || ''}`.trim(),
      r.telefono || r.email ? (
        <>
          {r.telefono && <span className="cod">📞 {r.telefono}</span>}
          {r.telefono && r.email && <br />}
          {r.email && <>✉️ {r.email}</>}
        </>
      ) : (
        '—'
      ),
      <>
        {r.tipo}
        <br />
        <span className="muted">{r.sector}</span>
      </>,
      <div style={{ maxWidth: '42ch', whiteSpace: 'pre-wrap' }}>{r.detalle}</div>,
      <SelectorEstado
        tabla="reclamos"
        id={r.id}
        actual={r.estado}
        ocupado={ocupado === r.id}
        alCambiar={e => cambiar(r, e)}
      />,
      estadoPdf(r),
      ...(esAdmin
        ? [
            celdaAcc(
              <BotonBorrar
                data-borrar="reclamos"
                data-id={r.id}
                leyenda="Eliminar mensaje"
                onClick={() =>
                  borrar({
                    tabla: 'reclamos',
                    id: r.id,
                    titulo: `¿Eliminar el mensaje ${r.numero || ''}?`,
                    ok: `Mensaje ${r.numero || ''} eliminado.`
                  })
                }
              />
            )
          ]
        : [])
    ]
  }));
  const pend = carga.data?.pendientes || 0;
  const aviso = pend ? (
    <p className="note">
      {pend} mensaje(s) sin PDF enviado al correo institucional. Puedes enviarlos con el ícono ➤ de
      la columna PDF.
    </p>
  ) : null;
  return (
    <ListaFiltrada
      t="reclamos"
      titulo="Libro de quejas y sugerencias"
      plural="mensajes"
      carga={carga}
      extra={aviso}
      cabeceras={[
        'N° seguimiento',
        'Fecha',
        'Nombre y apellido',
        'Contacto',
        'Tipo / sector',
        'Detalle',
        'Estado',
        'PDF',
        ...(esAdmin ? [''] : [])
      ]}
      filas={filas}
    />
  );
}
