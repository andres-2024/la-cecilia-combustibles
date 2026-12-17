import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { DEMO } from '../lib/demo.js';

const CatalogoCtx = createContext(null);
export const useCatalogo = () => useContext(CatalogoCtx);

const COLUMNAS = 'id,seccion,categoria,nombre,descripcion,precio,emoji';
// Columnas que dependen de migraciones de Supabase (12 imagen, 14 detalle, 16 marca y presentación).
const OPCIONALES = ['imagen', 'detalle', 'marca', 'presentacion'];

/** Pide los productos activos. Si todavía no se ejecutó alguna migración, falta esa columna: se vuelve a pedir
 *  sin ella (el catálogo funciona igual, solo sin esa función). */
export async function pedirProductos() {
  const consulta = cols => sb.from('productos').select(cols).eq('activo', true).order('categoria').order('nombre');
  let opcionales = [...OPCIONALES];
  for (;;) {
    const r = await consulta([COLUMNAS, ...opcionales].join(','));
    const faltante = r.error && opcionales.find(c => new RegExp(c, 'i').test(r.error.message || ''));
    if (!faltante) return r;
    opcionales = opcionales.filter(c => c !== faltante);
  }
}

export async function cargarDatos() {
  if (!sb) return { productos: DEMO.productos, promos: DEMO.promociones, vouchers: DEMO.vouchers, marcas: DEMO.marcas || [] };
  const [a, b, c, m] = await Promise.all([
    pedirProductos(),
    sb.from('promociones').select('*').eq('activo', true).order('orden'),
    sb.from('vouchers').select('id,nombre,porcentaje,descripcion').eq('activo', true).order('orden'),
    // Los logos de marca son opcionales: si todavía no se ejecutó la migración 17, el sitio sigue igual (círculos con iniciales).
    sb.from('marcas').select('nombre,imagen').eq('activo', true).order('orden')
  ]);
  const err = a.error || b.error || c.error;
  if (err) throw err;
  return { productos: a.data, promos: b.data, vouchers: c.data, marcas: m.error ? [] : m.data };
}

/** Productos, promociones y vouchers del sitio. estado: 'cargando' | 'ok' | 'error'. */
export function CatalogoProvider({ children }) {
  const [datos, setDatos] = useState({ productos: [], promos: [], vouchers: [], marcas: [] });
  const [estado, setEstado] = useState('cargando');
  const [error, setError] = useState(null);

  const cargar = useCallback(async () => {
    setEstado('cargando'); setError(null);
    try {
      setDatos(await cargarDatos());
      setEstado('ok');
    } catch (e) { setError(e); setEstado('error'); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const valor = useMemo(() => ({
    ...datos, estado, error, recargar: cargar,
    producto: id => datos.productos.find(p => String(p.id) === String(id))
  }), [datos, estado, error, cargar]);
  return <CatalogoCtx.Provider value={valor}>{children}</CatalogoCtx.Provider>;
}
