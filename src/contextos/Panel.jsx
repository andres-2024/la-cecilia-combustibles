/*
 * CONTEXTO DEL PANEL DE GESTIÓN: quién ingresó, su rol y los filtros de cada lista.
 * La pantalla usa el rol para mostrar u ocultar botones, pero la seguridad real está en la
 * base de datos (políticas RLS): aunque alguien modifique esta página, la base rechaza la acción.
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
import { cerrarSesionSegura, sb } from '../lib/supabase.js';
import { filtroProdVacio } from '../lib/catalogo.js';
import { esAdmin, esPersonal, esStaff, esVendedor, filtrosVacios, puede } from '../lib/panel.js';

const PanelCtx = createContext(null);
/** Atajo para leer este contexto. */
export const usePanel = () => useContext(PanelCtx);

// Secciones que comparten los filtros por fecha y estado.
const LISTAS = ['pedidos', 'comprobantes', 'reclamos'];

/**
 * Sesión del personal en el panel de gestión: usuario, perfil (nombre y rol), permisos por rol
 * y los filtros de cada lista (se conservan al cambiar de pestaña, como en el panel original).
 */
export function PanelProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [listo, setListo] = useState(false); // ya se supo si hay sesión o no
  const [errorPerfil, setErrorPerfil] = useState(false); // hay sesión, pero no se pudo leer el rol
  // De quién es el perfil ya cargado (para no mezclar los datos de dos cuentas).
  const perfilDe = useRef(null);
  const [filtros, setFiltros] = useState(() => ({
    ...Object.fromEntries(LISTAS.map(t => [t, filtrosVacios()])),
    productos: filtroProdVacio()
  }));

  // Supabase avisa acá cada vez que la sesión cambia (al abrir, al ingresar, al salir o al
  // volver a esta pestaña del navegador).
  useEffect(() => {
    if (!sb) {
      setListo(true);
      return;
    }
    const {
      data: { subscription }
    } = sb.auth.onAuthStateChange((ev, session) => {
      // TOKEN_REFRESHED ocurre cada hora: no hace falta redibujar el panel.
      if (ev === 'TOKEN_REFRESHED') return;
      // setTimeout: Supabase recomienda no llamar a la API dentro del callback.
      setTimeout(async () => {
        const u = session?.user || null;
        let p = null;
        let fallo = false;
        if (u) {
          const { data, error } = await sb
            .from('profiles')
            .select('nombre,rol')
            .eq('id', u.id)
            .maybeSingle();
          if (error) {
            console.error(error);
            fallo = true;
          }
          p = data;
        }
        setUser(u);
        // Supabase repite este aviso cada vez que se vuelve a la pestaña. Si justo falla la red y
        // el perfil de esta persona ya estaba cargado, se conserva: si no, el panel se cerraría y
        // se perdería lo que estaba escribiendo.
        if (!(fallo && perfilDe.current === u.id)) {
          perfilDe.current = p ? u.id : null;
          setPerfil(p);
          setErrorPerfil(fallo);
        }
        setListo(true);
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  const rol = perfil?.rol;
  // Cierra la sesión.
  const salir = useCallback(() => cerrarSesionSegura(), []);
  // Cambia solo los filtros indicados de una lista y conserva el resto.
  const cambiarFiltro = useCallback(
    (t, cambios) => setFiltros(f => ({ ...f, [t]: { ...f[t], ...cambios } })),
    []
  );

  // Lo que reciben los componentes del panel.
  const valor = useMemo(
    () => ({
      user,
      perfil,
      rol,
      listo,
      errorPerfil,
      salir,
      filtros,
      cambiarFiltro,
      esAdmin: esAdmin(rol),
      esStaff: esStaff(rol),
      esVendedor: esVendedor(rol),
      esPersonal: esPersonal(rol),
      puede: nivel => puede(rol, nivel)
    }),
    [user, perfil, rol, listo, errorPerfil, salir, filtros, cambiarFiltro]
  );
  return <PanelCtx.Provider value={valor}>{children}</PanelCtx.Provider>;
}
