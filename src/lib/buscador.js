/*
 * BUSCADOR DE TODA LA PÁGINA. Lógica pura, sin navegador.
 * Busca en los productos de las dos secciones y en el resto del sitio: promociones, vouchers,
 * La Cecilia Club, «Nosotros» y las acciones (libro de quejas, comprobantes, WhatsApp…).
 *   · Alcanza con una parte de la palabra: «ace» encuentra «Aceite».
 *   · No importan las mayúsculas, las tildes, los guiones ni el orden de las palabras.
 *   · Si ningún producto tiene todas las palabras, se muestran los que tienen alguna.
 */
import { WA_ESTACION } from './config.js';
import { NOSOTROS, enlacePromo } from './contenido.js';
import { marcaDe, presentacionDe } from './filtros.js';
import { nf, norm } from './utils.js';

/** Letras o números que hay que escribir, como mínimo, para empezar a buscar. */
export const MINIMO = 2;

// Palabras que no ayudan a encontrar nada: se ignoran, salvo que no se haya escrito otra cosa.
const VACIAS = new Set(
  'a al con de del el en la las lo los mi mis para por que se su un una y'.split(' ')
);

// Separa un texto en palabras normalizadas: «Coca-Cola 2,25 L» → ['coca', 'cola', '2', '25', 'l'].
const palabras = t => norm(t).match(/[a-z0-9]+/g) || [];

/** Palabras que se van a buscar, sin repetir. Lista vacía = todavía no hay nada para buscar. */
export function terminosDe(texto) {
  const todas = [...new Set(palabras(texto))];
  if (todas.join('').length < MINIMO) return [];
  const utiles = todas.filter(p => !VACIAS.has(p));
  return utiles.length ? utiles : todas;
}

// Formas de una palabra que se aceptan: la escrita y su singular («aceites» → «aceite»).
function variantes(termino) {
  const v = [termino];
  if (/^[a-z]{4,}s$/.test(termino)) v.push(termino.slice(0, -1));
  if (/^[a-z]{5,}es$/.test(termino)) v.push(termino.slice(0, -2));
  return v;
}

/**
 * Qué tan bien coincide una palabra buscada con un campo ya separado en palabras:
 *   3 = es igual · 2 = una palabra empieza así · 1 = está en el medio · 0 = no está.
 */
function nivel(campo, termino) {
  let mejor = 0;
  for (const v of variantes(termino)) {
    for (let i = 0; i < campo.length; i++) {
      if (campo[i] === v) return 3;
      // Un número de una cifra tiene que ser igual: «4 litros» no es «10W-40» ni «473 ml».
      if (/^\d$/.test(v)) continue;
      if (campo[i].startsWith(v)) mejor = 2;
      // En el medio de una palabra, solo desde 3 letras (con 2 coincidiría casi cualquier cosa).
      else if (v.length >= 3 && campo[i].includes(v)) mejor = Math.max(mejor, 1);
      // Escrito todo junto: «cocacola» → «Coca-Cola», «10w40» → «10W-40», «4l» → «4 L».
      else if (
        v.length > campo[i].length &&
        v.startsWith(campo[i]) &&
        campo
          .slice(i, i + 5)
          .join('')
          .startsWith(v)
      )
        mejor = 2;
    }
  }
  return mejor;
}

// Cuánto vale cada campo: lo que coincide en el título va antes que lo que coincide en el texto.
const PESOS = { titulo: 10, claves: 5, texto: 1 };

/** Prepara un elemento para buscarlo: separa sus textos en palabras una sola vez. */
const indexar = (dato, { titulo, claves = '', texto = '' }) => ({
  dato,
  campos: { titulo: palabras(titulo), claves: palabras(claves), texto: palabras(texto) }
});

// Puntos de un elemento y cuántas de las palabras buscadas tiene.
function puntuar({ campos }, terminos) {
  let puntos = 0;
  let aciertos = 0;
  for (const t of terminos) {
    const p = Math.max(...Object.entries(PESOS).map(([c, peso]) => peso * nivel(campos[c], t)));
    if (p) aciertos++;
    puntos += p;
  }
  return { puntos, aciertos };
}

