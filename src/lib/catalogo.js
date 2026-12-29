// Catálogo del panel (productos, promociones y vouchers): definición de los formularios, validación y filtros.
// Lógica pura, sin navegador, para poder probarla. El guardado real y los permisos los aplica la base de datos.
import { norm } from './utils.js';

/** Texto para columnas de verdadero / falso. */
export const SI_NO = v => (v ? 'Sí' : 'No');
/** Nombre de cada sección (la clave es el valor guardado en la base). */
export const SECCION = { mercado: 'Mini-Mercado', playa: 'Playa de combustibles' };
/** Para armar leyendas como "Editar producto". */
export const SINGULAR = {
  productos: 'producto',
  marcas: 'marca',
  promociones: 'promoción',
  vouchers: 'voucher',
  fondos: 'fondo'
};

// Íconos para elegir con un toque (además se puede escribir otro emoji).
export const EMOJIS_PROMO = [
  ['⭐', 'Estrella'],
  ['⛽', 'Surtidor'],
  ['🛢️', 'Aceite'],
  ['🧊', 'Hielo'],
  ['🥤', 'Gaseosa'],
  ['🍺', 'Cerveza'],
  ['☕', 'Café'],
  ['🥐', 'Medialuna'],
  ['🍔', 'Comida'],
  ['🍫', 'Golosinas'],
  ['🎁', 'Regalo'],
  ['🎉', 'Festejo'],
  ['🎂', 'Cumpleaños'],
  ['💳', 'Tarjeta'],
  ['💰', 'Ahorro'],
  ['🏷️', 'Oferta'],
  ['🚗', 'Auto'],
  ['🏍️', 'Moto'],
  ['🚚', 'Camión'],
  ['🔧', 'Taller'],
  ['🧽', 'Lavado'],
  ['❄️', 'Frío'],
  ['☀️', 'Verano'],
  ['🔥', 'Imperdible']
];
export const EMOJIS_PROD = [
  ['📦', 'Caja'],
  ['🧊', 'Hielo'],
  ['🥤', 'Gaseosa'],
  ['💧', 'Agua'],
  ['⚡', 'Energizante'],
  ['🍺', 'Cerveza'],
  ['🧃', 'Jugo'],
  ['☕', 'Café'],
  ['🥐', 'Medialuna'],
  ['🥪', 'Sándwich'],
  ['🍫', 'Chocolate'],
  ['🍬', 'Caramelos'],
  ['🍪', 'Galletitas'],
  ['🛢️', 'Aceite'],
  ['🧴', 'Líquido'],
  ['🧽', 'Limpieza'],
  ['🔧', 'Herramienta'],
  ['🔋', 'Batería'],
  ['⛽', 'Combustible'],
  ['🧯', 'Matafuego'],
  ['🗺️', 'Mapa'],
  ['🧻', 'Papel']
];
// Lugares del sitio a los que puede llevar el botón de una promoción.
export const ENLACES = [
  ['#promos', 'Promociones y vouchers'],
  ['#club', 'La Cecilia Club'],
  ['#mercado', 'Mini-Mercado'],
  ['#playa', 'Playa de combustibles'],
  ['#nosotros', 'Nosotros'],
  ['#libro', 'Libro de quejas y sugerencias']
];
// Marca y presentación son obligatorias al cargar un producto, salvo en estas categorías (vouchers de carga).
export const CATEGORIAS_SIN_MARCA = ['combustibles'];
/** ¿Esta categoría obliga a cargar marca y presentación? */
export const requiereMarca = categoria =>
  !CATEGORIAS_SIN_MARCA.includes(norm(String(categoria ?? '').trim()));
/** Texto de la columna "Lleva a" de las promociones. */
export const nombreEnlace = v =>
  !v ? 'Promociones y vouchers' : ENLACES.find(x => x[0] === v)?.[1] || v;

// Imágenes: cada sección guarda sus archivos en su propio bucket público de Supabase Storage.
export const BUCKET = {
  promociones: 'promos',
  productos: 'productos',
  marcas: 'marcas',
  fondos: 'fondos'
};
/** Archivo SQL que habilita las imágenes de cada tabla (para avisar si no se ejecutó). */
export const MIGRACION_IMG = {
  promociones: '11_promos_imagen.sql',
  productos: '12_productos_imagen.sql',
  marcas: '17_marcas.sql',
  fondos: '19_fondos.sql'
};
/** Qué tanto se nota la foto de fondo de una sección. */
export const INTENSIDADES = [
  ['suave', 'Suave (recomendada)'],
  ['media', 'Media'],
  ['fuerte', 'Fuerte']
];

