/*
 * CONTEXTO DEL CATÁLOGO: productos, promociones, vouchers, marcas y fondos del sitio público.
 * Se piden una sola vez al abrir la página. Sin Supabase configurado usa los datos de ejemplo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { DEMO } from '../lib/demo.js';

const CatalogoCtx = createContext(null);
/** Atajo para leer este contexto. */
export const useCatalogo = () => useContext(CatalogoCtx);

// Columnas que existen siempre en la tabla productos.
const COLUMNAS = 'id,seccion,categoria,nombre,descripcion,precio,emoji';
// Columnas que dependen de migraciones de Supabase (12 imagen, 14 detalle, 16 marca y presentación,
// 20 valor del voucher de carga).
const OPCIONALES = ['imagen', 'detalle', 'marca', 'presentacion', 'voucher_monto'];

/** Pide los productos activos. Si todavía no se ejecutó alguna migración, falta esa columna: se vuelve a pedir
 *  sin ella (el catálogo funciona igual, solo sin esa función). */
export async function pedirProductos() {
  // Arma la consulta con las columnas indicadas.
  const consulta = cols =>
    sb.from('productos').select(cols).eq('activo', true).order('categoria').order('nombre');
  let opcionales = [...OPCIONALES];
  for (;;) {
    const r = await consulta([COLUMNAS, ...opcionales].join(','));
    const faltante =
      r.error && opcionales.find(c => new RegExp(c, 'i').test(r.error.message || ''));
    if (!faltante) return r;
    opcionales = opcionales.filter(c => c !== faltante);
  }
}

/** Pide todo a la vez (Promise.all) para que la página cargue más rápido. */
export async function cargarDatos() {
  if (!sb)
    return {
      productos: DEMO.productos,
      promos: DEMO.promociones,
      vouchers: DEMO.vouchers,
      marcas: DEMO.marcas || [],
      fondos: DEMO.fondos || []
    };
  const [a, b, c, m, f] = await Promise.all([
    pedirProductos(),
    sb.from('promociones').select('*').eq('activo', true).order('orden'),
    sb
      .from('vouchers')
      .select('id,nombre,porcentaje,descripcion')
      .eq('activo', true)
      .order('orden'),
    // Los logos de marca son opcionales: si todavía no se ejecutó la migración 17, el sitio sigue igual (círculos con iniciales).
    sb.from('marcas').select('nombre,imagen').eq('activo', true).order('orden'),
    // También las fotos de fondo de las secciones (migración 19): sin ellas, el fondo es liso.
    sb.from('fondos').select('seccion,imagen,intensidad').eq('activo', true)
  ]);
  const err = a.error || b.error || c.error;
  if (err) throw err;
  return {
    productos: a.data,
    promos: b.data,
    vouchers: c.data,
    marcas: m.error ? [] : m.data,
    fondos: f.error ? [] : f.data
  };
}

/** Productos, promociones y vouchers del sitio. estado: 'cargando' | 'ok' | 'error'. */
export function CatalogoProvider({ children }) {
  const [datos, setDatos] = useState({
    productos: [],
    promos: [],
    vouchers: [],
    marcas: [],
    fondos: []
  });
  const [estado, setEstado] = useState('cargando');
  const [error, setError] = useState(null);

  // Carga el catálogo y actualiza el estado (también la usa el botón "Reintentar").
  const cargar = useCallback(async () => {
    setEstado('cargando');
    setError(null);
    try {
      setDatos(await cargarDatos());
      setEstado('ok');
    } catch (e) {
      setError(e);
      setEstado('error');
    }
  }, []);
  // Carga inicial, al abrir la página.
  useEffect(() => {
    cargar();
  }, [cargar]);

  // producto(id) busca un producto; compara como texto porque el id puede venir de la URL.
  const valor = useMemo(
    () => ({
      ...datos,
      estado,
      error,
      recargar: cargar,
      producto: id => datos.productos.find(p => String(p.id) === String(id))
    }),
    [datos, estado, error, cargar]
  );
  return <CatalogoCtx.Provider value={valor}>{children}</CatalogoCtx.Provider>;
}
