/*
 * SECCIONES DE LA PORTADA: cinta del club, catálogo, vouchers, club,
 * nosotros, libro de quejas y pie de página. Se usan en orden desde App.jsx.
 */
import logo from '../assets/logo.webp';
import logoGrande from '../assets/logo-grande.webp';
import { useEffect, useMemo, useState } from 'react';
import FondoSeccion from '../componentes/FondoSeccion.jsx';
import { IconoWhatsApp } from '../componentes/Iconos.jsx';
import { useCatalogo } from '../contextos/Catalogo.jsx';
import { useClub } from '../contextos/Club.jsx';
import { useUI } from '../contextos/UI.jsx';
import { WA_ESTACION } from '../lib/config.js';
import { NOSOTROS, NOSOTROS_FRASE } from '../lib/contenido.js';
import { SECC, nf } from '../lib/utils.js';
import { urlImagen } from '../lib/supabase.js';
import { traducirError } from '../lib/errores.js';
import { TODO, facetas, filtrarProductos, filtroVacio, hayFiltros } from '../lib/filtros.js';
import FiltrosCatalogo from './FiltrosCatalogo.jsx';
import TarjetaProducto from './TarjetaProducto.jsx';

// Recuadro para "no hay nada que mostrar".
const Vacio = ({ children }) => <div className="empty">{children}</div>;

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

// Textos propios de cada sección del catálogo. "grilla" es el id de la grilla de productos.
const SECCIONES_CATALOGO = {
  mercado: {
    grilla: 'mg',
    lead: 'Todo lo que necesitas para el camino, listo para retirar.',
    emoji: '🧊🥤',
    destacado: 'Hielo y bebidas siempre frías',
    detalle: 'Retiro rápido en el local, sin esperas.',
    vacio: 'No hay productos en esta categoría.'
  },
  playa: {
    grilla: 'pg',
    lead: 'Aceites, refrigerantes, lubricantes y vouchers de carga. Elige por marca y por litros.',
    emoji: '⛽',
    destacado: 'Carga con descuento',
    detalle: 'Vouchers prepagos para clientes registrados.',
    vacio: 'Pronto agregaremos productos.'
  }
};

/**
 * Una sección del catálogo: filtros (categoría, marca, presentación y orden) + grilla de productos.
 *   sec: 'mercado' | 'playa'
 *   resultados: lo que encontró el buscador (ver lib/buscador.js) o null si no se está buscando.
 *   Al buscar, la sección muestra solo lo encontrado; si no encontró nada, no aparece.
 */
