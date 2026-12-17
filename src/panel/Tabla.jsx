/*
 * TABLA GENÉRICA DEL PANEL y piezas para mostrar el estado de una vista.
 * Cada vista arma sus filas como { key, celdas: [...] } y esta tabla las dibuja.
 */
import { traducirError } from '../lib/errores.js';
import { slug } from '../lib/utils.js';

/** Tabla del panel. Cada celda es un texto o un nodo de React; {cls} se pasa en la propiedad "celda". */
export default function Tabla({ cabeceras, filas, vacio = 'No hay registros.' }) {
  if (!filas.length) return <div className="empty">{vacio}</div>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {cabeceras.map((h, i) => (
              <th scope="col" key={i}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={f.key ?? i}>
              {(f.celdas || f).map((c, j) => {
                // Una celda puede ser el contenido directo, o { celda, cls } si necesita una
                // clase de CSS.
                const cls = c && typeof c === 'object' && 'celda' in c ? c.cls : undefined;
                const cont = c && typeof c === 'object' && 'celda' in c ? c.celda : c;
                return (
                  <td key={j} className={cls}>
                    {cont}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
/** Celda con clase (ej.: 'acc' para la columna de acciones). */
export const celda = (contenido, cls) => ({ celda: contenido, cls });

/** Etiqueta de color con el estado (el color depende de la clase: .st.pendiente, .st.pagado…). */
export const EstadoTag = ({ estado }) => <span className={`st ${slug(estado)}`}>{estado}</span>;

/** Pantalla de una vista mientras carga o si falló. Devuelve null cuando hay datos para mostrar. */
export function EstadoVista({ estado, error }) {
  if (estado === 'error') return <div className="error">{traducirError(error)}</div>;
  if (estado === 'cargando') return <div className="empty">Cargando…</div>;
  return null;
}
