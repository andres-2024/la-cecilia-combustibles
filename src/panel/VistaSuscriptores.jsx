/*
 * SUSCRIPTORES: correos del antiguo formulario "Regístrate y obtén 20%".
 */
import { usePanel } from '../contextos/Panel.jsx';
import { exportarCSV } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { fecha, verCel } from '../lib/utils.js';
import { useBorrar } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/** Vista de la pestaña "Suscriptores". */
export default function VistaSuscriptores() {
  const { esAdmin } = usePanel();
  // Con 09_clientes.sql se suman los datos de la cuenta del cliente (si se registró con el mismo correo).
  const carga = useCarga(async () => {
    let r = await sb.rpc('suscriptores_listado');
    const completo = !r.error;
    if (!completo)
      r = await sb.from('suscriptores').select('*').order('created_at', { ascending: false });
    if (r.error) throw r.error;
    return { lista: r.data, completo };
  }, []);
  const borrar = useBorrar(carga.recargar);
  const data = carga.data?.lista || [];
  const completo = carga.data?.completo;
  // Nombre y apellido juntos.
  const nomb = s => [s.nombre, s.apellido].filter(Boolean).join(' ');

  const filas = data.map(s => ({
    key: s.id ?? s.email,
    celdas: [
      s.email,
      completo ? (
        s.tiene_cuenta ? (
          nomb(s) || '—'
        ) : (
          <span className="muted">Sin cuenta en el sitio</span>
        )
      ) : (
        '—'
      ),
      s.telefono ? verCel(s.telefono) : '—',
      s.dni ? (
        <>
          {s.dni}
          <br />
          <span className="muted">{s.numero || ''}</span>
        </>
      ) : (
        '—'
      ),
      fecha(s.created_at),
      ...(esAdmin
        ? [
            {
              celda: (
                <button
                  type="button"
                  className="btn s d"
                  data-borrar="suscriptores"
                  data-id={s.id}
                  onClick={() => borrar({ tabla: 'suscriptores', id: s.id })}
                >
                  Borrar
                </button>
              ),
              cls: 'acc'
            }
          ]
        : [])
    ]
  }));
  // Descarga la lista como CSV (se abre con Excel).
  const csv = () =>
    exportarCSV(
      'suscriptores.csv',
      ['Correo', 'Nombre', 'Apellido', 'Teléfono', 'DNI', 'N° de socio', 'Fecha'],
      data.map(s => [
        s.email,
        s.nombre || '',
        s.apellido || '',
        s.telefono ? '+549' + s.telefono : '',
        s.dni || '',
        s.numero || '',
        fecha(s.created_at)
      ])
    );
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>Suscriptores ({data.length})</h2>
        {data.length > 0 && (
          <button type="button" className="btn" id="csv" onClick={csv}>
            Descargar CSV
          </button>
        )}
      </div>
      <p className="muted">
        Correos que se dejaron en el antiguo formulario "Regístrate y obtén 20%". Si la persona
        después creó su cuenta con el mismo correo, se muestran sus datos. La ficha completa de cada
        cliente está en <b>Clientes</b>.
      </p>
      {carga.estado === 'ok' && !completo && (
        <p className="note">
          Para ver nombre, teléfono y DNI, ejecuta <b>supabase/09_clientes.sql</b> en Supabase (ver
          README).
        </p>
      )}
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && (
        <Tabla
          cabeceras={[
            'Correo',
            'Nombre y apellido',
            'Teléfono',
            'DNI / N° de socio',
            'Fecha',
            ...(esAdmin ? [''] : [])
          ]}
          filas={filas}
        />
      )}
    </>
  );
}
