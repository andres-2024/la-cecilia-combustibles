/*
 * CONTEXTO DEL CARRITO DE COMPRAS.
 * Guarda solo { idProducto: cantidad } en el navegador (localStorage). Los nombres y precios
 * se toman siempre del catálogo, así un carrito viejo nunca muestra un precio desactualizado.
 * El total definitivo lo calcula la base de datos al finalizar el pedido.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useCatalogo } from './Catalogo.jsx';

const CarritoCtx = createContext(null);
/** Atajo para leer este contexto. */
export const useCarrito = () => useContext(CarritoCtx);

// Nombre con el que se guarda en localStorage.
const CLAVE = 'lc_cart';
// Lee el carrito guardado. Si no hay nada o está dañado, empieza vacío.
const leer = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {};
  } catch {
    return {};
  }
};
// Cantidad máxima por producto (la base aplica el mismo tope).
const MAX = 99;

/** Carrito de compras: { [idProducto]: cantidad }, guardado en el navegador. */
export function CarritoProvider({ children }) {
  const { productos, producto, estado } = useCatalogo();
  const [cart, setCart] = useState(leer);

  // Cada cambio del carrito se guarda en el navegador.
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(cart));
    } catch {
      /* almacenamiento no disponible */
    }
  }, [cart]);

  // Quita del carrito productos que ya no existen o se ocultaron (cuando el catálogo terminó de cargar).
  useEffect(() => {
    if (estado !== 'ok') return;
    setCart(c => {
      const ids = Object.keys(c).filter(id => producto(id));
      return ids.length === Object.keys(c).length
        ? c
        : Object.fromEntries(ids.map(id => [id, c[id]]));
    });
  }, [estado, productos]); // eslint-disable-line react-hooks/exhaustive-deps

  // Suma n unidades de un producto, sin pasar del máximo.
  const agregar = useCallback(
    (id, n = 1) => setCart(c => ({ ...c, [id]: Math.min((c[id] || 0) + n, MAX) })),
    []
  );
  // Resta una unidad; si era la última, el producto sale del carrito. "{ [id]: q, ...resto }"
  // separa ese producto del resto.
  const quitarUno = useCallback(
    id =>
      setCart(c => {
        const { [id]: q, ...resto } = c;
        return q - 1 > 0 ? { ...resto, [id]: q - 1 } : resto;
      }),
    []
  );
  // Deja el carrito vacío.
  const vaciar = useCallback(() => setCart({}), []);

  // Une cada cantidad con los datos del producto y calcula los totales.
  const valor = useMemo(() => {
    const items = Object.keys(cart)
      .filter(id => producto(id))
      .map(id => ({ id, p: producto(id), q: cart[id] }));
    return {
      items,
      agregar,
      quitarUno,
      vaciar,
      cantidad: items.reduce((a, i) => a + i.q, 0),
      total: items.reduce((a, i) => a + i.p.precio * i.q, 0)
    };
  }, [cart, producto, agregar, quitarUno, vaciar]);
  return <CarritoCtx.Provider value={valor}>{children}</CarritoCtx.Provider>;
}
