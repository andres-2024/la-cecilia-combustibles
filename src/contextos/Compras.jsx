/*
 * CONTEXTO DE LAS COMPRAS DEL CLIENTE.
 *  · gracias: la pantalla «¡Gracias por tu compra!» que aparece al finalizar un pedido.
 *  · misPedidos: la ventana «Mis pedidos» (estado de cada pedido, pago y vouchers).
 *  · tienda: alias y CBU para transferir (tabla tienda_config, migración 20).
 *  · Avisos: mientras la página está abierta, cada 20 segundos revisa si el personal confirmó un
 *    pago, entregó o canceló un pedido, revisó un comprobante o le dio un voucher, y lo avisa.
 *    Lo ya avisado se recuerda en el navegador para no repetirlo al recargar.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { fotoEstado, novedadesCompras } from '../lib/compras.js';
import { sb } from '../lib/supabase.js';
import { useAuth } from './Auth.jsx';
import { useClub } from './Club.jsx';
import { useToast } from './Toast.jsx';

const ComprasCtx = createContext(null);
/** Atajo para leer este contexto. */
export const useCompras = () => useContext(ComprasCtx);

// Cada cuánto se revisan las novedades (en milisegundos) y separación entre dos avisos seguidos.
const CADA = 20000;
const ENTRE_AVISOS = 6000;
const VACIO = { pedidos: [], comprobantes: [], vouchers: [] };

// Lo ya avisado, guardado por cuenta en el navegador.
const clave = uid => 'lc_compras_visto_' + uid;
const leerVisto = uid => {
  try {
    return JSON.parse(localStorage.getItem(clave(uid)) || 'null');
  } catch {
    return null;
  }
};
const guardarVisto = (uid, foto) => {
  try {
    localStorage.setItem(clave(uid), JSON.stringify(foto));
  } catch {
    /* almacenamiento no disponible */
  }
};

/** Pedidos, comprobantes y vouchers del cliente. Si algo falla, lanza el error de Supabase. */
async function cargarCompras(uid) {
  const [p, c, v] = await Promise.all([
    sb
      .from('pedidos')
      .select('id,items,total,estado,created_at')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(30),
    sb
      .from('comprobantes')
      .select('id,pedido_id,monto,estado,nota,created_at')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(50),
    sb.from('club_vouchers').select('codigo,estado,tipo').eq('user_id', uid)
  ]);
  const err = p.error || c.error;
  if (err) throw err;
  // Sin el club instalado, los vouchers no existen: no es un error para las compras.
  return { pedidos: p.data, comprobantes: c.data, vouchers: v.error ? [] : v.data };
}

export function ComprasProvider({ children }) {
  const { user } = useAuth();
  const { recargarSocio, abrirClub, trasFiesta } = useClub();
  const toast = useToast();
  const [datos, setDatos] = useState(VACIO);
  const [tienda, setTienda] = useState(null);
  const [gracias, setGracias] = useState(null); // datos del pedido recién hecho
  const [misPedidos, setMisPedidos] = useState(false);
  const cola = useRef([]); // avisos que esperan su turno
  const reloj = useRef(null);
  const pedido = useRef(0); // descarta respuestas viejas si cambia la sesión
  const acciones = useRef({});
  acciones.current = {
    pedidos: () => setMisPedidos(true),
    vouchers: () => abrirClub('vouchers')
  };

  // Datos para transferir: son públicos, se piden una sola vez.
  useEffect(() => {
    if (!sb) return;
    sb.from('tienda_config')
      .select('alias,cbu,titular,banco')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.warn('[Compras] Sin datos de pago:', error.message);
        else setTienda(data);
      });
  }, []);

  // Muestra los avisos de a uno, con un rato entre cada uno.
  const siguienteAviso = useCallback(() => {
    const a = cola.current.shift();
    if (!a) return (reloj.current = null);
    toast({
      tipo: a.tipo,
      titulo: a.titulo,
      texto: a.texto,
      accion: a.accion && {
        texto: a.accion === 'vouchers' ? 'Ver mis vouchers' : 'Ver mis pedidos',
        alTocar: () => acciones.current[a.accion]()
      }
    });
    reloj.current = setTimeout(() => trasFiesta(siguienteAviso), ENTRE_AVISOS);
  }, [toast, trasFiesta]);

  /** Vuelve a pedir las compras y avisa lo nuevo. Devuelve los datos (o null si cambió la sesión). */
  const recargar = useCallback(async () => {
    if (!sb || !user) return null;
    const n = ++pedido.current;
    const d = await cargarCompras(user.id);
    if (n !== pedido.current) return null;
    setDatos(d);
    const antes = leerVisto(user.id);
    const ahora = fotoEstado(d);
    guardarVisto(user.id, ahora);
    const avisos = novedadesCompras(antes, d);
    // Si llegó un voucher o se confirmó un pago, el club también cambió (vouchers y puntos):
    // se recarga primero, así si hay festejo de puntos los avisos esperan a que se cierre
    // (si no, quedarían tapados por la ventana del festejo).
    if (avisos.length || (antes && antes.vouchers.length !== ahora.vouchers.length))
      await recargarSocio().catch(e => console.warn('[Club]', e));
    if (avisos.length) {
      cola.current.push(...avisos);
      if (!reloj.current) {
        reloj.current = 'esperando';
        trasFiesta(siguienteAviso);
      }
    }
    return d;
  }, [user, recargarSocio, siguienteAviso, trasFiesta]);

  /** Recuerda como vistos los datos actuales (ej.: el cliente acaba de hacer el pedido). */
  const marcarVisto = useCallback(d => user && guardarVisto(user.id, fotoEstado(d)), [user]);

  useEffect(() => {
    pedido.current++;
    setDatos(VACIO);
    setMisPedidos(false);
    setGracias(null);
    cola.current = [];
    clearTimeout(reloj.current);
    reloj.current = null;
    if (!sb || !user) return;
    const revisar = () => {
      if (document.visibilityState === 'visible')
        recargar().catch(e => console.warn('[Compras]', e?.message || e));
    };
    revisar();
    const t = setInterval(revisar, CADA);
    document.addEventListener('visibilitychange', revisar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', revisar);
    };
  }, [user, recargar]);
  useEffect(() => () => clearTimeout(reloj.current), []);

  const pendientes = datos.pedidos.filter(p => p.estado === 'pendiente').length;
  const valor = useMemo(
    () => ({
      ...datos,
      pendientes,
      tienda,
      recargar,
      marcarVisto,
      gracias,
      mostrarGracias: setGracias,
      cerrarGracias: () => setGracias(null),
      misPedidos,
      abrirMisPedidos: () => setMisPedidos(true),
      cerrarMisPedidos: () => setMisPedidos(false)
    }),
    [datos, pendientes, tienda, recargar, marcarVisto, gracias, misPedidos]
  );
  return <ComprasCtx.Provider value={valor}>{children}</ComprasCtx.Provider>;
}
