/*
 * SECCIONES DE LA PORTADA: accesos laterales, cinta del club, catálogo, vouchers, club,
 * nosotros, libro de quejas y pie de página. Se usan en orden desde App.jsx.
 */
import logo from '../assets/logo.webp';
import logoGrande from '../assets/logo-grande.webp';
import { useEffect, useMemo, useState } from 'react';
import { IconoWhatsApp } from '../componentes/Iconos.jsx';
import { useCatalogo } from '../contextos/Catalogo.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useUI } from '../contextos/UI.jsx';
import { WA_ESTACION } from '../lib/config.js';
import { nf, norm } from '../lib/utils.js';
import { traducirError } from '../lib/errores.js';
import { TODO, facetas, filtrarProductos, filtroVacio, hayFiltros } from '../lib/filtros.js';
import FiltrosCatalogo from './FiltrosCatalogo.jsx';
import TarjetaProducto from './TarjetaProducto.jsx';

// Recuadro para "no hay nada que mostrar".
const Vacio = ({ children }) => <div className="empty">{children}</div>;

/** Barra lateral de accesos rápidos (escritorio). */
export function Lateral() {
  const { disponible } = useClub();
  return (
    <aside className="side" aria-label="Secciones">
      <a href="#mercado">
        Mini-Mercado<small>Hielo, bebidas y más</small>
      </a>
      <a href="#playa">
        Playa de combustibles<small>Carga y lubricantes</small>
      </a>
      <a href="#promos">
        Promociones y vouchers<small>Ahorra en cada carga</small>
      </a>
      {disponible !== false && (
        <a href="#club" className="side-club">
          La Cecilia Club<small>Suma puntos y canjéalos</small>
        </a>
      )}
    </aside>
  );
}

/** Cinta "Súmate al Club" junto al carrusel. */
export function Cinta() {
  const { cfg, abrirClub } = useClub();
  const pct = cfg ? (cfg.voucher_bienvenida_pct ?? 0) : 20;
  const bienv = cfg ? cfg.puntos_bienvenida : 10;
  return (
    <aside className="ribbon" id="reg">
      <span className="rb-tag">La Cecilia Club</span>
      <h3>Súmate al Club</h3>
      <p className="rb-sub">Tu regalo de bienvenida te espera</p>
      <ul className="rb-beneficios">
        <li className="js-vb" hidden={!pct}>
          <span className="rb-ico" aria-hidden="true">
            %
          </span>
          <span>
            <b>
              <span className="js-vb-pct">{pct}</span>% de descuento
            </b>
            <small>en tu próxima compra</small>
          </span>
        </li>
        <li>
          <span className="rb-ico" aria-hidden="true">
            ★
          </span>
          <span>
            <b>
              +<span className="js-bienv">{bienv}</span> puntos
            </b>
            <small>para empezar a sumar</small>
          </span>
        </li>
      </ul>
      <button className="btn rb-btn" type="button" data-club onClick={() => abrirClub()}>
        Quiero mi regalo
      </button>
      <p className="rb-nota">Es gratis y te sumas en 1 minuto</p>
    </aside>
  );
}