/**
 * DEFINICIÓN DE LOS FORMULARIOS. EditorCatalogo.jsx recorre "campos" y dibuja cada uno: para
 * agregar un campo alcanza con sumarlo acá (y crear la columna en la base).
 * Claves de cada campo:
 * k = columna de la base · l = etiqueta · tipo = control (sin tipo: texto) · req = obligatorio
 * max = largo máximo · min / maxNum = límites de un número · entero = sin decimales
 * def = valor por defecto
 * ops = opciones · ph = texto de ejemplo · ayuda = aclaración debajo del campo
 * lista / sug = sugerencias al escribir · reqMsg = mensaje de error propio
 * exige = formato obligatorio · exento = no se exige en CATEGORIAS_SIN_MARCA
 * fijo (de la tabla) = las filas ya existen: no se agregan ni se borran, solo se editan
 * nulo = vacío se guarda como null · privado = va en otra tabla · columna = SQL que la crea
 */
export const CATALOGO = {
  productos: {
    titulo: 'Productos',
    orden: 'nombre',
    campos: [
      {
        k: 'seccion',
        l: 'Sección',
        tipo: 'select',
        ops: [
          ['mercado', 'Mini-Mercado'],
          ['playa', 'Playa de combustibles']
        ]
      },
      {
        k: 'categoria',
        l: 'Categoría (ej.: Bebidas)',
        req: true,
        max: 40,
        lista: true,
        sug: ['Aceites', 'Líquidos refrigerantes', 'Lubricantes', 'Combustibles'],
        ayuda:
          'Es el filtro principal del sitio. En la playa: Aceites, Líquidos refrigerantes, Lubricantes… Escribe siempre igual para que se agrupen.'
      },
      {
        k: 'marca',
        l: 'Marca',
        req: true,
        exento: true,
        max: 40,
        lista: true,
        columna: '16_filtros_productos.sql',
        ph: 'Ej.: YPF, Shell, Coca-Cola',
        reqMsg: 'Escribe la marca del producto (ej.: YPF, Shell, Coca-Cola).',
        ayuda:
          'Obligatoria. La ve el cliente en la tarjeta y en la ficha, y sirve para filtrar. Escríbela siempre igual. En «Combustibles» (vouchers) no hace falta.'
      },
      {
        k: 'presentacion',
        l: 'Presentación (tamaño del envase)',
        req: true,
        exento: true,
        exige: /\d/,
        max: 20,
        lista: true,
        columna: '16_filtros_productos.sql',
        ph: 'Ej.: 1 L, 4 L, 20 L, 473 ml, 2 kg',
        reqMsg: 'Escribe la presentación con su cantidad (ej.: 1 L, 4 L, 473 ml, 2 kg).',
        ayuda:
          'Obligatoria. La ve el cliente y sirve para filtrar por litros o kilos. En «Combustibles» (vouchers) no hace falta.'
      },
      { k: 'nombre', l: 'Nombre', req: true, max: 120 },
      { k: 'descripcion', l: 'Descripción corta (se ve en la tarjeta)', max: 300 },
      {
        k: 'detalle',
        l: 'Más información (opcional)',
        tipo: 'textarea',
        max: 1500,
        columna: '14_productos_detalle.sql',
        ph: 'Ej.:\nAceite semisintético para motores nafteros.\n- Viscosidad 10W-40\n- Cambiar cada 10.000 km o 6 meses',
        ayuda:
          'Se lee en la ficha del producto: características, modo de uso, compatibilidad, recomendaciones. Los renglones que empiezan con «-» se muestran como lista.'
      },
      { k: 'precio', l: 'Precio ($)', tipo: 'number', req: true },
      {
        k: 'voucher_monto',
        l: 'Valor del voucher de carga ($, solo si es un voucher)',
        tipo: 'number',
        nulo: true,
        min: 1,
        maxNum: 10000000,
        columna: '20_compras.sql',
        ph: 'Ej.: 20000',
        ayuda:
          'Déjalo vacío en los productos comunes. Si lo completas, cuando confirmes el pago del pedido el cliente recibe en «Mis vouchers» un código con QR por ese valor, para usar al cargar combustible.'
      },
      {
        k: 'imagen',
        l: 'Foto del producto (opcional)',
        tipo: 'imagen',
        ancho: 1000,
        alto: 1000,
        minimo: 300,
        sin: 'Sin foto: en el sitio se muestra el ícono.',
        ayuda:
          'JPG, PNG o WEBP. Ideal: el producto centrado, con fondo claro y la foto cuadrada o apaisada. La achicamos sola para que cargue rápido.'
      },
      {
        k: 'emoji',
        l: 'Ícono (se muestra si no hay foto)',
        tipo: 'emoji',
        ops: EMOJIS_PROD,
        def: '📦'
      },
      {
        k: 'proveedor',
        l: 'Proveedor (privado: no se muestra en el sitio)',
        max: 80,
        privado: true,
        lista: 'proveedores'
      },
      { k: 'activo', l: 'Visible en el sitio', tipo: 'checkbox', def: true }
    ]
  },
  marcas: {
    titulo: 'Marcas',
    orden: 'orden',
    campos: [
      {
        k: 'nombre',
        l: 'Nombre de la marca',
        req: true,
        max: 40,
        lista: true,
        ph: 'Ej.: YPF, Coca-Cola, Quilmes',
        ayuda: 'Escríbelo igual que en el campo «Marca» de los productos, así se unen solos.'
      },
      {
        k: 'imagen',
        l: 'Logo (opcional)',
        tipo: 'imagen',
        ancho: 400,
        alto: 400,
        minimo: 120,
        sin: 'Sin logo: el círculo muestra las iniciales de la marca.',
        ayuda:
          'JPG, PNG o WEBP. Ideal: el logo centrado, cuadrado y con fondo blanco o transparente. Se muestra dentro de un círculo.'
      },
      {
        k: 'orden',
        l: 'Orden (las de número menor van primero)',
        tipo: 'number',
        entero: true,
        def: 0
      },
      { k: 'activo', l: 'Visible en el sitio', tipo: 'checkbox', def: true }
    ]
  },
  promociones: {
    titulo: 'Promociones (carrusel)',
    orden: 'orden',
    campos: [
      { k: 'titulo', l: 'Título', req: true, max: 80 },
      { k: 'descripcion', l: 'Descripción', max: 200 },
      {
        k: 'imagen',
        l: 'Imagen (opcional)',
        tipo: 'imagen',
        ancho: 1600,
        alto: 1200,
        minimo: 600,
        sin: 'Sin imagen: se usa el color y el ícono.',
        ayuda:
          'JPG, PNG o WEBP. Ideal horizontal (por ejemplo 1600 × 900). La achicamos sola para que cargue rápido. El título y el botón se ven encima de la imagen.'
      },
      {
        k: 'emoji',
        l: 'Ícono (se muestra si no hay imagen)',
        tipo: 'emoji',
        ops: EMOJIS_PROMO,
        def: '⭐'
      },
      { k: 'color', l: 'Color de fondo', tipo: 'color', def: '#065f46' },
      {
        k: 'boton',
        l: 'Texto del botón (opcional)',
        max: 30,
        nulo: true,
        ph: 'Ej.: Quiero sumarme · si lo dejas vacío dice «Ver promoción»'
      },
      { k: 'enlace', l: '¿A dónde lleva el botón?', tipo: 'enlace', nulo: true },
      { k: 'orden', l: 'Orden', tipo: 'number', entero: true, def: 0 },
      { k: 'activo', l: 'Visible en el sitio', tipo: 'checkbox', def: true }
    ]
  },
  fondos: {
    titulo: 'Fondos de las secciones',
    orden: 'id',
    fijo: true,
    campos: [
      {
        k: 'imagen',
        l: 'Foto de fondo',
        tipo: 'imagen',
        ancho: 1920,
        alto: 1280,
        minimo: 1200,
        sin: 'Sin foto: la sección se ve como siempre, con fondo liso.',
        ayuda:
          'JPG, PNG o WEBP. Ideal: una foto horizontal y bien iluminada del local, sin textos ni caras en primer plano. La achicamos sola para que cargue rápido.'
      },
      { k: 'intensidad', l: '¿Cuánto se nota la foto?', tipo: 'select', ops: INTENSIDADES },
      { k: 'activo', l: 'Visible en el sitio', tipo: 'checkbox', def: true }
    ]
  },
  vouchers: {
    titulo: 'Vouchers',
    orden: 'orden',
    campos: [
      { k: 'nombre', l: 'Nombre', req: true, max: 60 },
      {
        k: 'porcentaje',
        l: 'Descuento (%)',
        tipo: 'number',
        entero: true,
        req: true,
        min: 1,
        maxNum: 100
      },
      { k: 'descripcion', l: 'Descripción', max: 200 },
      { k: 'orden', l: 'Orden', tipo: 'number', entero: true, def: 0 },
      { k: 'activo', l: 'Visible en el sitio', tipo: 'checkbox', def: true }
    ]
  }
};

