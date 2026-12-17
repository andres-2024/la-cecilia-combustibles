/*
 * CONTEXTO DE VENTANAS DEL SITIO: guarda qué está abierto en cada momento.
 * Así, por ejemplo, el botón del pie de página puede abrir el libro de quejas aunque la
 * ventana esté definida en otro archivo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { useAuth } from './Auth.jsx';
import { useToast } from './Toast.jsx';

const UICtx = createContext(null);
/** Atajo para leer este contexto. */
export const useUI = () => useContext(UICtx);

/** Qué ventana o panel está abierto en el sitio (menú, carrito, producto, libro, cuenta, comprobantes). */
export function UIProvider({ children }) {
  const { user, abrirLogin } = useAuth();
  const toast = useToast();
  const [panel, setPanel] = useState(null); // null | 'menu' | 'carrito'
  const [libro, setLibro] = useState(false);
  const [productoId, setProductoId] = useState(null);
  const [cuenta, setCuenta] = useState(false);
  const [comprobante, setComprobante] = useState(null); // null | { pedidoId, monto }
  const [misComprobantes, setMisComprobantes] = useState(false);
  const [msgCarrito, setMsgCarrito] = useState(null); // { tipo, texto | nodo }

  // Al terminar la sesión (también si se cerró desde otra pestaña) se cierran las ventanas que
  // muestran datos del cliente.
  useEffect(() => {
    if (user) return;
    setCuenta(false);
    setComprobante(null);
    setMisComprobantes(false);
    setMsgCarrito(null);
  }, [user]);

  // Abre el libro de quejas (y cierra el menú, si estaba abierto).
  const abrirLibro = useCallback(() => {
    setPanel(null);
    setLibro(true);
  }, []);
  // Con sesión abre "Mi cuenta"; sin sesión, la ventana de ingreso.
  const abrirCuenta = useCallback(
    () => (user ? setCuenta(true) : abrirLogin()),
    [user, abrirLogin]
  );
  // Abre "Enviar comprobante", con el pedido ya elegido si viene desde el carrito.
  const abrirComprobante = useCallback(
    (pedidoId, monto) => {
      if (!sb) return toast('Disponible cuando la base de datos esté configurada.');
      if (!user) return abrirLogin('Ingresa para enviar tu comprobante de pago.');
      setComprobante({ pedidoId, monto });
    },
    [user, abrirLogin, toast]
  );
  // Abre la lista de comprobantes enviados.
  const verMisComprobantes = useCallback(() => {
    if (sb && user) setMisComprobantes(true);
  }, [user]);

  // Lo que reciben los componentes: el estado de cada ventana y cómo abrirla o cerrarla.
  const valor = useMemo(
    () => ({
      panel,
      abrirPanel: setPanel,
      cerrarPanel: () => setPanel(null),
      libro,
      abrirLibro,
      cerrarLibro: () => setLibro(false),
      productoId,
      abrirProducto: setProductoId,
      cerrarProducto: () => setProductoId(null),
      cuenta,
      abrirCuenta,
      cerrarCuenta: () => setCuenta(false),
      comprobante,
      abrirComprobante,
      cerrarComprobante: () => setComprobante(null),
      misComprobantes,
      verMisComprobantes,
      cerrarMisComprobantes: () => setMisComprobantes(false),
      msgCarrito,
      setMsgCarrito
    }),
    [
      panel,
      libro,
      productoId,
      cuenta,
      comprobante,
      misComprobantes,
      msgCarrito,
      abrirLibro,
      abrirCuenta,
      abrirComprobante,
      verMisComprobantes
    ]
  );
  return <UICtx.Provider value={valor}>{children}</UICtx.Provider>;
}
