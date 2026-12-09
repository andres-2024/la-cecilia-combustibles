import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useCatalogo } from './Catalogo.jsx';

const CarritoCtx = createContext(null);
export const useCarrito = () => useContext(CarritoCtx);

const CLAVE = 'lc_cart';
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { return {}; } };
const MAX = 99;

/** Carrito de compras: { [idProducto]: cantidad }, guardado en el navegador. */
export function CarritoProvider({ children }) {
  const { productos, producto, estado } = useCatalogo();
  const [cart, setCart] = useState(leer);

  useEffect(() => { try { localStorage.setItem(CLAVE, JSON.stringify(cart)); } catch { /* almacenamiento no disponible */ } }, [cart]);

  // Quita del carrito productos que ya no existen o se ocultaron (cuando el catálogo terminó de cargar).
  useEffect(() => {
    if (estado !== 'ok') return;
    setCart(c => {
      const ids = Object.keys(c).filter(id => producto(id));
      return ids.length === Object.keys(c).length ? c : Object.fromEntries(ids.map(id => [id, c[id]]));
    });
  }, [estado, productos]);   // eslint-disable-line react-hooks/exhaustive-deps

  const agregar = useCallback((id, n = 1) => setCart(c => ({ ...c, [id]: Math.min((c[id] || 0) + n, MAX) })), []);
  const quitarUno = useCallback(id => setCart(c => {
    const { [id]: q, ...resto } = c;
    return q - 1 > 0 ? { ...resto, [id]: q - 1 } : resto;
  }), []);
  const vaciar = useCallback(() => setCart({}), []);

  const valor = useMemo(() => {
    const items = Object.keys(cart).filter(id => producto(id)).map(id => ({ id, p: producto(id), q: cart[id] }));
    return {
      items, agregar, quitarUno, vaciar,
      cantidad: items.reduce((a, i) => a + i.q, 0),
      total: items.reduce((a, i) => a + i.p.precio * i.q, 0)
    };
  }, [cart, producto, agregar, quitarUno, vaciar]);
  return <CarritoCtx.Provider value={valor}>{children}</CarritoCtx.Provider>;
}
