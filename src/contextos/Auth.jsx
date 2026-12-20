/*
 * CONTEXTO DE INGRESO DEL CLIENTE (solo del sitio público; el panel usa Panel.jsx).
 * Un "contexto" de React comparte datos con todas las pantallas sin pasarlos de una en una.
 * Acá se guarda quién ingresó (user), sus datos (perfil) y qué ventanas de ingreso se ven.
 * Cualquier componente los obtiene con:   const { user, abrirLogin } = useAuth();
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
import { LISTO } from '../lib/mensajes.js';
import { ROLES_PERSONAL } from '../lib/panel.js';
import { primerNombre } from '../lib/perfil.js';
import { AUTH_URL, cerrarSesionSegura, sb } from '../lib/supabase.js';
import { useToast } from './Toast.jsx';

const AuthCtx = createContext(null);
/** Atajo para leer este contexto. */
export const useAuth = () => useContext(AuthCtx);

/** Trae nombre, apellido y rol del usuario desde la tabla profiles. Devuelve null si no se pudo leer. */
async function leerPerfil(user) {
  if (!user) return null;
  let { data, error } = await sb
    .from('profiles')
    .select('nombre,apellido,rol')
    .eq('id', user.id)
    .maybeSingle();
  // Si todavía no se ejecutó 09_clientes.sql, la columna "apellido" no existe: se lee sin ella.
  if (error && /apellido/i.test(error.message || ''))
    ({ data, error } = await sb
      .from('profiles')
      .select('nombre,rol')
      .eq('id', user.id)
      .maybeSingle());
  if (error) {
    console.error(error);
    return null;
  }
  return data || { nombre: '', rol: 'cliente' };
}

/**
 * Sesión del cliente (Supabase Auth) y ventanas de ingreso:
 *   user, perfil, esPersonal, cerrarSesion(), abrirLogin(mensaje, modo, alIngresar)
 *   login = { abierto, modo, msg }, nuevaClave (true cuando el cliente vuelve del enlace de recuperación)
 */
export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [login, setLogin] = useState({ abierto: false, modo: 'in', msg: null });
  const [nuevaClave, setNuevaClave] = useState(false);
  const alIngresar = useRef(null); // qué hacer cuando el cliente termine de ingresar (ej.: seguir con su pedido)
  // Copia de "user" para leer su valor actual dentro de un setTimeout.
  const userRef = useRef(null);
  userRef.current = user;
  // De quién es el perfil ya cargado (para no mezclar los datos de dos cuentas).
  const perfilDe = useRef(null);

  // Supabase avisa acá cada vez que la sesión cambia: al abrir la página, al ingresar, al salir
  // o al volver desde un enlace del correo.
  useEffect(() => {
    if (!sb) return;
    const {
      data: { subscription }
    } = sb.auth.onAuthStateChange((ev, session) => {
      setUser(session?.user || null);
      if (ev === 'TOKEN_REFRESHED') return;
      // Volvió desde el enlace "¿Olvidaste tu contraseña?": pedir la nueva contraseña.
      if (session && (ev === 'PASSWORD_RECOVERY' || AUTH_URL.tipo === 'recovery')) {
        AUTH_URL.tipo = null;
        setTimeout(() => {
          setLogin(l => ({ ...l, abierto: false }));
          setNuevaClave(true);
        }, 0);
      }
      // setTimeout: Supabase recomienda no llamar a la API dentro del callback.
      setTimeout(async () => {
        const uid = session?.user?.id ?? null;
        const p = await leerPerfil(session?.user);
        // Supabase repite este aviso cada vez que se vuelve a la pestaña. Si justo falla la red,
        // se conserva el perfil que ya estaba cargado (siempre que sea de la misma persona).
        if (p || uid !== perfilDe.current) {
          perfilDe.current = p ? uid : null;
          setPerfil(p || (uid ? { nombre: '', rol: 'cliente' } : null));
        }
        if (ev === 'SIGNED_IN' && AUTH_URL.tipo === 'signup') {
          AUTH_URL.tipo = null;
          toast(LISTO.cuenta(primerNombre(p)));
        }
      }, 0);
    });
    // El enlace del correo puede volver con error (vencido o ya usado).
    if (AUTH_URL.error) {
      const vencido = /expired|access_denied/i.test(AUTH_URL.error + ' ' + AUTH_URL.detalle);
      AUTH_URL.error = null;
      setTimeout(
        () =>
          toast(
            vencido
              ? 'El enlace venció o ya fue usado. Ingresa con tu contraseña o pide un enlace nuevo desde «¿Olvidaste tu contraseña?».'
              : 'No se pudo completar la confirmación. Intenta ingresar con tu correo y contraseña.'
          ),
        300
      );
      history.replaceState(null, '', location.pathname);
    }
    return () => subscription.unsubscribe();
  }, [toast]);

  // Abre la ventana de ingreso. msg: aviso para mostrar · modo: 'in' | 'up' | 'rec' · despues:
  // función que se ejecuta cuando la persona termina de ingresar.
  const abrirLogin = useCallback((msg = null, modo = 'in', despues = null) => {
    alIngresar.current = despues;
    setLogin({ abierto: true, modo, msg: msg ? { tipo: 'empty', texto: msg } : null });
  }, []);

  // Cierra la ventana de ingreso.
  const cerrarLogin = useCallback(() => {
    setLogin(l => ({ ...l, abierto: false }));
    // Si cerró la ventana sin ingresar, se descarta lo que había quedado pendiente.
    setTimeout(() => {
      if (!userRef.current) alIngresar.current = null;
    }, 0);
  }, []);

  /** El cliente ingresó (o creó su cuenta con sesión): cierra la ventana y retoma lo que estaba haciendo. */
  const ingresoListo = useCallback(() => {
    setLogin(l => ({ ...l, abierto: false }));
    const f = alIngresar.current;
    alIngresar.current = null;
    f?.();
  }, []);

  // Cierra la sesión y avisa.
  const cerrarSesion = useCallback(async () => {
    const nombre = primerNombre(perfil);
    await cerrarSesionSegura();
    toast(LISTO.salir(nombre));
  }, [toast, perfil]);

  /** Cambia datos del perfil ya cargado (ej.: nombre y apellido recién guardados en "Mis datos"). */
  const actualizarPerfil = useCallback(
    cambios => setPerfil(p => ({ ...(p || {}), ...cambios })),
    []
  );

  // Lo que reciben los componentes. useMemo evita redibujar todo si nada de esto cambió.
  const valor = useMemo(
    () => ({
      user,
      perfil,
      esPersonal: ROLES_PERSONAL.includes(perfil?.rol),
      login,
      abrirLogin,
      cerrarLogin,
      ingresoListo,
      nuevaClave,
      abrirNuevaClave: () => setNuevaClave(true),
      cerrarNuevaClave: () => setNuevaClave(false),
      cerrarSesion,
      actualizarPerfil
    }),
    [
      user,
      perfil,
      login,
      abrirLogin,
      cerrarLogin,
      ingresoListo,
      nuevaClave,
      cerrarSesion,
      actualizarPerfil
    ]
  );
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}