function SeccionCatalogo({ sec, resultados }) {
  const { productos, fondos, estado, error, recargar } = useCatalogo();
  const [filtro, setF] = useState(filtroVacio);
  const txt = SECCIONES_CATALOGO[sec];
  const buscando = !!resultados && estado === 'ok';
  // Foto de fondo que se elige en el panel (Fondos). Al buscar no se muestra.
  const fondo = fondos.find(x => x.seccion === sec);
  const foto = buscando ? '' : urlImagen('fondos', fondo?.imagen);

  // Cada búsqueda empieza sin filtros: así los que estaban puestos no esconden resultados.
  const clave = buscando ? resultados.terminos.join(' ') : '';
  const [claveAnterior, setClaveAnterior] = useState(clave);
  if (clave !== claveAnterior) {
    setClaveAnterior(clave);
    setF(filtroVacio());
  }

  // Productos de la sección: todos o, al buscar, los encontrados (los que mejor coinciden, primero).
  const base = useMemo(
    () => (buscando ? resultados.productos : productos).filter(p => p.seccion === sec),
    [buscando, resultados, productos, sec]
  );
  // Una categoría que ya no existe no deja el catálogo vacío: se vuelve a «Todo».
  const f =
    filtro.cat === TODO || base.some(p => p.categoria === filtro.cat)
      ? filtro
      : { ...filtro, cat: TODO };
  const lista = filtrarProductos(base, f);

  const filtros = estado === 'ok' && (
    <FiltrosCatalogo
      id={sec}
      prods={base}
      fac={facetas(base, f)}
      f={f}
      setF={setF}
      cuantos={lista.length}
    />
  );

  return (
    <section className={`s${foto ? ' con-foto' : ''}`} id={sec} hidden={buscando && !base.length}>
      {foto && <FondoSeccion url={foto} intensidad={fondo.intensidad} />}
      <div className="wrap">
        <h2>
          {SECC[sec]}
          {buscando && <span className="res-n">{base.length}</span>}
        </h2>
        {!buscando && (
          <>
            <p className="lead">{txt.lead}</p>
            <div className="hero-img">
              <div className="em" aria-hidden="true">
                {txt.emoji}
              </div>
              <div>
                <b>{txt.destacado}</b>
                <br />
                <span style={{ color: 'var(--mut)' }}>{txt.detalle}</span>
              </div>
            </div>
          </>
        )}
        {/* Al buscar, los filtros quedan plegados para que se vean primero los productos. */}
        {buscando
          ? base.length > 1 && (
              <details className="res-filtros">
                <summary>Filtrar y ordenar estos resultados</summary>
                {filtros}
              </details>
            )
          : filtros}
        <div className="grid" id={txt.grilla} aria-live={buscando ? 'off' : 'polite'}>
          {estado === 'cargando' ? (
            <Vacio>Cargando productos…</Vacio>
          ) : estado === 'error' ? (
            // El error se muestra una sola vez, en la primera sección.
            sec === 'mercado' && (
              <Vacio>
                {traducirError(error)}{' '}
                <button type="button" className="btn" data-retry onClick={recargar}>
                  Reintentar
                </button>
              </Vacio>
            )
          ) : lista.length ? (
            lista.map(p => (
              <TarjetaProducto key={p.id} p={p} terminos={buscando ? resultados.terminos : null} />
            ))
          ) : hayFiltros(f) ? (
            <Vacio>
              Ningún producto cumple con estos filtros.{' '}
              <button
                type="button"
                className="btn"
                data-limpiar
                onClick={() => setF(filtroVacio())}
              >
                Quitar filtros
              </button>
            </Vacio>
          ) : (
            <Vacio>{txt.vacio}</Vacio>
          )}
        </div>
      </div>
    </section>
  );
}

/** Mini-Mercado y Playa de combustibles. Al buscar va primero la sección que mejor coincide. */
export function Catalogo({ resultados }) {
  const orden = resultados?.secciones || ['mercado', 'playa'];
  return orden.map(sec => <SeccionCatalogo key={sec} sec={sec} resultados={resultados} />);
}

/**
 * Vouchers de descuento vigentes. Si el club tiene un canje del mismo porcentaje, el botón dice
 * cuántos puntos cuesta y lleva a canjearlo; si no, abre WhatsApp para pedirlo (antes «Obtener»
 * llevaba siempre al club, aunque ese voucher no se pudiera conseguir ahí).
 */
export function Vouchers() {
  const { vouchers, estado } = useCatalogo();
  const { abrirClub, canjes = [], disponible } = useClub();
  const canjeDe = v =>
    disponible !== false &&
    [...canjes].sort((a, b) => a.puntos - b.puntos).find(k => k.porcentaje === v.porcentaje);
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
              vouchers.map((v, k) => {
                const canje = canjeDe(v);
                return (
                  <div className="vch" key={v.id ?? k}>
                    <div className="n">{v.porcentaje}%</div>
                    <b>{v.nombre}</b>
                    <p>{v.descripcion}</p>
                    {canje ? (
                      <button
                        type="button"
                        className="btn p"
                        data-reg
                        onClick={() => abrirClub('objetivos')}
                      >
                        Canjear por {nf(canje.puntos)} puntos
                      </button>
                    ) : (
                      <a
                        className="btn p"
                        data-reg
                        href={`https://wa.me/${WA_ESTACION}?text=${encodeURIComponent(`Hola, quiero el voucher «${v.nombre}» (${v.porcentaje}%). ¿Cómo lo consigo?`)}`}
                        target="_blank"
                        rel="noopener"
                      >
                        Consultar cómo obtenerlo
                      </a>
                    )}
                  </div>
                );
              })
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
            <p className="lead">{NOSOTROS_FRASE}</p>
          </div>
        </div>
        <div className="tl">
          {NOSOTROS.map(n => (
            <div key={n.titulo}>
              <b>{n.titulo}</b>
              <br />
              {n.texto}
            </div>
          ))}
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
