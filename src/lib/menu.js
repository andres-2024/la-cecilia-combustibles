/*
 * MENÚ LATERAL DEL PANEL DE GESTIÓN (lógica pura, sin React).
 * Las secciones se agrupan por TAREA (lo que hace cada persona), no por tabla de la base:
 * Mostrador, Ventas, Catálogo y precios, Sitio web, Clientes, Club, Atención y Ajustes.
 *
 * Cada opción lleva a una vista del panel (sec, ver vistas.jsx) y, si la vista tiene partes,
 * a una de ellas (sub). nivel = quién la ve: 'personal' (todos), 'staff' (encargado y super
 * admin) o 'admin' (solo super admin). cuenta = qué contador de pendientes muestra.
 * claves = otras palabras con las que se la encuentra en el buscador del menú.
 *
 * Para agregar una sección: crear la vista, sumarla en vistas.jsx y agregar acá su opción.
 */
import { puede } from './panel.js';
import { norm } from './utils.js';

export const MENU = [
  { id: 'inicio', t: 'Inicio', ico: 'inicio', sec: 'inicio', nivel: 'personal' },
  {
    id: 'mostrador',
    t: 'Mostrador',
    ico: 'mostrador',
    items: [
      {
        t: 'Cargar puntos',
        sec: 'club',
        sub: 'cargar',
        nivel: 'personal',
        claves: 'consumo ticket caja socio club'
      },
      {
        t: 'Validar voucher',
        sec: 'club',
        sub: 'voucher',
        nivel: 'personal',
        claves: 'descuento codigo qr carga'
      }
    ]
  },
  {
    id: 'ventas',
    t: 'Ventas',
    ico: 'ventas',
    items: [
      {
        t: 'Pedidos',
        sec: 'pedidos',
        nivel: 'personal',
        cuenta: 'pedidos',
        claves: 'compras web retirar'
      },
      {
        t: 'Comprobantes',
        sec: 'comprobantes',
        nivel: 'personal',
        cuenta: 'comprobantes',
        claves: 'pagos transferencias'
      },
      {
        t: 'Datos de pago',
        sec: 'pago',
        nivel: 'admin',
        claves: 'alias cbu cvu banco transferencia'
      }
    ]
  },
  {
    id: 'catalogo',
    t: 'Catálogo y precios',
    ico: 'catalogo',
    items: [
      { t: 'Productos', sec: 'productos', nivel: 'staff', claves: 'articulos stock fotos nuevo' },
      { t: 'Marcas', sec: 'marcas', nivel: 'staff', claves: 'logos' },
      {
        t: 'Revisar precios',
        sec: 'precios',
        sub: 'revisar',
        nivel: 'personal',
        claves: 'cambiar precio'
      },
      {
        t: 'Solicitudes de precio',
        sec: 'precios',
        sub: 'solicitudes',
        nivel: 'personal',
        cuenta: 'precios',
        claves: 'aprobar cambio'
      },
      { t: 'Historial de precios', sec: 'precios', sub: 'historial', nivel: 'personal' }
    ]
  },
  {
    id: 'sitio',
    t: 'Sitio web',
    ico: 'sitio',
    items: [
      { t: 'Promociones', sec: 'promociones', nivel: 'staff', claves: 'carrusel ofertas' },
      { t: 'Vouchers', sec: 'vouchers', nivel: 'staff', claves: 'descuentos' },
      { t: 'Fondos', sec: 'fondos', nivel: 'admin', claves: 'fotos secciones imagen' }
    ]
  },
  {
    id: 'clientes',
    t: 'Clientes',
    ico: 'clientes',
    items: [
      { t: 'Clientes', sec: 'clientes', nivel: 'staff', claves: 'fichas personas csv' },
      {
        t: 'Cumpleaños',
        sec: 'campanas',
        sub: 'cumple',
        nivel: 'staff',
        claves: 'campaña regalo whatsapp'
      },
      {
        t: 'Cumpleaños familiares',
        sec: 'campanas',
        sub: 'familia',
        nivel: 'staff',
        claves: 'campaña hijos'
      },
      {
        t: 'Cambio de aceite',
        sec: 'campanas',
        sub: 'aceite',
        nivel: 'staff',
        claves: 'campaña vehiculos'
      },
      { t: 'Resumen de campañas', sec: 'campanas', sub: 'resumen', nivel: 'staff' },
      { t: 'Suscriptores', sec: 'suscriptores', nivel: 'staff', claves: 'correos novedades' }
    ]
  },
  {
    id: 'club',
    t: 'La Cecilia Club',
    ico: 'club',
    items: [
      {
        t: 'Tickets a revisar',
        sec: 'club',
        sub: 'tickets',
        nivel: 'staff',
        cuenta: 'tickets',
        claves: 'aprobar puntos'
      },
      { t: 'Socios', sec: 'club', sub: 'socios', nivel: 'staff' },
      { t: 'Consumos', sec: 'club', sub: 'consumos', nivel: 'staff', claves: 'puntos anular' },
      {
        t: 'Control por persona',
        sec: 'club',
        sub: 'control',
        nivel: 'staff',
        claves: 'personal auditoria'
      },
      {
        t: 'Reglas del club',
        sec: 'club',
        sub: 'reglas',
        nivel: 'admin',
        claves: 'canjes configuracion'
      }
    ]
  },
  {
    id: 'atencion',
    t: 'Atención',
    ico: 'atencion',
    items: [
      {
        t: 'Libro de quejas',
        sec: 'reclamos',
        nivel: 'staff',
        cuenta: 'reclamos',
        claves: 'reclamos sugerencias'
      }
    ]
  },
  {
    id: 'ajustes',
    t: 'Ajustes',
    ico: 'ajustes',
    items: [{ t: 'Usuarios', sec: 'usuarios', nivel: 'admin', claves: 'roles personal permisos' }]
  }
];

