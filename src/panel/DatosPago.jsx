/*
 * DATOS PARA PAGAR POR TRANSFERENCIA (alias, CBU, titular y banco). Sección «Ventas › Datos de
 * pago» del panel. Los ve el cliente en
 * «¡Gracias por tu compra!» y en «Mis pedidos». Solo el super admin los cambia (tabla
 * tienda_config, migración 20).
 */
import { useEffect, useState } from 'react';
import Aviso from '../componentes/Aviso.jsx';
import { useToast } from '../contextos/Toast.jsx';
import { traducirError } from '../lib/errores.js';
import { sb } from '../lib/supabase.js';

const VACIO = { alias: '', cbu: '', titular: '', banco: '' };

// Cantidad de números de un CBU o CVU.
const LARGO_CBU = 22;

/**
 * ¿Coinciden los dos dígitos de control del CBU/CVU? Todo CBU tiene dos bloques: los primeros
 * 8 números (banco y sucursal) y los 14 restantes (cuenta). El último número de cada bloque se
 * calcula con los anteriores: se los multiplica por 3, 1, 7, 9, 3, 1, 7, 9… empezando por el que
 * está justo antes del de control, se suma todo y se ve cuánto le falta para llegar a la decena
 * siguiente. Así se detecta un número mal copiado aunque estén los 22.
 */
export function controlCbuOk(cbu) {
  if (!new RegExp(`^\\d{${LARGO_CBU}}$`).test(cbu)) return false;
  const digito = bloque => {
    const pesos = [3, 1, 7, 9]; // se recorren desde el último número del bloque hacia atrás
    let suma = 0;
    for (let i = bloque.length - 1, k = 0; i >= 0; i--, k++)
      suma += Number(bloque[i]) * pesos[k % 4];
    return (10 - (suma % 10)) % 10;
  };
  return digito(cbu.slice(0, 7)) === Number(cbu[7]) && digito(cbu.slice(8, 21)) === Number(cbu[21]);
}

/**
 * Contador del CBU mientras se escribe: cuántos números faltan o sobran y si ya está completo.
 * Devuelve { tipo: 'falta' | 'sobra' | 'ok' | 'revisar' | 'vacio', texto }.
 */
export function estadoCbu(cbu) {
  const n = cbu.length;
  if (!n)
    return { tipo: 'vacio', texto: `Escribe los ${LARGO_CBU} números (sin espacios ni guiones).` };
  if (n < LARGO_CBU) {
    const f = LARGO_CBU - n;
    return { tipo: 'falta', texto: `Faltan ${f} ${f === 1 ? 'número' : 'números'}.` };
  }
  if (n > LARGO_CBU) {
    const s = n - LARGO_CBU;
    return {
      tipo: 'sobra',
      texto: `Sobran ${s} ${s === 1 ? 'número' : 'números'}: el CBU tiene ${LARGO_CBU}.`
    };
  }
  return controlCbuOk(cbu)
    ? { tipo: 'ok', texto: `✓ Completo: están los ${LARGO_CBU} números.` }
    : {
        tipo: 'revisar',
        texto:
          'Están los 22 números, pero no coinciden con un CBU válido: revisa que esté bien copiado. Si estás seguro, puedes guardarlo igual.'
      };
}

/** Revisa lo escrito: devuelve { campo: error } (vacío si está todo bien). */
export function validarDatosPago(d) {
  const e = {};
  if (d.alias && !/^[a-zA-Z0-9.-]{6,20}$/.test(d.alias))
    e.alias = 'El alias tiene de 6 a 20 letras, números, puntos o guiones.';
  if (d.cbu && d.cbu.length !== LARGO_CBU)
    e.cbu = `No se guardó: el CBU tiene que tener ${LARGO_CBU} números.`;
  if ((d.alias || d.cbu) && d.titular.trim().length < 3)
    e.titular = 'Escribe a nombre de quién está la cuenta: el cliente lo ve antes de transferir.';
  return e;
}

/** Sección «Ventas › Datos de pago» del panel (solo super admin). */
export default function VistaDatosPago() {
  return (
    <>
      <div className="toolbar">
        <h2 style={{ margin: 0 }}>Datos de pago</h2>
      </div>
      <div className="panel-form">
        <Formulario />
      </div>
    </>
  );
}

function Formulario({ alGuardar = () => {} }) {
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
      cbu: d.cbu.replace(/\D/g, ''),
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
  // "limpiar" corrige lo escrito al vuelo (ej.: el CBU solo admite números); "ayuda" va debajo.
  const campo = (k, etiqueta, extra = {}, limpiar = t => t, ayuda = null) => (
    <label>
      {etiqueta}
      <input
        name={k}
        value={d[k]}
        aria-invalid={!!errores[k]}
        aria-describedby={ayuda ? `${k}Ayuda` : undefined}
        onChange={e => {
          const v = limpiar(e.target.value);
          setD(x => ({ ...x, [k]: v }));
          if (errores[k]) setErrores(x => ({ ...x, [k]: '' })); // el error se va al corregir
        }}
        {...extra}
      />
      {ayuda}
      <span className="err">{errores[k]}</span>
    </label>
  );
  const cbu = estadoCbu(d.cbu);
  return (
    <form className="f" id="dpF" noValidate onSubmit={guardar}>
      {estado.error && <Aviso tipo="error">{estado.error}</Aviso>}
      <p className="muted" style={{ marginTop: 0 }}>
        El cliente los ve al finalizar su pedido, con botones para copiarlos. Si los dejas vacíos,
        se le ofrece pedirlos por WhatsApp.
      </p>
      {campo('alias', 'Alias', { placeholder: 'Ej.: la.cecilia.combustibles', maxLength: 20 })}
      {campo(
        'cbu',
        'CBU o CVU (22 números)',
        { inputMode: 'numeric', autoComplete: 'off' },
        t => t.replace(/\D/g, ''), // letras, espacios y guiones se quitan solos
        <span className={`cbu-cuenta cbu-${cbu.tipo}`} id="cbuAyuda" aria-live="polite">
          {cbu.tipo !== 'vacio' && cbu.tipo !== 'revisar' && (
            <b className="cbu-num" aria-hidden="true">
              {d.cbu.length > LARGO_CBU ? `+${d.cbu.length - LARGO_CBU}` : LARGO_CBU - d.cbu.length}
            </b>
          )}
          {cbu.texto}
        </span>
      )}
      {campo('titular', 'Titular de la cuenta', { maxLength: 80 })}
      {campo('banco', 'Banco o billetera (opcional)', { maxLength: 60 })}
      <button type="submit" className="btn p" disabled={guardando || !!estado.error}>
        {guardando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}
