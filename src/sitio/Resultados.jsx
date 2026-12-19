/*
 * RESULTADOS DEL BUSCADOR (los calcula lib/buscador.js). Mientras se busca, la página muestra:
 *   1. ResumenBusqueda: qué se buscó, cuánto se encontró y accesos a cada grupo.
 *   2. Catalogo (Secciones.jsx): los productos encontrados en cada sección.
 *   3. ResultadosPagina: lo encontrado en el resto del sitio.
 */
import Resaltado from '../componentes/Resaltado.jsx';
import { useCatalogo } from '../contextos/Catalogo.jsx';
import { useUI } from '../contextos/UI.jsx';
import { WA_ESTACION } from '../lib/config.js';
import { SECC } from '../lib/utils.js';

// Lleva hasta un grupo de resultados sin salir de la búsqueda.
const irA = id => document.getElementById(id)?.scrollIntoView();

/** Encabezado de los resultados. onSalir() borra la búsqueda y vuelve a la página completa. */
export function ResumenBusqueda({ texto, resultados, onSalir }) {
  const { estado } = useCatalogo();
  const { productos, pagina, parcial, secciones } = resultados;
  const total = productos.length + pagina.length;
  const grupos = [
    ...secciones.map(s => ({
      id: s,
      nombre: SECC[s],
      n: productos.filter(p => p.seccion === s).length
    })),
    { id: 'res-pagina', nombre: 'En la página', n: pagina.length }
  ].filter(g => g.n);
  const consulta = `Hola, quisiera consultar si tienen: ${texto}`;
  return (
    <section className="res-cab" id="resultados" aria-label="Resultados de la búsqueda">
      <div className="wrap">
        <div className="res-tit">
          <h2>Resultados para “{texto}”</h2>
          <button type="button" className="btn" data-salir-busqueda onClick={() => onSalir()}>
            ✕ Borrar búsqueda
          </button>
        </div>
        <p className="res-total" role="status">
          {estado === 'cargando'
            ? 'Cargando productos…'
            : total
              ? `${total} ${total === 1 ? 'resultado' : 'resultados'} en toda la página.`
              : 'No encontramos nada con esas palabras.'}
          {parcial &&
            ' No hay productos con todas las palabras: te mostramos coincidencias parciales.'}
        </p>
        {grupos.length > 1 && (
          <div className="chips" role="group" aria-label="Ir a un grupo de resultados">
            {grupos.map(g => (
              <button
                key={g.id}
                type="button"
                className="chip"
                data-grupo={g.id}
                onClick={() => irA(g.id)}
              >
                {g.nombre} <span className="chip-n">{g.n}</span>
              </button>
            ))}
          </div>
        )}
        {estado === 'ok' && !total && (
          <div className="empty">
            Prueba con menos letras o con otra palabra (por ejemplo, “aceite” o “hielo”).{' '}
            <a
              href={`https://wa.me/${WA_ESTACION}?text=${encodeURIComponent(consulta)}`}
              target="_blank"
              rel="noopener"
            >
              Consúltanos por WhatsApp
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

/** Resultados que no son productos: promociones, vouchers, club, secciones y servicios. */
export function ResultadosPagina({ resultados }) {
  const { abrirLibro, abrirCuenta, abrirComprobante, abrirPanel, setMsgCarrito } = useUI();
  const { pagina, terminos } = resultados;
  // Qué hace cada resultado que abre algo en lugar de llevar a una sección.
  const acciones = {
    libro: abrirLibro,
    cuenta: abrirCuenta,
    comprobante: () => abrirComprobante(),
    carrito: () => {
      setMsgCarrito(null);
      abrirPanel('carrito');
    }
  };
  if (!pagina.length) return null;
  return (
    <section className="s" id="res-pagina">
      <div className="wrap">
        <h2>
          En la página<span className="res-n">{pagina.length}</span>
        </h2>
        <ul className="res-lista">
          {pagina.map(e => {
            const contenido = (
              <>
                <span className="res-ico" aria-hidden="true">
                  {e.icono}
                </span>
                <span className="res-txt">
                  <small>{e.tipo}</small>
                  <b>
                    <Resaltado texto={e.titulo} terminos={terminos} />
                  </b>
                  <span>
                    <Resaltado texto={e.texto} terminos={terminos} />
                  </span>
                </span>
              </>
            );
            const externo = e.href?.startsWith('https://');
            return (
              <li key={e.id}>
                {e.accion ? (
                  <button
                    type="button"
                    className="res-item"
                    data-res={e.id}
                    onClick={acciones[e.accion]}
                  >
                    {contenido}
                  </button>
                ) : (
                  <a
                    className="res-item"
                    data-res={e.id}
                    href={e.href}
                    {...(externo ? { target: '_blank', rel: 'noopener' } : {})}
                  >
                    {contenido}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
