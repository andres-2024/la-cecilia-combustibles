import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { sb, AUTH_URL } from '../lib/supabase.js';
import { useToast } from './Toast.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export const ROLES_PERSONAL = ['vendedor', 'encargado', 'superadmin'];

async function leerPerfil(user) {
  if (!user) return null;
  let { data, error } = await sb.from('profiles').select('nombre,apellido,rol').eq('id', user.id).maybeSingle();
  // Si todavía no se ejecutó 09_clientes.sql, la columna "apellido" no existe: se lee sin ella.
  if (error && /apellido/i.test(error.message || '')) ({ data, error } = await sb.from('profiles').select('nombre,rol').eq('id', user.id).maybeSingle());
  if (error) console.error(error);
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
  const alIngresar = useRef(null);       // qué hacer cuando el cliente termine de ingresar (ej.: seguir con su pedido)
  const userRef = useRef(null);
  userRef.current = user;

  useEffect(() => {
    if (!sb) return;
    const { data: { subscription } } = sb.auth.onAuthStateChange((ev, session) => {
      setUser(session?.user || null);
      if (ev === 'TOKEN_REFRESHED') return;
      // Volvió desde el enlace "¿Olvidaste tu contraseña?": pedir la nueva contraseña.
      if (session && (ev === 'PASSWORD_RECOVERY' || AUTH_URL.tipo === 'recovery')) {
        AUTH_URL.tipo = null;
        setTimeout(() => { setLogin(l => ({ ...l, abierto: false })); setNuevaClave(true); }, 0);
      }
      // setTimeout: Supabase recomienda no llamar a la API dentro del callback.
      setTimeout(async () => {
        const p = await leerPerfil(session?.user);
        setPerfil(p);
        if (ev === 'SIGNED_IN' && AUTH_URL.tipo === 'signup') {
          AUTH_URL.tipo = null;
          toast(`¡Cuenta confirmada! Bienvenido/a${p?.nombre ? ', ' + p.nombre : ''}.`);
        }
      }, 0);
    });
    // El enlace del correo puede volver con error (vencido o ya usado).
    if (AUTH_URL.error) {
      const vencido = /expired|access_denied/i.test(AUTH_URL.error + ' ' + AUTH_URL.detalle);
      AUTH_URL.error = null;
      setTimeout(() => toast(vencido
        ? 'El enlace venció o ya fue usado. Ingresa con tu contraseña o pide un enlace nuevo desde «¿Olvidaste tu contraseña?».'
        : 'No se pudo completar la confirmación. Intenta ingresar con tu correo y contraseña.'), 300);
      history.replaceState(null, '', location.pathname);
    }
    return () => subscription.unsubscribe();
  }, [toast]);

  const abrirLogin = useCallback((msg = null, modo = 'in', despues = null) => {
    alIngresar.current = despues;
    setLogin({ abierto: true, modo, msg: msg ? { tipo: 'empty', texto: msg } : null });
  }, []);

  const cerrarLogin = useCallback(() => {
    setLogin(l => ({ ...l, abierto: false }));
    // Si cerró la ventana sin ingresar, se descarta lo que había quedado pendiente.
    setTimeout(() => { if (!userRef.current) alIngresar.current = null; }, 0);
  }, []);

  /** El cliente ingresó (o creó su cuenta con sesión): cierra la ventana y retoma lo que estaba haciendo. */
  const ingresoListo = useCallback(() => {
    setLogin(l => ({ ...l, abierto: false }));
    const f = alIngresar.current;
    alIngresar.current = null;
    f?.();
  }, []);

  const cerrarSesion = useCallback(async () => {
    await sb?.auth.signOut();
    toast('Cerraste sesión.');
  }, [toast]);

  /** Cambia datos del perfil ya cargado (ej.: nombre y apellido recién guardados en "Mis datos"). */
  const actualizarPerfil = useCallback(cambios => setPerfil(p => ({ ...(p || {}), ...cambios })), []);

  const valor = useMemo(() => ({
    user, perfil, esPersonal: ROLES_PERSONAL.includes(perfil?.rol),
    login, abrirLogin, cerrarLogin, ingresoListo,
    nuevaClave, abrirNuevaClave: () => setNuevaClave(true), cerrarNuevaClave: () => setNuevaClave(false),
    cerrarSesion, actualizarPerfil
  }), [user, perfil, login, abrirLogin, cerrarLogin, ingresoListo, nuevaClave, cerrarSesion, actualizarPerfil]);
  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}
