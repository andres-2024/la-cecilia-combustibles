import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { DEMO } from '../lib/demo.js';

const CatalogoCtx = createContext(null);
export const useCatalogo = () => useContext(CatalogoCtx);

const COLUMNAS = 'id,seccion,categoria,nombre,descripcion,precio,emoji';

/** Pide los productos activos. Si todavía no se ejecutaron 12_productos_imagen.sql o 14_productos_detalle.sql,
 *  falta la columna "imagen" o "detalle": se vuelve a pedir sin ella (el catálogo funciona igual). */
async function pedirProductos() {
  const consulta = cols => sb.from('productos').select(cols).eq('activo', true).order('categoria').order('nombre');
  let r = await consulta(`${COLUMNAS},imagen,detalle`);
  if (r.error && /detalle/i.test(r.error.message || '')) {
    r = await consulta(`${COLUMNAS},imagen`);
    if (r.error && /imagen/i.test(r.error.message || '')) r = await consulta(COLUMNAS);
  } else if (r.error && /imagen/i.test(r.error.message || '')) {
    r = await consulta(COLUMNAS);
  }
  return r;
}

export async function cargarDatos() {
  if (!sb) return { productos: DEMO.productos, promos: DEMO.promociones, vouchers: DEMO.vouchers };
  const [a, b, c] = await Promise.all([
    pedirProductos(),
    sb.from('promociones').select('*').eq('activo', true).order('orden'),
    sb.from('vouchers').select('id,nombre,porcentaje,descripcion').eq('activo', true).order('orden')
  ]);
  const err = a.error || b.error || c.error;
  if (err) throw err;
  return { productos: a.data, promos: b.data, vouchers: c.data };
}

/** Productos, promociones y vouchers del sitio. estado: 'cargando' | 'ok' | 'error'. */
export function CatalogoProvider({ children }) {
  const [datos, setDatos] = useState({ productos: [], promos: [], vouchers: [] });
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
