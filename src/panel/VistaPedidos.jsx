/*
 * PEDIDOS DE LOS CLIENTES.
 * El patrón se repite en todas las vistas: 1) cargar los datos con useCarga, 2) definir las
 * acciones, 3) armar las filas, 4) dibujar.
 */
import { useState } from 'react';
import { useFotos } from '../hooks/useFotos.js';
import { useToast } from '../contextos/Toast.jsx';
import { usePanel } from '../contextos/Panel.jsx';
import { traducirError } from '../lib/errores.js';
import { filtrar } from '../lib/panel.js';
import { sb } from '../lib/supabase.js';
import { fecha, money } from '../lib/utils.js';
import { BotonBorrar, Cliente, SelectorEstado, celdaAcc, useBorrar } from './comunes.jsx';
import ListaFiltrada from './ListaFiltrada.jsx';
import { useCarga } from './useCarga.js';
import BotonDatosPago from './DatosPago.jsx';
import { esVoucherDeCarga, vouchersDelPedido } from '../lib/compras.js';

/** Vista de la pestaña "Pedidos". */
export default function VistaPedidos() {
  const { esAdmin, filtros } = usePanel();
  const toast = useToast();
  // F = filtros elegidos { desde, hasta, estado, todo }.
  const F = filtros.pedidos;
  // Se vuelve a consultar cuando cambia alguno de los filtros de la lista [ ]. El "select" trae
  // también el nombre y el correo del cliente desde la tabla profiles.
  const carga = useCarga(async () => {
    const { data, error, count } = await filtrar(
      sb
        .from('pedidos')
        .select('*, profiles!pedidos_user_id_fkey(nombre,email)', { count: 'exact' }),
      F
    );
    if (error) throw error;
    return { filas: data, total: count ?? data.length };
  }, [F.desde, F.hasta, F.estado, F.todo]);
  // Fotos de los clientes, para reconocerlos cuando vienen a retirar el pedido.
  const { fotos } = useFotos((carga.data?.filas || []).map(p => p.user_id));
  const borrar = useBorrar(carga.recargar);
  const [ocupado, setOcupado] = useState(null);

  // La función de la base valida qué cambios puede hacer cada rol.
  const cambiar = async (p, estado) => {
    setOcupado(p.id);
    try {
      const { error } = await sb.rpc('pedido_cambiar_estado', {
        p_id: Number(p.id),
        p_estado: estado
      });
      if (error) throw error;
      // Al confirmar el pago, la base entrega los vouchers de carga y suma los puntos del club.
      const n = vouchersDelPedido(p.items);
      const pagadoAntes = ['pagado', 'entregado'].includes(p.estado);
      const pagadoAhora = ['pagado', 'entregado'].includes(estado);
      toast(
        pagadoAhora && !pagadoAntes
          ? `Pedido N° ${p.id}: pago confirmado.${n ? ` El cliente ya tiene ${n === 1 ? 'su voucher de carga' : `sus ${n} vouchers de carga`} en «Mis vouchers».` : ''} Si es socio del club, ya sumó sus puntos.`
          : pagadoAntes && !pagadoAhora
            ? `Pedido N° ${p.id}: ${estado}. Se anularon sus vouchers sin usar y los puntos de esta compra.`
            : 'Estado actualizado.'
      );
    } catch (err) {
      toast(traducirError(err));
    }
    setOcupado(null);
    carga.recargar();
  };

  // Cada pedido pasa a ser una fila: una celda por columna, en el orden de "cabeceras".
  const filas = (carga.data?.filas || []).map(p => ({
    key: p.id,
    celdas: [
      p.id,
      fecha(p.created_at),
      <Cliente perfil={p.profiles} foto={fotos[p.user_id]} />,
      <>
        {(p.items || []).map((i, k) => (
          <span key={k}>
            {k > 0 && <br />}
            {i.cantidad} × {i.nombre}
            {esVoucherDeCarga(i) && <span className="tag-vch"> ⛽ voucher</span>}
          </span>
        ))}
      </>,
      money(p.total),
      <SelectorEstado
        tabla="pedidos"
        id={p.id}
        actual={p.estado}
        ocupado={ocupado === p.id}
        alCambiar={e => cambiar(p, e)}
      />,
      ...(esAdmin
        ? [
            celdaAcc(
              <BotonBorrar
                data-borrar="pedidos"
                data-id={p.id}
                leyenda="Eliminar pedido"
                onClick={() =>
                  borrar({
                    tabla: 'pedidos',
                    id: p.id,
                    titulo: `¿Eliminar el pedido N° ${p.id}?`,
                    ok: `Pedido N° ${p.id} eliminado.`
                  })
                }
              />
            )
          ]
        : [])
    ]
  }));
  return (
    <ListaFiltrada
      t="pedidos"
      titulo="Pedidos"
      plural="pedidos"
      carga={carga}
      cabeceras={['N°', 'Fecha', 'Cliente', 'Detalle', 'Total', 'Estado', ...(esAdmin ? [''] : [])]}
      filas={filas}
      extra={esAdmin ? <div className="toolbar-extra">{<BotonDatosPago />}</div> : null}
    />
  );
}