// Elementos que tienen todas las palabras o, con "alguna", al menos una. Los mejores van primero.
function coincidencias(indice, terminos, { alguna = false } = {}) {
  // Con una sola palabra en común, las muy cortas («4», «l») no dicen nada: no cuentan.
  const usar = alguna ? terminos.filter(t => t.length >= 3) : terminos;
  if (!usar.length) return [];
  return indice
    .map(e => ({ dato: e.dato, ...puntuar(e, usar) }))
    .filter(x => (alguna ? x.aciertos > 0 : x.aciertos === usar.length))
    .sort((a, b) => b.aciertos - a.aciertos || b.puntos - a.puntos);
}

// Otras formas de escribir cada unidad: «4 L» también se encuentra como «4 litros».
const UNIDAD_LARGA = { L: 'litros lts', ml: 'cc mililitros', kg: 'kilos', g: 'gramos grs' };

/** Índice de los productos (de las dos secciones). */
export const indiceProductos = productos =>
  productos.map(p => {
    const pres = presentacionDe(p)?.etiqueta || '';
    const unidad = UNIDAD_LARGA[pres.split(' ').at(-1)] || '';
    return indexar(p, {
      titulo: p.nombre,
      claves: `${p.categoria} ${marcaDe(p)} ${pres} ${unidad}`,
      texto: `${p.descripcion || ''} ${p.detalle || ''}`
    });
  });

/**
 * Todo lo que se puede encontrar además de los productos. Cada elemento tiene:
 *   id · tipo (etiqueta que se ve) · icono · titulo · texto · claves (palabras extra, no se ven)
 *   y a dónde lleva: href (una sección o una página) o accion (algo que se abre en el sitio).
 */
export function elementosPagina({ promos = [], vouchers = [], club = null }) {
  const seccion = (id, icono, titulo, texto, claves) => ({
    id: `sec-${id}`,
    tipo: 'Sección',
    icono,
    titulo,
    texto,
    claves,
    href: `#${id}`
  });
  const accion = (nombre, icono, titulo, texto, claves) => ({
    id: `acc-${nombre}`,
    tipo: 'Servicio',
    icono,
    titulo,
    texto,
    claves,
    accion: nombre
  });
  return [
    ...promos.map((s, k) => ({
      id: `promo-${s.id ?? k}`,
      tipo: 'Promoción',
      icono: s.emoji || '🎉',
      titulo: s.titulo,
      texto: s.descripcion,
      claves: 'promocion oferta',
      href: enlacePromo(s)
    })),
    ...vouchers.map((v, k) => ({
      id: `voucher-${v.id ?? k}`,
      tipo: 'Voucher',
      icono: '🎟️',
      titulo: `${v.nombre} · ${v.porcentaje}%`,
      texto: v.descripcion,
      claves: 'voucher descuento',
      href: '#promos'
    })),
    seccion(
      'mercado',
      '🛒',
      'Mini-Mercado',
      'Todo lo que necesitas para el camino, listo para retirar.',
      'minimercado kiosco almacen tienda hielo bebidas'
    ),
    seccion(
      'playa',
      '⛽',
      'Playa de combustibles',
      'Aceites, refrigerantes, lubricantes y vouchers de carga.',
      'nafta gasoil diesel surtidor carga'
    ),
    seccion(
      'promos',
      '🏷️',
      'Promociones y vouchers',
      'Vouchers de carga para clientes registrados.',
      'ofertas descuentos ahorro'
    ),
    ...(club
      ? [
          seccion(
            'club',
            '⭐',
            'La Cecilia Club',
            'Súmate gratis, acumula puntos en cada compra y canjéalos por descuentos.',
            'programa puntos socio tarjeta canje beneficios regalo'
          ),
          ...(club.productos || []).map(p => ({
            id: `regla-${p.codigo}`,
            tipo: 'Club: cuánto sumas',
            icono: p.seccion === 'playa' ? '⛽' : '🛒',
            titulo: p.nombre,
            texto: `Sumas ${p.puntos_por_mil} ${p.puntos_por_mil === 1 ? 'punto' : 'puntos'} por cada $1.000.`,
            claves: p.seccion === 'playa' ? 'combustible' : '',
            href: '#club'
          })),
          ...(club.canjes || []).map(k => ({
            id: `canje-${k.id}`,
            tipo: 'Club: canje',
            icono: '🎁',
            titulo: k.nombre,
            texto: `${nf(k.puntos)} puntos · ${k.condicion || ''}`,
            claves: 'canje premio',
            href: '#club'
          }))
        ]
      : []),
    ...NOSOTROS.map((n, k) => ({
      id: `nosotros-${k}`,
      tipo: 'Nosotros',
      icono: '🏠',
      titulo: n.titulo,
      texto: n.texto,
      claves: 'nosotros empresa quienes somos',
      href: '#nosotros'
    })),
    accion(
      'libro',
      '📖',
      'Libro de quejas y sugerencias',
      'Cuéntanos qué pasó o felicita al equipo. Recibes un número de seguimiento.',
      'reclamo felicitacion opinion'
    ),
    accion(
      'cuenta',
      '👤',
      'Mi cuenta',
      'Ingresa o crea tu cuenta: tus datos, vehículos, puntos y vouchers.',
      'ingresar registrarse iniciar sesion login perfil contraseña familia'
    ),
    accion(
      'comprobante',
      '🧾',
      'Enviar comprobante de pago',
      'Sube la foto o el PDF de tu transferencia.',
      'pagar pago'
    ),
    accion('carrito', '🛍️', 'Tu carrito', 'Revisa tu pedido y finalízalo.', 'compra comprar'),
    {
      id: 'whatsapp',
      tipo: 'Contacto',
      icono: '💬',
      titulo: 'WhatsApp',
      texto: 'Escríbenos para consultar lo que necesites.',
      claves: 'telefono celular contacto mensaje ayuda',
      href: `https://wa.me/${WA_ESTACION}`
    }
  ];
}

