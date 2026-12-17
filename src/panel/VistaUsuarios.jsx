/*
 * USUARIOS Y ROLES. Solo el super admin: la base rechaza el cambio a cualquier otro rol.
 */
import { useState } from 'react';
import { useConfirmar } from '../contextos/Confirmar.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';
import { ROLES, fecha } from '../lib/utils.js';
import { conFilas } from './comunes.jsx';
import Tabla, { EstadoVista } from './Tabla.jsx';
import { useCarga } from './useCarga.js';

/** Usuarios y roles (solo super admin). */
export default function VistaUsuarios() {
  const { user, esAdmin } = usePanel();
  const confirmar = useConfirmar();
  const toast = useToast();
  // Todas las cuentas, de la más nueva a la más vieja.
  const carga = useCarga(async () => {
    if (!esAdmin) throw new Error('permission denied');
    const { data, error } = await sb
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }, []);
  const [ocupado, setOcupado] = useState(null);

  // Pide confirmación y cambia el rol de una persona.
  const cambiarRol = async (u, rol) => {
    if (
      !(await confirmar({
        titulo: `¿Asignar el rol «${ROLES[rol]}»?`,
        aceptar: 'Sí, asignar',
        texto: 'Cambia lo que esta persona puede ver y hacer en el panel desde su próximo ingreso.'
      }))
    )
      return;
    setOcupado(u.id);
    try {
      await conFilas(sb.from('profiles').update({ rol }).eq('id', u.id));
      toast('Rol actualizado.');
    } catch (err) {
      toast(traducirError(err));
    }
    setOcupado(null);
    carga.recargar();
  };

  // Una fila por cuenta. La propia no se puede cambiar (para no quedarse sin acceso).
  const filas = (carga.data || []).map(u => ({
    key: u.id,
    celdas: [
      [u.nombre, u.apellido].filter(Boolean).join(' ') || '—',
      u.email || '—',
      fecha(u.created_at),
      u.id === user.id ? (
        <>
          <b>{ROLES[u.rol]}</b> (tú)
        </>
      ) : (
        <select
          data-rol={u.id}
          value={u.rol}
          disabled={ocupado === u.id}
          aria-label={`Rol de ${u.nombre || u.email}`}
          onChange={e => cambiarRol(u, e.target.value)}
        >
          {Object.entries(ROLES).map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </select>
      )
    ]
  }));
  return (
    <>
      <h2 style={{ marginTop: 0 }}>Usuarios y roles</h2>
      <p className="note">
        Los nuevos usuarios se registran como <b>Cliente</b>. Aquí puedes asignarles otro rol. No
        puedes cambiar tu propio rol.
      </p>
      <ul className="roles-ayuda muted">
        <li>
          <b>Vendedor/a:</b> ve pedidos (y los marca pagados o entregados) y comprobantes, carga
          consumos del club, valida vouchers y pide cambios de precio. No modifica, borra ni anula
          nada.
        </li>
        <li>
          <b>Encargado/a:</b> además carga productos, promociones y vouchers, revisa tickets, ve
          campañas y el libro de quejas, y aprueba cambios de precio.
        </li>
        <li>
          <b>Super admin:</b> todo, incluido modificar, borrar y asignar roles.
        </li>
      </ul>
      <EstadoVista {...carga} />
      {carga.estado === 'ok' && (
        <Tabla cabeceras={['Nombre', 'Correo', 'Alta', 'Rol']} filas={filas} />
      )}
    </>
  );
}
