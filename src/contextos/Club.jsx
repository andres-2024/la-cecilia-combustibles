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
import { puntosNuevos, saldoClub, ultimoLote } from '../lib/club.js';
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
  if (!s.data) {
    // Sin ser socio también puede tener vouchers (los de carga se compran en la web).
    const v = await sb
      .from('club_vouchers')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    return { ...SIN_SOCIO, vouchers: v.error ? [] : v.data };
  }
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

// Cada cuánto se consulta si hay puntos nuevos mientras el cliente mira la página (milisegundos).
const CADA = 20000;
// Último lote de puntos que ya se le mostró a cada cliente, guardado en su navegador. "memoria" es
// el respaldo por si el navegador no deja guardar.
const memoria = {};
const visto = {
  leer: uid => {
    try {
      const x = localStorage.getItem('lc_club_visto_' + uid);
      if (x !== null) return Number(x);
    } catch {
      /* almacenamiento no disponible */
    }
    return memoria[uid] ?? null;
  },
  guardar: (uid, id) => {
    memoria[uid] = id;
    try {
      localStorage.setItem('lc_club_visto_' + uid, String(id));
    } catch {
      /* almacenamiento no disponible */
    }
  }
};

/**
 * La Cecilia Club.
 *  · Reglas públicas (puntos por cada $1.000, canjes). disponible = null (cargando) | true | false (falta 04_club.sql).
 *  · Datos del socio: socio, lotes, consumos, vouchers, saldo; recargarSocio() los vuelve a pedir.
 *  · abrirClub(tab): abre "Mi Club"; si no hay sesión, pide ingresar y después lo abre.
 *  · verVoucher(v, titulo): abre la ventana con el código y el QR del voucher.
 *  · fiesta: puntos nuevos para festejar (o null) · trasFiesta(f): ejecuta f cuando se cierre el
 *    festejo, o ahora si no hay ninguno · celebrando(): ¿hay un festejo en pantalla?
 */
export function ClubProvider({ children }) {
  const { user, abrirLogin } = useAuth();
  const toast = useToast();
  const [reglas, setReglas] = useState(null);
  const [disponible, setDisponible] = useState(null);
  const [datos, setDatos] = useState(SIN_SOCIO);
  const [miClub, setMiClub] = useState(null); // null | { tab }
  const [voucher, setVoucher] = useState(null); // null | { v, titulo }
  const [fiesta, setFiesta] = useState(null); // puntos nuevos: ver puntosNuevos() en lib/club.js
  // Copias para leer el valor actual fuera del dibujo.
  const fiestaRef = useRef(null);
  const despues = useRef([]); // qué hacer al cerrar el festejo
  const reglasRef = useRef(null);
  reglasRef.current = reglas;
  const [novedad, setNovedad] = useState(0); // desde qué lote se marcan como «Nuevo» en Historial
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

  /** ¿Llegaron puntos que el cliente no vio? Los festeja y los da por vistos. */
  const revisarPuntos = useCallback((uid, d) => {
    if (!reglasRef.current) return;
    const ultimo = ultimoLote(d.lotes);
    const antes = visto.leer(uid);
    visto.guardar(uid, ultimo);
    // La primera vez en este navegador no se festejan puntos viejos.
    if (antes === null || ultimo <= antes) return;
    // Si ya había un festejo abierto, se suman a ese.
    const f = puntosNuevos({ ...reglasRef.current, ...d }, fiestaRef.current?.desde ?? antes);
    if (!f) return;
    fiestaRef.current = f;
    setFiesta(f);
    setNovedad(f.desde);
  }, []);
  const celebrando = useCallback(() => !!fiestaRef.current, []);
  const trasFiesta = useCallback(f => {
    if (fiestaRef.current) despues.current.push(f);
    else f();
  }, []);
  const cerrarFiesta = useCallback(() => {
    if (!fiestaRef.current) return;
    fiestaRef.current = null;
    setFiesta(null);
    const lista = despues.current;
    despues.current = [];
    lista.forEach(f => f());
  }, []);

  /**
   * Vuelve a pedir los datos del socio. Devuelve true si salió bien; si falla, lanza el error.
   * Si mientras tanto empezó otra recarga, espera a que esa termine: así, al terminar, quien la
   * pidió ya ve los datos nuevos (y el festejo de puntos, si corresponde).
   */
  const enCurso = useRef(null);
  const recargarSocio = useCallback(() => {
    const n = ++pedido.current;
    const esta = (async () => {
      if (!sb || !user) {
        setDatos(SIN_SOCIO);
        return false;
      }
      const d = await cargarSocio(user.id);
      if (n !== pedido.current) {
        await enCurso.current?.catch(() => {});
        return false;
      }
      setDatos(d);
      revisarPuntos(user.id, d);
      return true;
    })();
    enCurso.current = esta;
    return esta;
  }, [user, revisarPuntos]);

  // Al ingresar (o salir) se actualiza el estado del socio; sin sesión se cierran las ventanas del club.
  useEffect(() => {
    if (!user) {
      pedido.current++;
      setDatos(SIN_SOCIO);
      setMiClub(null);
      setVoucher(null);
      despues.current = [];
      cerrarFiesta();
      return;
    }
    if (disponible) recargarSocio().catch(e => console.warn('[Club]', e));
  }, [user, disponible, recargarSocio, cerrarFiesta]);

  // Mientras el socio mira la página (y cada vez que vuelve a ella) se consulta si le cargaron
  // puntos. La consulta es mínima: solo el número del último lote. Si cambió, se pide el resto.
  const esSocio = !!datos.socio;
  const cargado = useRef(0); // último lote que ya está en pantalla
  cargado.current = ultimoLote(datos.lotes);
  useEffect(() => {
    if (!sb || !user || !esSocio) return;
    const consultar = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data, error } = await sb
        .from('club_lotes')
        .select('id')
        .eq('user_id', user.id)
        .order('id', { ascending: false })
        .limit(1);
      if (!error && data?.[0]?.id > cargado.current)
        recargarSocio().catch(e => console.warn('[Club]', e));
    };
    const t = setInterval(consultar, CADA);
    document.addEventListener('visibilitychange', consultar);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', consultar);
    };
  }, [user, esSocio, recargarSocio]);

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
      cerrarVoucher: () => setVoucher(null),
      fiesta,
      cerrarFiesta,
      celebrando,
      trasFiesta,
      novedad
    }),
    [
      reglas,
      disponible,
      datos,
      recargarSocio,
      abrirClub,
      miClub,
      voucher,
      fiesta,
      cerrarFiesta,
      celebrando,
      trasFiesta,
      novedad
    ]
  );
  return <ClubCtx.Provider value={valor}>{children}</ClubCtx.Provider>;
}