/** Clave de una opción, para la dirección (#club/cargar) y para compararlas. */
export const claveNav = ({ sec, sub }) => (sub ? `${sec}/${sub}` : sec);
/** "#club/cargar" → { sec: 'club', sub: 'cargar' }. */
export const leerNav = texto => {
  const [sec = '', sub = ''] = String(texto || '')
    .replace(/^#/, '')
    .split('/');
  return sec ? { sec, ...(sub ? { sub } : {}) } : null;
};

/** El menú que ve un rol: sin las opciones que no puede usar ni los grupos que quedan vacíos. */
export function menuDe(rol) {
  return MENU.map(g =>
    g.items ? { ...g, items: g.items.filter(i => puede(rol, i.nivel)) } : g
  ).filter(g => (g.items ? g.items.length > 0 : puede(rol, g.nivel)));
}

/** Todas las opciones de un rol en una lista, cada una con el grupo al que pertenece. */
export const opcionesDe = rol =>
  menuDe(rol).flatMap(g =>
    g.items ? g.items.map(i => ({ ...i, grupo: g })) : [{ ...g, grupo: g }]
  );

/** La opción que corresponde a una dirección, o null si el rol no la puede ver. */
export function buscarOpcion(rol, nav) {
  if (!nav) return null;
  const ops = opcionesDe(rol);
  return (
    ops.find(o => o.sec === nav.sec && (o.sub || '') === (nav.sub || '')) ||
    // Sin parte indicada (ej.: «#club»), la primera parte de esa vista que el rol puede ver.
    (!nav.sub && ops.find(o => o.sec === nav.sec)) ||
    null
  );
}

/** A dónde ir: lo pedido si el rol puede verlo; si no, Inicio. */
export const navValida = (rol, nav) => {
  const o = buscarOpcion(rol, nav) || buscarOpcion(rol, { sec: 'inicio' });
  return o ? { sec: o.sec, ...(o.sub ? { sub: o.sub } : {}) } : null;
};

/** «Ventas › Pedidos» (o solo «Inicio»). */
export const migas = (rol, nav) => {
  const o = buscarOpcion(rol, nav);
  if (!o) return [];
  return o.grupo.items ? [o.grupo.t, o.t] : [o.t];
};

/** Suma de los pendientes de un grupo (para mostrarlo con el grupo cerrado). */
export const totalGrupo = (g, cuentas) =>
  (g.items || []).reduce((a, i) => a + (i.cuenta ? cuentas[i.cuenta] || 0 : 0), 0);

/** Opciones que coinciden con lo escrito en el buscador del menú (nombre, grupo o palabras clave). */
export function filtrarMenu(rol, texto) {
  const palabras = norm(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];
  return opcionesDe(rol).filter(o => {
    const donde = norm(`${o.t} ${o.grupo.t} ${o.claves || ''}`);
    return palabras.every(p => donde.includes(p));
  });
}
