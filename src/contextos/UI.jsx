import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { useAuth } from './Auth.jsx';
import { useToast } from './Toast.jsx';

const UICtx = createContext(null);
export const useUI = () => useContext(UICtx);

/** Qué ventana o panel está abierto en el sitio (menú, carrito, producto, libro, cuenta, comprobantes). */
export function UIProvider({ children }) {
  const { user, abrirLogin } = useAuth();
  const toast = useToast();
  const [panel, setPanel] = useState(null);                // null | 'menu' | 'carrito'
  const [libro, setLibro] = useState(false);
  const [productoId, setProductoId] = useState(null);
  const [cuenta, setCuenta] = useState(false);
  const [comprobante, setComprobante] = useState(null);    // null | { pedidoId, monto }
  const [misComprobantes, setMisComprobantes] = useState(false);
  const [msgCarrito, setMsgCarrito] = useState(null);      // { tipo, texto | nodo }

  const abrirLibro = useCallback(() => { setPanel(null); setLibro(true); }, []);
  const abrirCuenta = useCallback(() => (user ? setCuenta(true) : abrirLogin()), [user, abrirLogin]);
  const abrirComprobante = useCallback((pedidoId, monto) => {
    if (!sb) return toast('Disponible cuando la base de datos esté configurada.');
    if (!user) return abrirLogin('Ingresa para enviar tu comprobante de pago.');
    setComprobante({ pedidoId, monto });
  }, [user, abrirLogin, toast]);
  const verMisComprobantes = useCallback(() => { if (sb && user) setMisComprobantes(true); }, [user]);

  const valor = useMemo(() => ({
    panel, abrirPanel: setPanel, cerrarPanel: () => setPanel(null),
    libro, abrirLibro, cerrarLibro: () => setLibro(false),
    productoId, abrirProducto: setProductoId, cerrarProducto: () => setProductoId(null),
    cuenta, abrirCuenta, cerrarCuenta: () => setCuenta(false),
    comprobante, abrirComprobante, cerrarComprobante: () => setComprobante(null),
    misComprobantes, verMisComprobantes, cerrarMisComprobantes: () => setMisComprobantes(false),
    msgCarrito, setMsgCarrito
  }), [panel, libro, productoId, cuenta, comprobante, misComprobantes, msgCarrito,
       abrirLibro, abrirCuenta, abrirComprobante, verMisComprobantes]);
  return <UICtx.Provider value={valor}>{children}</UICtx.Provider>;
}