/** Campos que no se pueden ofrecer porque falta una migración de Supabase (columna o tabla inexistente). */
export function camposNoDisponibles(tabla, filas, sinTablaProveedores) {
  const def = CATALOGO[tabla];
  const falta = {};
  const muestra = filas?.[0];
  for (const c of def.campos) {
    if (c.tipo === 'imagen' && muestra && !('imagen' in muestra))
      falta[c.k] =
        `Para subir imágenes, ejecuta supabase/${MIGRACION_IMG[tabla]} en Supabase (ver README).`;
    else if (c.columna && muestra && !(c.k in muestra))
      falta[c.k] =
        `Para cargar «${c.l.replace(/ \(.*\)$/, '')}», ejecuta supabase/${c.columna} en Supabase (ver README).`;
    else if (c.privado && sinTablaProveedores) falta[c.k] = '';
  }
  return falta;
}

/** Valores iniciales de un formulario (texto, no números), a partir de la fila a editar o de los valores por defecto. */
export function valoresIniciales(tabla, fila) {
  const v = {};
  for (const c of CATALOGO[tabla].campos) {
    const x = fila ? fila[c.k] : (c.def ?? '');
    if (c.tipo === 'emoji') {
      const propio = !!x && !c.ops.some(([e]) => e === x);
      v[c.k] = propio ? '__otro' : x;
      v[c.k + '_otro'] = propio ? x : '';
    } else if (c.tipo === 'enlace') {
      const externo = !!x && /^https:/.test(x);
      v[c.k] = externo ? '__otro' : x || '';
      v[c.k + '_url'] = externo ? x : '';
    } else if (c.tipo === 'checkbox') v[c.k] = !!x;
    else if (c.tipo === 'select')
      v[c.k] = x || c.ops[0][0]; // como el <select> nativo: sin valor, la primera opción
    else v[c.k] = x ?? '';
  }
  return v;
}

