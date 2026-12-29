/*
 * DATOS PARA PAGAR POR TRANSFERENCIA (alias, CBU, titular y banco). Los ve el cliente en
 * «¡Gracias por tu compra!» y en «Mis pedidos». Solo el super admin los cambia (tabla
 * tienda_config, migración 20).
 */
import { useEffect, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import Dialogo, { CabeceraDialogo } from '../componentes/Dialogo.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';

const VACIO = { alias: '', cbu: '', titular: '', banco: '' };

/** Revisa lo escrito: devuelve { campo: error } (vacío si está todo bien). */
export function validarDatosPago(d) {
  const e = {};
  if (d.alias && !/^[a-zA-Z0-9.-]{6,20}$/.test(d.alias))
    e.alias = 'El alias tiene de 6 a 20 letras, números, puntos o guiones.';
  if (d.cbu && !/^\d{22}$/.test(d.cbu)) e.cbu = 'El CBU o CVU tiene 22 números, sin espacios.';
  if ((d.alias || d.cbu) && d.titular.trim().length < 3)
    e.titular = 'Escribe a nombre de quién está la cuenta: el cliente lo ve antes de transferir.';
  return e;
}

/** Botón «Datos de pago» y su ventana. */
export default function BotonDatosPago() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className="btn" id="datosPagoBtn" onClick={() => setAbierto(true)}>
        Datos de pago
      </button>
      <Dialogo id="dpD" aria-labelledby="dpT" abierto={abierto} onCerrar={() => setAbierto(false)}>
        <CabeceraDialogo id="dpT">Datos para transferencias</CabeceraDialogo>
        {abierto && <Formulario alGuardar={() => setAbierto(false)} />}
      </Dialogo>
    </>
  );
}

function Formulario({ alGuardar }) {
  const toast = useToast();
  const [d, setD] = useState(VACIO);
  const [estado, setEstado] = useState({ cargando: true, error: '' });
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    sb.from('tienda_config')
      .select('alias,cbu,titular,banco')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error)
          return setEstado({
            cargando: false,
            error: /tienda_config|schema cache|does not exist/i.test(error.message)
              ? 'Para usar los datos de pago, ejecuta supabase/20_compras.sql en Supabase (ver README).'
              : traducirError(error)
          });
        setD({ ...VACIO, ...data });
        setEstado({ cargando: false, error: '' });
      });
  }, []);

  const guardar = async e => {
    e.preventDefault();
    const limpio = {
      alias: d.alias.trim(),
      cbu: d.cbu.replace(/\s/g, ''),
      titular: d.titular.trim(),
      banco: d.banco.trim()
    };
    const err = validarDatosPago(limpio);
    setErrores(err);
    if (Object.keys(err).length) return;
    setGuardando(true);
    const { error } = await sb.from('tienda_config').update(limpio).eq('id', 1).select('id');
    setGuardando(false);
    if (error) return setEstado({ cargando: false, error: traducirError(error) });
    toast('Datos de pago guardados. Los clientes ya los ven al finalizar su pedido.');
    alGuardar();
  };

  if (estado.cargando) return <div className="empty">Cargando…</div>;
  const campo = (k, etiqueta, extra = {}) => (
    <label>
      {etiqueta}
      <input
        name={k}
        value={d[k]}
        aria-invalid={!!errores[k]}
        onChange={e => setD(x => ({ ...x, [k]: e.target.value }))}
        {...extra}
      />
      <span className="err">{errores[k]}</span>
    </label>
  );
  return (
    <form className="f" id="dpF" noValidate onSubmit={guardar}>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <p className="muted" style={{ marginTop: 0 }}>
        El cliente los ve al finalizar su pedido, con botones para copiarlos. Si los dejas vacíos,
        se le ofrece pedirlos por WhatsApp.
      </p>
      {campo('alias', 'Alias', { placeholder: 'Ej.: la.cecilia.combustibles', maxLength: 20 })}
      {campo('cbu', 'CBU o CVU (22 números)', { inputMode: 'numeric', maxLength: 26 })}
      {campo('titular', 'Titular de la cuenta', { maxLength: 80 })}
      {campo('banco', 'Banco o billetera (opcional)', { maxLength: 60 })}
      <button type="submit" className="btn p" disabled={guardando || !!estado.error}>
        {guardando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}
