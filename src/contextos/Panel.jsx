import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { filtroProdVacio } from '../lib/catalogo.js';
import { esAdmin, esPersonal, esStaff, esVendedor, filtrosVacios, puede } from '../lib/panel.js';

const PanelCtx = createContext(null);
export const usePanel = () => useContext(PanelCtx);

const LISTAS = ['pedidos', 'comprobantes', 'reclamos'];

/**
 * Sesión del personal en el panel de gestión: usuario, perfil (nombre y rol), permisos por rol
 * y los filtros de cada lista (se conservan al cambiar de pestaña, como en el panel original).
 */
export function PanelProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [listo, setListo] = useState(false);          // ya se supo si hay sesión o no
  const [filtros, setFiltros] = useState(() => ({ ...Object.fromEntries(LISTAS.map(t => [t, filtrosVacios()])), productos: filtroProdVacio() }));

  useEffect(() => {
    if (!sb) { setListo(true); return; }
    const { data: { subscription } } = sb.auth.onAuthStateChange((ev, session) => {
      // TOKEN_REFRESHED ocurre cada hora: no hace falta redibujar el panel.
      if (ev === 'TOKEN_REFRESHED') return;
      // setTimeout: Supabase recomienda no llamar a la API dentro del callback.
      setTimeout(async () => {
        const u = session?.user || null;
        let p = null;
        if (u) {
          const { data, error } = await sb.from('profiles').select('nombre,rol').eq('id', u.id).maybeSingle();
          if (error) console.error(error);
          p = data;
        }
        setUser(u); setPerfil(p); setListo(true);
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  const rol = perfil?.rol;
  const salir = useCallback(() => sb?.auth.signOut(), []);
  const cambiarFiltro = useCallback((t, cambios) => setFiltros(f => ({ ...f, [t]: { ...f[t], ...cambios } })), []);

  const valor = useMemo(() => ({
    user, perfil, rol, listo, salir, filtros, cambiarFiltro,
    esAdmin: esAdmin(rol), esStaff: esStaff(rol), esVendedor: esVendedor(rol), esPersonal: esPersonal(rol),
    puede: nivel => puede(rol, nivel)
  }), [user, perfil, rol, listo, salir, filtros, cambiarFiltro]);
  return <PanelCtx.Provider value={valor}>{children}</PanelCtx.Provider>;
}
