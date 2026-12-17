/*
 * CONTEXTO DE LA CECILIA CLUB (programa de puntos) en el sitio público.
 * Tiene dos partes: las reglas, que ve cualquier visitante, y los datos del socio, que solo
 * existen si ingresó y se sumó al club. Los puntos SIEMPRE los calcula la base de datos.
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
import { sb } from '../lib/supabase.js';
import { CLUB_DEMO } from '../lib/demo.js';
import { saldoClub } from '../lib/club.js';
import { useAuth } from './Auth.jsx';
import { useToast } from './Toast.jsx';

const ClubCtx = createContext(null);
/** Atajo para leer este contexto. */
export const useClub = () => useContext(ClubCtx);

/** Reglas públicas: configuración, puntos por producto y opciones de canje. */
async function cargarReglas() {
  if (!sb) return CLUB_DEMO;
  const [c, p, k] = await Promise.all([
    sb.from('club_config').select('*').eq('id', 1).maybeSingle(),
    sb.from('club_productos').select('*').eq('activo', true).order('orden'),
    sb.from('club_canjes').select('*').eq('activo', true).order('puntos')
  ]);
  const err = c.error || p.error || k.error;
  if (err) throw err;
  return { cfg: c.data || CLUB_DEMO.cfg, productos: p.data, canjes: k.data };
}

// Estado de quien no ingresó o todavía no se sumó.
const SIN_SOCIO = { socio: null, lotes: [], consumos: [], vouchers: [] };

/** Datos del socio logueado (si se sumó al club). Lanza el error de Supabase si algo falla. */
async function cargarSocio(userId) {
  const s = await sb.from('club_socios').select('*').eq('user_id', userId).maybeSingle();
  if (s.error) throw s.error;
  if (!s.data) return SIN_SOCIO;
  const [l, c, v] = await Promise.all([
    sb.from('club_lotes').select('*').eq('user_id', userId).order('vence_at'),
    sb
      .from('club_consumos')
      .select('*')
      .eq('user_id', userId)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(1000),
    sb
      .from('club_vouchers')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
  ]);
  const err = l.error || c.error || v.error;
  if (err) throw err;
  return { socio: s.data, lotes: l.data, consumos: c.data, vouchers: v.data };
}

/**
 * La Cecilia Club.
 *  · Reglas públicas (puntos por cada $1.000, canjes). disponible = null (cargando) | true | false (falta 04_club.sql).
 *  · Datos del socio: socio, lotes, consumos, vouchers, saldo; recargarSocio() los vuelve a pedir.
 *  · abrirClub(tab): abre "Mi Club"; si no hay sesión, pide ingresar y después lo abre.
 *  · verVoucher(v, titulo): abre la ventana con el código y el QR del voucher.
 */
export function ClubProvider({ children }) {
  const { user, abrirLogin } = useAuth();
  const toast = useToast();
  const [reglas, setReglas] = useState(null);
  const [disponible, setDisponible] = useState(null);
  const [datos, setDatos] = useState(SIN_SOCIO);
  const [miClub, setMiClub] = useState(null); // null | { tab }
  const [voucher, setVoucher] = useState(null); // null | { v, titulo }
  const pedido = useRef(0); // descarta respuestas viejas si cambia la sesión

  // Carga las reglas al abrir la página. "vivo" evita guardar datos si el componente ya no
  // está.
  useEffect(() => {
    let vivo = true;
    cargarReglas()
      .then(r => {
        if (vivo) {
          setReglas(r);
          setDisponible(true);
        }
      })
      .catch(err => {
        console.warn('[Club] No disponible:', err?.message || err);
        if (vivo) setDisponible(false);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /** Vuelve a pedir los datos del socio. Devuelve true si salió bien; si falla, lanza el error. */
  const recargarSocio = useCallback(async () => {
    const n = ++pedido.current;
    if (!sb || !user) {
      setDatos(SIN_SOCIO);
      return false;
    }
    const d = await cargarSocio(user.id);
    if (n === pedido.current) setDatos(d);
    return n === pedido.current;
  }, [user]);

  // Al ingresar (o salir) se actualiza el estado del socio; sin sesión se cierran las ventanas del club.
  useEffect(() => {
    if (!user) {
      pedido.current++;
      setDatos(SIN_SOCIO);
      setMiClub(null);
      setVoucher(null);
      return;
    }
    if (disponible) recargarSocio().catch(e => console.warn('[Club]', e));
  }, [user, disponible, recargarSocio]);

  // Abre "Mi Club" en la pestaña indicada; si no hay sesión, primero pide ingresar.
  const abrirClub = useCallback(
    tab => {
      if (!sb) return toast('El club estará disponible cuando la base de datos esté configurada.');
      // Con la sesión recién iniciada se abre directamente: no se vuelve a evaluar "user" (la función vieja lo tiene en null).
      if (!user)
        return abrirLogin('Ingresa o crea tu cuenta para sumarte a La Cecilia Club.', 'in', () =>
          setMiClub({ tab: tab || 'objetivos' })
        );
      setMiClub({ tab: tab || 'objetivos' });
    },
    [user, abrirLogin, toast]
  );

  // Lo que reciben los componentes.
  const valor = useMemo(
    () => ({
      ...(reglas || {}),
      disponible,
      ...datos,
      saldo: saldoClub(datos.lotes),
      recargarSocio,
      abrirClub,
      miClub,
      cerrarMiClub: () => setMiClub(null),
      voucher,
      verVoucher: (v, titulo = '') => setVoucher({ v, titulo }),
      cerrarVoucher: () => setVoucher(null)
    }),
    [reglas, disponible, datos, recargarSocio, abrirClub, miClub, voucher]
  );
  return <ClubCtx.Provider value={valor}>{children}</ClubCtx.Provider>;
}
