import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { hoyAR } from '../lib/club.js';
import { faltantes, pasosPerfil, pctPerfil, premioPendiente, primerNombre } from '../lib/perfil.js';
import { sb } from '../lib/supabase.js';
import { nf } from '../lib/utils.js';
import { useAuth } from './Auth.jsx';
import { useClub } from './Club.jsx';
import { useToast } from './Toast.jsx';

const PerfilCtx = createContext(null);
export const usePerfil = () => useContext(PerfilCtx);

const VACIO = { datos: null, vehiculos: [], familia: null, sinFamilia: null, cargado: false };
const SIETE_DIAS = 7 * 864e5;
const guardado = (clave, def = 0) => { try { return Number(localStorage.getItem(clave)) || def; } catch { return def; } };
const guardar = (clave, valor) => { try { localStorage.setItem(clave, String(valor)); } catch { /* sin almacenamiento */ } };

/**
 * "Mis datos" del cliente: celular, cumpleaños, vehículos, beneficios y familia.
 *  · Carga el resumen al ingresar (perfil_resumen) y lo mantiene al día.
 *  · pasos / faltan / pct: avance del perfil (para "Mi cuenta", el encabezado y la ventana).
 *  · abrirMisDatos(), datosAbierto, cerrarDatos(): la ventana "Mis datos".
 *  · pedirCel: aviso de "agrega tu celular" para cuentas anteriores que no lo tienen.
 */
export function PerfilProvider({ children }) {
  const { user, perfil, abrirLogin } = useAuth();
  const { socio, cfg, recargarSocio, verVoucher } = useClub();
  const toast = useToast();
  const [p, setP] = useState(VACIO);
  const [datosAbierto, setDatosAbierto] = useState(false);
  const [pedirCel, setPedirCel] = useState(false);
  const [visto, setVisto] = useState(() => guardado('lc_pend_visto'));
  const pRef = useRef(p); pRef.current = p;
  const perfilRef = useRef(perfil); perfilRef.current = perfil;
  const userRef = useRef(user); userRef.current = user;

  const avisoPremio = useCallback(pts => {
    toast(`🎁 ¡Completaste tus datos! Sumaste ${nf(pts)} puntos en La Cecilia Club.`);
    recargarSocio().catch(() => { /* se actualiza al abrir Mi Club */ });
  }, [toast, recargarSocio]);

  /** Pide el resumen del perfil. Devuelve los datos tal cual vienen de la base; si falla, lanza el error. */
  const cargar = useCallback(async () => {
    const { data, error } = await sb.rpc('perfil_resumen');
    if (error) throw error;
    setP({
      datos: data.perfil, vehiculos: data.vehiculos || [],
      familia: Array.isArray(data.familia) ? data.familia : null,          // null: falta 10_familia.sql
      sinFamilia: 'sin_familia' in data ? !!data.sin_familia : null,       // null: falta 13_celular_familia.sql
      cargado: true
    });
    // Premio entregado ahora (por ejemplo, completó sus datos y después se sumó al club).
    if (data.premio_nuevo > 0) avisoPremio(data.premio_nuevo);
    return data;
  }, [avisoPremio]);

  /** Actualiza parte del estado con lo que devolvió la base al guardar. */
  const aplicar = useCallback(cambios => setP(x => ({ ...x, ...cambios })), []);

  /** Regalo de cumpleaños: se muestra una sola vez por voucher (en este navegador). */
  const avisoCumple = useCallback(v => {
    if (!v || v.estado !== 'vigente' || new Date(v.vence_at) <= new Date()) return;
    const clave = 'lc_cumple_' + v.codigo;
    try { if (localStorage.getItem(clave)) return; localStorage.setItem(clave, '1'); } catch { /* sin almacenamiento: se muestra igual */ }
    const hoyEsCumple = pRef.current.datos?.fecha_nacimiento?.slice(5) === hoyAR().slice(5);
    const nombre = primerNombre(perfilRef.current);
    setTimeout(() => {
      if (document.querySelector('dialog[open]:not(#datosD)')) return toast(`🎉 ¡Feliz cumpleaños${nombre ? ', ' + nombre : ''}! Tienes un regalo en «Mis vouchers».`);
      verVoucher(v, `🎉 ¡Feliz ${hoyEsCumple ? '' : 'mes de '}cumpleaños${nombre ? ', ' + nombre : ''}! Este es nuestro regalo para ti:`);
    }, 600);
  }, [toast, verVoucher]);

  // Aviso de celular: aparece una vez al ingresar; "Ahora no" lo pospone 7 días (en este navegador).
  const pedirCelular = useCallback(uid => {
    if (Date.now() - guardado('lc_cel_luego_' + uid) < SIETE_DIAS) return;
    setTimeout(() => {
      if (!userRef.current || pRef.current.datos?.telefono || document.querySelector('dialog[open]')) return;
      setPedirCel(true);
    }, 1200);
  }, []);

  // Al ingresar (o salir) se carga o se limpia el perfil.
  useEffect(() => {
    setP(VACIO); setDatosAbierto(false); setPedirCel(false);
    if (!sb || !user) return;
    let vivo = true;
    cargar().then(data => {
      if (!vivo) return;
      if (data.voucher_cumple) avisoCumple(data.voucher_cumple);
      else if ('sin_familia' in data && !data.perfil?.telefono) pedirCelular(user.id);
    }).catch(e => console.warn('[Mis datos]', e?.message || e));       // la migración 06 todavía no se ejecutó
    return () => { vivo = false; };
  }, [user?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const abrirMisDatos = useCallback(() => {
    if (!sb) return toast('"Mis datos" estará disponible cuando la base de datos esté configurada.');
    if (!user) return abrirLogin('Ingresa a tu cuenta para completar tus datos.');
    const ahora = Date.now();
    guardar('lc_pend_visto', ahora); setVisto(ahora);
    setDatosAbierto(true);
  }, [user, abrirLogin, toast]);

  const posponerCelular = useCallback(() => { if (userRef.current) guardar('lc_cel_luego_' + userRef.current.id, Date.now()); setPedirCel(false); }, []);

  const valor = useMemo(() => {
    const pasos = pasosPerfil({ perfil, ...p });
    const faltan = faltantes(pasos);
    // El puntito del encabezado se apaga 7 días cuando el cliente abre "Mis datos", para no insistir.
    const n = user && p.cargado ? faltan.length : 0;
    return {
      ...p, pasos, faltan, pct: pctPerfil(pasos), esSocio: !!socio,
      premio: premioPendiente({ datos: p.datos, esSocio: !!socio, cfg }),
      aviso: { n, mostrar: n > 0 && Date.now() - visto > SIETE_DIAS },
      cargar, aplicar, avisoPremio, avisoCumple,
      datosAbierto, abrirMisDatos, cerrarDatos: () => setDatosAbierto(false),
      pedirCel, posponerCelular, cerrarPedirCel: () => setPedirCel(false)
    };
  }, [p, perfil, user, socio, cfg, visto, datosAbierto, pedirCel, cargar, aplicar, avisoPremio, avisoCumple, abrirMisDatos, posponerCelular]);
  return <PerfilCtx.Provider value={valor}>{children}</PerfilCtx.Provider>;
}
