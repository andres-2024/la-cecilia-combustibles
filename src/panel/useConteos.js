/*
 * CONTADORES DE PENDIENTES del menú lateral y de Inicio: pedidos sin pagar, comprobantes y
 * tickets a revisar, solicitudes de precio y reclamos abiertos. Solo pide la cantidad (no los
 * datos) y solo lo que el rol puede atender. Se actualiza al cambiar de sección, al volver a
 * la pestaña del navegador y cada minuto.
 */
import { useCallback, useEffect, useState } from 'react';
import { sb } from '../lib/supabase.js';
import { puede } from '../lib/panel.js';

// [contador, tabla, columna, valor, quién lo ve]
const CONTEOS = [
  ['pedidos', 'pedidos', 'estado', 'pendiente', 'personal'],
  ['comprobantes', 'comprobantes', 'estado', 'pendiente', 'personal'],
  ['tickets', 'club_consumos', 'estado', 'pendiente', 'staff'],
  ['precios', 'precio_solicitudes', 'estado', 'pendiente', 'staff'],
  ['reclamos', 'reclamos', 'estado', 'abierto', 'staff']
];
const CADA = 60000;

/** { pedidos: 3, comprobantes: 0, … } para el rol; "clave" cambia cuando hay que volver a contar. */
export function useConteos(rol, clave) {
  const [cuentas, setCuentas] = useState({});
  const contar = useCallback(async () => {
    if (!sb || !rol) return;
    const lista = CONTEOS.filter(c => puede(rol, c[4]));
    const r = await Promise.all(
      lista.map(([, tabla, col, valor]) =>
        sb.from(tabla).select('*', { count: 'exact', head: true }).eq(col, valor)
      )
    );
    // Si falta una migración o la red falla, ese contador queda vacío: el menú funciona igual.
    setCuentas(Object.fromEntries(lista.map((c, k) => [c[0], r[k].error ? 0 : r[k].count || 0])));
  }, [rol]);

  useEffect(() => {
    contar();
  }, [contar, clave]);
  useEffect(() => {
    const t = setInterval(contar, CADA);
    const volver = () => document.visibilityState === 'visible' && contar();
    document.addEventListener('visibilitychange', volver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', volver);
    };
  }, [contar]);
  return cuentas;
}