/** Mini-Mercado y Playa de combustibles: buscador + categoría, marca, presentación y orden + grilla de productos. */
export function Catalogo({ busqueda }) {
  const { productos, estado, error, recargar } = useCatalogo();
  const [fM, setFM] = useState(filtroVacio);
  const [fP, setFP] = useState(filtroVacio);
  const t = norm(busqueda);

  // Prepara una sección del catálogo. Devuelve: f = filtros válidos · fac = opciones de cada
  // filtro con su cantidad · lista = productos que se muestran.
  const seccion = (sec, f) => {
    // ¿El producto contiene el texto buscado? (en el nombre, la descripción, la categoría, la
    // marca…)
    const coincide = p =>
      norm(
        `${p.nombre} ${p.descripcion} ${p.categoria} ${p.marca || ''} ${p.detalle || ''}`
      ).includes(t);
    const base = productos.filter(p => p.seccion === sec && coincide(p));
    // Una categoría que ya no existe (o una búsqueda nueva) no deja el catálogo vacío: se vuelve a «Todo».
    const existe =
      f.cat === TODO || productos.some(p => p.seccion === sec && p.categoria === f.cat);
    const ef = existe ? f : { ...f, cat: TODO };
    const opc = { ignorarCat: !!t };
    return { f: ef, fac: facetas(base, ef, opc), lista: filtrarProductos(base, ef, opc) };
  };
  // M = Mini-Mercado y P = Playa. useMemo evita recalcular si no cambió nada de la lista [ ].
  const M = useMemo(() => seccion('mercado', fM), [productos, fM, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const P = useMemo(() => seccion('playa', fP), [productos, fP, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const cargando = <Vacio>Cargando productos…</Vacio>;
  // Solo se arma cuando hay un error real (traducirError registra en consola lo que no reconoce).
  const falla = () => (
    <Vacio>
      {traducirError(error)}{' '}
      <button type="button" className="btn" data-retry onClick={recargar}>
        Reintentar
      </button>
    </Vacio>
  );
  // Mensaje cuando no hay productos, según si se estaba buscando, filtrando o ninguna de las
  // dos.
  const sinResultados = (sec, F, setF, textoBusqueda, textoVacio) => (
    <Vacio>
      {busqueda
        ? textoBusqueda
        : hayFiltros(F)
          ? 'Ningún producto cumple con estos filtros.'
          : textoVacio}
      {!busqueda && hayFiltros(F) && (
        <>
          {' '}
          <button type="button" className="btn" data-limpiar onClick={() => setF(filtroVacio())}>
            Quitar filtros
          </button>
        </>
      )}
    </Vacio>
  );

  return (
    <>
      <section className="s" id="mercado">
        <div className="wrap">
          <h2>Mini-Mercado</h2>
          <p className="lead">Todo lo que necesitas para el camino, listo para retirar.</p>
          <div className="hero-img">
            <div className="em" aria-hidden="true">
              🧊🥤
            </div>
            <div>
              <b>Hielo y bebidas siempre frías</b>
              <br />
              <span style={{ color: 'var(--mut)' }}>Retiro rápido en el local, sin esperas.</span>
            </div>
          </div>
          {estado === 'ok' && (
            <FiltrosCatalogo
              id="mercado"
              prods={productos.filter(p => p.seccion === 'mercado')}
              fac={M.fac}
              f={M.f}
              setF={setFM}
              cuantos={M.lista.length}
              buscando={!!t}
            />
          )}
          <div className="grid" id="mg" aria-live="polite">
            {estado === 'cargando'
              ? cargando
              : estado === 'error'
                ? falla()
                : M.lista.length
                  ? M.lista.map(p => <TarjetaProducto key={p.id} p={p} />)
                  : sinResultados(
                      'mercado',
                      M.f,
                      setFM,
                      `Sin resultados para “${busqueda}”. Prueba con otra palabra.`,
                      'No hay productos en esta categoría.'
                    )}
          </div>
        </div>
      </section>

      <section className="s" id="playa">
        <div className="wrap">
          <h2>Playa de combustibles</h2>
          <p className="lead">
            Aceites, refrigerantes, lubricantes y vouchers de carga. Elige por marca y por litros.
          </p>
          <div className="hero-img">
            <div className="em" aria-hidden="true">
              ⛽
            </div>
            <div>
              <b>Carga con descuento</b>
              <br />
              <span style={{ color: 'var(--mut)' }}>
                Vouchers prepagos para clientes registrados.
              </span>
            </div>
          </div>
          {estado === 'ok' && (
            <FiltrosCatalogo
              id="playa"
              prods={productos.filter(p => p.seccion === 'playa')}
              fac={P.fac}
              f={P.f}
              setF={setFP}
              cuantos={P.lista.length}
              buscando={!!t}
            />
          )}
          <div className="grid" id="pg" aria-live="polite">
            {estado === 'cargando'
              ? cargando
              : estado === 'error'
                ? null
                : P.lista.length
                  ? P.lista.map(p => <TarjetaProducto key={p.id} p={p} />)
                  : sinResultados(
                      'playa',
                      P.f,
                      setFP,
                      `Sin resultados en la playa para “${busqueda}”.`,
                      'Pronto agregaremos productos.'
                    )}
          </div>
        </div>
      </section>
    </>
  );
}

/** Vouchers de descuento vigentes. "Obtener" lleva al club. */
export function Vouchers() {
  const { vouchers, estado } = useCatalogo();
  const { abrirClub } = useClub();
  return (
    <section className="s" id="promos">
      <div className="wrap">
        <h2>Promociones y vouchers</h2>
        <p className="lead">
          Vouchers de carga para clientes registrados. Cuanto más cargas, más ahorras.
        </p>
        <div className="vgrid" id="vg">
          {estado === 'ok' &&
            (vouchers.length ? (
              vouchers.map((v, k) => (
                <div className="vch" key={v.id ?? k}>
                  <div className="n">{v.porcentaje}%</div>
                  <b>{v.nombre}</b>
                  <p>{v.descripcion}</p>
                  <button
                    type="button"
                    className="btn p"
                    data-reg
                    onClick={() => abrirClub('vouchers')}
                  >
                    Obtener
                  </button>
                </div>
              ))
            ) : (
              <Vacio>No hay vouchers vigentes por el momento.</Vacio>
            ))}
        </div>
      </div>
    </section>
  );
}

/** Sección pública de La Cecilia Club: cómo funciona, cuánto se suma y qué se puede canjear. */
export function SeccionClub() {
  const { cfg, productos, canjes, disponible, socio, abrirClub } = useClub();
  if (disponible === false) return <section className="s club" id="club" hidden />;
  const bienv = cfg ? cfg.puntos_bienvenida : 10;
  const pct = cfg ? (cfg.voucher_bienvenida_pct ?? 0) : 20;
  const cargando = !cfg;
  return (
    <section className="s club" id="club">
      <div className="wrap">
        <div className="club-hero">
          <div className="club-hero-txt">
            <span className="pill">Programa de puntos</span>
            <h2>La Cecilia Club</h2>
            <p className="lead">
              Súmate gratis, acumula puntos en cada carga y en cada compra del Mini-Mercado, y
              canjéalos por descuentos.
            </p>
            <button
              type="button"
              className="btn p lg"
              data-club
              id="clubCta"
              onClick={() => abrirClub()}
            >
              {socio ? 'Ver mi club' : 'Quiero sumarme'}
            </button>
          </div>
          <div className="tarjeta-club demo" aria-hidden="true">
            <div className="tc-top">
              <img className="tc-logo" src={logo} alt="" width="34" height="34" />
              <span>La Cecilia Club</span>
            </div>
            <div className="tc-pts">
              <b>{bienv}</b>
              <small>puntos de bienvenida</small>
            </div>
            <div className="tc-num">LCC-000000</div>
          </div>
        </div>
        <ol className="club-pasos">
          <li>
            <span className="n">1</span>
            <b>Súmate</b>
            <span>
              Crea tu cuenta, ingresa tu DNI y recibe <b className="js-bienv">{bienv}</b> puntos de
              regalo
              <span className="js-vb" hidden={!pct}>
                {' '}
                y un voucher del <b className="js-vb-pct">{pct}</b>% para tu primera carga
              </span>
              .
            </span>
          </li>
          <li>
            <span className="n">2</span>
            <b>Suma en cada compra</b>
            <span>Muestra tu tarjeta digital o tu DNI al pagar y sumamos tus puntos.</span>
          </li>
          <li>
            <span className="n">3</span>
            <b>Canjea</b>
            <span>Cambia tus puntos por vouchers de descuento desde tu cuenta.</span>
          </li>
        </ol>
        <div className="club-cols">
          <div>
            <h3>Cuánto sumas</h3>
            <div className="club-reglas" id="clubReglas">
              {cargando ? (
                <Vacio>Cargando…</Vacio>
              ) : productos.length ? (
                productos.map(p => (
                  <div className="regla" key={p.codigo}>
                    <span className="regla-ic" aria-hidden="true">
                      {p.seccion === 'playa' ? '⛽' : '🛒'}
                    </span>
                    <div>
                      <b>{p.nombre}</b>
                      <small>por cada $1.000</small>
                    </div>
                    <span className="regla-pts">
                      {p.puntos_por_mil}
                      <small>{p.puntos_por_mil === 1 ? 'punto' : 'puntos'}</small>
                    </span>
                  </div>
                ))
              ) : (
                <Vacio>Pronto publicaremos las reglas.</Vacio>
              )}
            </div>
          </div>
          <div>
            <h3>Qué puedes canjear</h3>
            <div className="club-canjes" id="clubCanjes">
              {cargando ? (
                <Vacio>Cargando…</Vacio>
              ) : canjes.length ? (
                canjes.map(k => (
                  <div className="canje-pub" key={k.id}>
                    <div className="pct">{k.porcentaje}%</div>
                    <div>
                      <b>{k.nombre}</b>
                      <small>
                        {nf(k.puntos)} puntos · {k.condicion}
                      </small>
                    </div>
                  </div>
                ))
              ) : (
                <Vacio>Pronto publicaremos los canjes.</Vacio>
              )}
            </div>
          </div>
        </div>
        <p className="muted club-legal" id="clubLegal">
          {cfg &&
            `Se suma por cada $1.000 completos de cada compra. Los puntos vencen a los ${cfg.meses_vencimiento} meses ` +
              `de cada compra y, al canjear, se usan primero los que vencen antes. Los vouchers son válidos por ${cfg.dias_voucher} días ` +
              'desde el canje. Para sumar, muestra tu tarjeta digital o tu DNI al pagar.'}
        </p>
      </div>
    </section>
  );
}

/** Historia, visión y valores de la empresa. */
export function Nosotros() {
  return (
    <section className="s" id="nosotros">
      <div className="wrap">
        <div className="nos-cab">
          <img
            className="nos-logo"
            src={logoGrande}
            alt="Logo de La Cecilia Combustibles"
            width="240"
            height="240"
            loading="lazy"
            decoding="async"
          />
          <div>
            <h2>Nosotros</h2>
            <p className="lead">
              Una estación pensada para que cargues, compres y sigas tu camino.
            </p>
          </div>
        </div>
        <div className="tl">
          <div>
            <b>Nuestra historia</b>
            <br />
            Empezamos como una estación de barrio y crecimos junto a nuestros clientes. (Reemplaza
            este texto con la biografía real de la empresa.)
          </div>
          <div>
            <b>Visión</b>
            <br />
            Ser la estación de confianza de la zona, con atención rápida y tecnología al servicio
            del cliente.
          </div>
          <div>
            <b>Valores</b>
            <br />
            Confianza, rapidez y trato cercano.
          </div>
        </div>
      </div>
    </section>
  );
}

/** Franja con el botón que abre el libro de quejas. */
export function BandaLibro() {
  const { abrirLibro } = useUI();
  return (
    <section className="s libro-band" id="libro">
      <div className="wrap">
        <div className="lb">
          <div>
            <h2>Libro de quejas y sugerencias</h2>
            <p>
              ¿Algo no salió como esperabas o quieres felicitar al equipo? Cuéntanos y recibirás un
              número de seguimiento.
            </p>
          </div>
          <button type="button" className="btn p lg" data-libro onClick={abrirLibro}>
            Abrir libro de quejas
          </button>
        </div>
      </div>
    </section>
  );
}

/** Mientras se baja la página el botón de WhatsApp se corre a un lado (así no tapa «Agregar» ni otros botones);
 *  vuelve al subir, al llegar al final o al enfocarlo con el teclado. Solo tiene efecto en pantallas chicas (CSS). */
export function useWhatsAppFuera() {
  const [fuera, setFuera] = useState(false);
  useEffect(() => {
    let ultimo = window.scrollY;
    const alMover = () => {
      const y = window.scrollY;
      const d = y - ultimo;
      if (Math.abs(d) < 10) return;
      ultimo = y;
      const alFinal = window.innerHeight + y >= document.documentElement.scrollHeight - 120;
      setFuera(d > 0 && y > 240 && !alFinal);
    };
    window.addEventListener('scroll', alMover, { passive: true });
    return () => window.removeEventListener('scroll', alMover);
  }, []);
  return [fuera, setFuera];
}

/** Pie de página y botón flotante de WhatsApp. */
export function Pie() {
  const { abrirLibro } = useUI();
  const [fuera, setFuera] = useWhatsAppFuera();
  return (
    <>
      <footer>
        <div className="wrap">
          <div>
            <b>La Cecilia Combustibles</b>
            <br />© {new Date().getFullYear()}. Todos los derechos reservados.
          </div>
          <div>
            <a href={`https://wa.me/${WA_ESTACION}`} target="_blank" rel="noopener">
              WhatsApp
            </a>{' '}
            ·{' '}
            <a href="https://instagram.com/" target="_blank" rel="noopener">
              Instagram
            </a>{' '}
            ·{' '}
            <button type="button" className="link" data-libro onClick={abrirLibro}>
              Libro de quejas
            </button>
          </div>
        </div>
      </footer>
      <a
        className={`wa${fuera ? ' fuera' : ''}`}
        onFocus={() => setFuera(false)}
        href={`https://wa.me/${WA_ESTACION}?text=Hola%2C%20quisiera%20consultar...`}
        target="_blank"
        rel="noopener"
        aria-label="Escríbenos por WhatsApp"
        data-tip="Escríbenos por WhatsApp"
      >
        <IconoWhatsApp />
      </a>
    </>
  );
}
