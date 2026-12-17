// Filtros del catálogo del sitio (Mini-Mercado y Playa de combustibles): categoría, marca, presentación y orden.
// Lógica pura, sin navegador. La marca y la presentación se cargan en el panel; si un producto no las tiene,
// se intentan deducir del nombre ("Aceite YPF Elaion 10W-40 4 L") para que el filtro sirva desde el primer día.
import { norm } from './utils.js';

export const TODO = 'Todo';
export const ORDENES = [['relevancia', 'Relevancia'], ['precio_asc', 'Menor precio'], ['precio_desc', 'Mayor precio'], ['nombre', 'Nombre (A–Z)']];
export const filtroVacio = () => ({ cat: TODO, marcas: [], pres: [], orden: 'relevancia' });
export const hayFiltros = f => f.cat !== TODO || f.marcas.length > 0 || f.pres.length > 0;

// Orden preferido de las categorías de la playa (las demás van después, en orden alfabético).
const ORDEN_CATEGORIAS = ['aceites', 'liquidos refrigerantes', 'refrigerantes', 'lubricantes', 'combustibles'];

// Marcas conocidas que se reconocen en el nombre cuando el producto no tiene marca cargada.
export const MARCAS_CONOCIDAS = ['YPF', 'Elaion', 'Shell', 'Helix', 'Castrol', 'Total', 'Quartz', 'Mobil', 'Valvoline', 'Motul', 'Petronas',
  'Lubrax', 'Gulf', 'Prestone', 'Paraflu', 'Zerex', 'Coca-Cola', 'Pepsi', 'Sprite', 'Fanta', 'Villa del Sur', 'Speed', 'Monster', 'Red Bull'];

const UNIDADES = { l: ['L', 1000, 'vol'], lt: ['L', 1000, 'vol'], lts: ['L', 1000, 'vol'], litro: ['L', 1000, 'vol'], litros: ['L', 1000, 'vol'],
  ml: ['ml', 1, 'vol'], cc: ['ml', 1, 'vol'], kg: ['kg', 1000, 'peso'], kgs: ['kg', 1000, 'peso'], g: ['g', 1, 'peso'], gr: ['g', 1, 'peso'], grs: ['g', 1, 'peso'] };
const RE_MEDIDA = /(\d+(?:[.,]\d+)?)\s*(litros?|lts?|lt|l|ml|cc|kgs?|grs?|g)(?![a-z0-9])/gi;
const numTexto = n => String(n).replace('.', ',');