/** Opciones del desplegable de enlaces (si la promoción tiene una sección desconocida, se agrega para no perderla). */
export function opcionesEnlace(valor) {
  const externo = !!valor && /^https:/.test(valor);
  const conocido = !valor || ENLACES.some(([h]) => h === valor);
  return [
    ['', 'Promociones y vouchers (predeterminado)'],
    ...ENLACES.filter(([h]) => h !== '#promos'),
    ...(!conocido && !externo ? [[valor, `Sección ${valor}`]] : []),
    ['__otro', 'Otra página web (https://…)']
  ];
}

/**
 * Convierte lo escrito en el formulario en datos para guardar.
 *   → { datos, reglas, privados }  (reglas: [campo, esValido, mensaje] para mostrar errores)
 * "omitir": claves de campos que no se ofrecen (falta una migración).
 */
export function armarDatos(tabla, v, omitir = {}) {
  const datos = {};
  const reglas = [];
  const privados = {};
  for (const c of CATALOGO[tabla].campos) {
    if (c.k in omitir) continue;
    const x = v[c.k];
    if (c.privado) {
      const t = String(x ?? '').trim();
      if (t) reglas.push([c.k, t.length >= 2, 'Mínimo 2 caracteres (o déjalo vacío).']);
      privados[c.k] = t;
      continue;
    }
    if (c.tipo === 'checkbox') {
      datos[c.k] = !!x;
      continue;
    }
    if (c.tipo === 'imagen') continue; // se sube aparte
    if (c.tipo === 'emoji') {
      const otro = x === '__otro';
      const e = otro ? String(v[c.k + '_otro'] ?? '').trim() : x;
      if (otro)
        reglas.push([
          c.k + '_otro',
          e.length >= 1 && e.length <= 16 && !/[<>"]/.test(e),
          'Escribe o pega un emoji.'
        ]);
      datos[c.k] = e || c.def;
      continue;
    }
    if (c.tipo === 'enlace') {
      const otro = x === '__otro';
      const url = String(v[c.k + '_url'] ?? '').trim();
      if (otro)
        reglas.push([
          c.k + '_url',
          /^https:\/\/[^\s"<>]{3,}$/.test(url),
          'Escribe la dirección completa, empezando con https://'
        ]);
      datos[c.k] = otro ? url : x || null;
      continue;
    }
    let t = String(x ?? '').trim();
    if (c.tipo === 'number') {
      const n = Number(t);
      const enRango = n >= (c.min ?? 0) && (c.maxNum == null || n <= c.maxNum);
      const conDecimales = !!c.entero && Number.isFinite(n) && !Number.isInteger(n);
      const ok = t !== '' && Number.isFinite(n) && enRango && !conDecimales;
      if (c.req || t !== '')
        reglas.push([
          c.k,
          ok,
          `Ingresa un número ${conDecimales ? 'entero, sin decimales' : 'válido'}${c.maxNum ? ` entre ${c.min ?? 0} y ${c.maxNum}` : ''}.`
        ]);
      datos[c.k] = t === '' ? (c.nulo ? null : (c.def ?? 0)) : n;
      continue;
    }
    const exento = !!c.exento && !requiereMarca(v.categoria);
    if (c.req && !exento)
      reglas.push([
        c.k,
        t.length >= 2 && (!c.exige || c.exige.test(t)),
        c.reqMsg || 'Este campo es obligatorio (mínimo 2 caracteres).'
      ]);
    if (c.tipo !== 'select' && t === '' && c.def != null) t = c.def;
    if (c.nulo && t === '') t = null; // vacío = sin dato (no texto vacío)
    datos[c.k] = t;
  }
  return { datos, reglas, privados };
}

/* ---------- Filtros de productos (se aplican en el navegador: el catálogo es chico) ---------- */
export const SIN_PROV = '__sin__';
/** Estado inicial de los filtros de productos ('' = sin filtrar). */
export const filtroProdVacio = () => ({
  q: '',
  seccion: '',
  categoria: '',
  proveedor: '',
  visible: '',
  info: ''
});
// Quita vacíos y repetidos, y ordena alfabéticamente.
const ordenados = arr => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

/** Categorías (según la sección elegida) y proveedores disponibles para los desplegables. */
export function opcionesFiltroProd(todos, F) {
  return {
    categorias: ordenados(
      todos.filter(p => !F.seccion || p.seccion === F.seccion).map(p => p.categoria)
    ),
    proveedores: ordenados(todos.map(p => p.proveedor))
  };
}
/** Filtros efectivos: si la categoría o el proveedor elegidos ya no existen, se descartan. */
export function filtroEfectivo(todos, F) {
  const { categorias, proveedores } = opcionesFiltroProd(todos, F);
  return {
    ...F,
    categoria: categorias.includes(F.categoria) ? F.categoria : '',
    proveedor:
      !F.proveedor || F.proveedor === SIN_PROV || proveedores.includes(F.proveedor)
        ? F.proveedor
        : ''
  };
}
/**
 * Productos que cumplen TODOS los filtros. Cada renglón es una condición: si el filtro está
 * vacío (!F.algo) esa condición se da por cumplida.
 */
export function filtrarProductos(todos, F) {
  const q = norm((F.q || '').trim());
  return todos.filter(
    p =>
      (!F.seccion || p.seccion === F.seccion) &&
      (!F.categoria || p.categoria === F.categoria) &&
      (!F.proveedor || (F.proveedor === SIN_PROV ? !p.proveedor : p.proveedor === F.proveedor)) &&
      (!F.visible || (F.visible === 'si') === !!p.activo) &&
      (!F.info || (F.info === 'con') === !!(p.detalle || '').trim()) &&
      (!q ||
        norm(
          `${p.nombre} ${p.categoria} ${p.descripcion} ${p.detalle || ''} ${p.proveedor}`
        ).includes(q))
  );
}
/** ¿Hay algún filtro aplicado? */
export const hayFiltroProd = F => Object.values(F).some(Boolean);

/** Enlace directo a la ficha de un producto en el sitio. */
export const enlaceSitioProd = (p, base) => new URL(`index.html#producto-${p.id}`, base).href;