/** Índice del resto de la página. */
export const indicePagina = elementos => elementos.map(e => indexar(e, e));

/**
 * Busca en toda la página. Devuelve null si todavía no hay nada para buscar, o:
 *   terminos: palabras buscadas (para resaltarlas)
 *   productos / pagina: resultados, los mejores primero
 *   parcial: true si ningún producto tenía todas las palabras y se muestran los que tienen alguna
 *   secciones: ['playa', 'mercado'] en el orden en que conviene mostrarlas
 */
export function buscar(texto, { productos, pagina }) {
  const terminos = terminosDe(texto);
  if (!terminos.length) return null;
  let prods = coincidencias(productos, terminos);
  let pag = coincidencias(pagina, terminos);
  let parcial = false;
  if (terminos.length > 1 && !prods.length) {
    prods = coincidencias(productos, terminos, { alguna: true });
    parcial = prods.length > 0;
    if (!pag.length) {
      pag = coincidencias(pagina, terminos, { alguna: true });
      parcial ||= pag.length > 0;
    }
  }
  // Primero la sección que tiene el producto que mejor coincide.
  const secciones = [...new Set([...prods.map(x => x.dato.seccion), 'mercado', 'playa'])];
  return {
    terminos,
    productos: prods.map(x => x.dato),
    pagina: pag.map(x => x.dato),
    parcial,
    secciones
  };
}

/**
 * Divide un texto en partes para resaltar lo buscado: [{ texto, marca }].
 * Se busca en el texto normalizado y se marca en el original («Líquidos» con «liqui»).
 */
export function resaltar(texto, terminos) {
  const original = String(texto ?? '');
  // pos[i] = lugar, en el texto original, de la letra i del texto normalizado.
  const pos = [];
  let plano = '';
  for (let i = 0; i < original.length; i++)
    for (const c of norm(original[i])) {
      plano += c;
      pos.push(i);
    }
  const marcada = new Array(original.length).fill(false);
  for (const t of terminos || [])
    for (const v of variantes(t)) {
      // INICIO = comienzo de una palabra. Las de 1 o 2 letras se marcan solo ahí, como al buscar.
      const INICIO = '(^|[^a-z0-9])';
      const tal = `${v.length < 3 ? INICIO : '()'}(${v})`;
      // Si no está tal cual, se aceptan guiones y espacios entre las letras («cocacola»).
      const re = new RegExp(tal).test(plano) ? tal : `${INICIO}(${[...v].join('[^a-z0-9]*')})`;
      for (const m of plano.matchAll(new RegExp(re, 'g'))) {
        const desde = m.index + m[1].length;
        for (let i = pos[desde]; i <= pos[desde + m[2].length - 1]; i++) marcada[i] = true;
      }
    }
  const partes = [];
  for (let i = 0; i < original.length; i++) {
    const ultima = partes.at(-1);
    if (ultima && ultima.marca === marcada[i]) ultima.texto += original[i];
    else partes.push({ texto: original[i], marca: marcada[i] });
  }
  return partes;
}