/** "5 litros", "5L", "5 lts" → { etiqueta: '5 L', familia: 'vol', valor: 5000 }. Texto libre ("Pack x6") → familia 'otro'. null si está vacío. */
export function leerPresentacion(texto) {
  const t = String(texto ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return null;
  const m = [...t.matchAll(RE_MEDIDA)];
  if (m.length === 1 && m[0][0].length === t.length) {
    const num = Number(m[0][1].replace(',', '.')), [unidad, factor, familia] = UNIDADES[m[0][2].toLowerCase()];
    if (num > 0) return { etiqueta: `${numTexto(num)} ${unidad}`, familia, valor: num * factor };
  }
  return { etiqueta: t, familia: 'otro', valor: Infinity };
}

/** Presentación del producto: la cargada en el panel o, si falta, la medida que aparece en el nombre. */
export function presentacionDe(p) {
  const cargada = leerPresentacion(p.presentacion);
  if (cargada) return cargada;
  const m = [...String(p.nombre ?? '').matchAll(RE_MEDIDA)].pop();
  return m ? leerPresentacion(`${m[1]} ${m[2]}`) : null;
}

/** Marca del producto: la cargada en el panel o, si falta, una marca conocida que aparezca en el nombre. */
export function marcaDe(p) {
  const cargada = String(p.marca ?? '').trim().replace(/\s+/g, ' ');
  if (cargada) return cargada;
  const n = ` ${norm(p.nombre)} `;
  return MARCAS_CONOCIDAS.find(m => n.includes(` ${norm(m)} `)) || '';
}

const clave = s => norm(s);
const ordenCategoria = c => { const i = ORDEN_CATEGORIAS.indexOf(norm(c)); return i < 0 ? 99 : i; };

/** Marca/presentación ya calculadas una sola vez por producto. */
export const enriquecer = prods => prods.map(p => ({ p, marca: marcaDe(p), pres: presentacionDe(p) }));

function pasa(x, f, { sinCat, sinMarca, sinPres }) {
  if (!sinCat && f.cat !== TODO && x.p.categoria !== f.cat) return false;
  if (!sinMarca && f.marcas.length && !f.marcas.some(m => clave(m) === clave(x.marca))) return false;
  if (!sinPres && f.pres.length && !(x.pres && f.pres.includes(x.pres.etiqueta))) return false;
  return true;
}

/** Productos que cumplen los filtros, ya ordenados. "ignorarCat": al buscar por texto no se limita a una categoría. */
export function filtrarProductos(prods, f, { ignorarCat = false } = {}) {
  const lista = enriquecer(prods).filter(x => pasa(x, f, { sinCat: ignorarCat })).map(x => x.p);
  const por = { precio_asc: (a, b) => a.precio - b.precio, precio_desc: (a, b) => b.precio - a.precio, nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es') }[f.orden];
  return por ? [...lista].sort(por) : lista;
}

/**
 * Opciones de cada filtro con su cantidad de productos, teniendo en cuenta los OTROS filtros activos
 * (así nunca se ofrece una combinación sin resultados). Una opción elegida siempre se mantiene visible.
 */
export function facetas(prods, f, { ignorarCat = false } = {}) {
  const todos = enriquecer(prods);
  const contar = (opciones, valorDe, exclusion) => {
    const filas = todos.filter(x => pasa(x, f, { sinCat: ignorarCat, ...exclusion }));
    return opciones.map(o => ({ ...o, n: filas.filter(x => valorDe(x, o)).length }));
  };
  const cats = [...new Set(todos.map(x => x.p.categoria))].sort((a, b) => ordenCategoria(a) - ordenCategoria(b) || a.localeCompare(b, 'es'))
    .map(valor => ({ valor, etiqueta: valor }));
  const categorias = contar(cats, (x, o) => x.p.categoria === o.valor, { sinCat: true });
  const totalCat = todos.filter(x => pasa(x, f, { sinCat: true })).length;

  const enCat = todos.filter(x => ignorarCat || f.cat === TODO || x.p.categoria === f.cat);
  const marcasMap = new Map();
  for (const x of enCat) if (x.marca && !marcasMap.has(clave(x.marca))) marcasMap.set(clave(x.marca), x.marca);
  for (const m of f.marcas) if (!marcasMap.has(clave(m))) marcasMap.set(clave(m), m);
  const marcas = contar([...marcasMap.values()].sort((a, b) => a.localeCompare(b, 'es')).map(valor => ({ valor })),
    (x, o) => clave(x.marca) === clave(o.valor), { sinMarca: true });

  const presMap = new Map();
  for (const x of enCat) if (x.pres && !presMap.has(x.pres.etiqueta)) presMap.set(x.pres.etiqueta, x.pres);
  for (const e of f.pres) if (!presMap.has(e)) presMap.set(e, leerPresentacion(e));
  const presOrden = [...presMap.values()].sort((a, b) => (a.familia === b.familia ? a.valor - b.valor : a.familia.localeCompare(b.familia)) || a.etiqueta.localeCompare(b.etiqueta, 'es'));
  const presentaciones = contar(presOrden.map(o => ({ valor: o.etiqueta })), (x, o) => x.pres?.etiqueta === o.valor, { sinPres: true });

  const marcarSel = (lista, sel, igual) => lista.map(o => ({ ...o, elegida: sel.some(s => igual(s, o.valor)), sinResultados: o.n === 0 }));
  return {
    total: totalCat,
    categorias: categorias.map(o => ({ ...o, elegida: f.cat === o.valor, sinResultados: o.n === 0 })),
    marcas: marcarSel(marcas, f.marcas, (a, b) => clave(a) === clave(b)),
    presentaciones: marcarSel(presentaciones, f.pres, (a, b) => a === b)
  };
}

/** Agrega o quita un valor de una lista de filtros. */
export const alternar = (lista, valor) => (lista.includes(valor) ? lista.filter(x => x !== valor) : [...lista, valor]);
