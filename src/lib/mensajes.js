/*
 * MENSAJES PARA LOS CLIENTES: lo que se pregunta antes de guardar, enviar o borrar algo, y lo que
 * se avisa cuando salió bien. Están todos acá para poder cambiar el tono o una palabra sin buscar
 * en cada pantalla.
 *   PREGUNTA.algo(...) → opciones de la ventana de confirmación (contextos/Confirmar.jsx)
 *   LISTO.algo(...)    → aviso de éxito (contextos/Toast.jsx)
 * "resumen" es una lista [dato, valor]: la persona ve qué está por confirmar.
 */
import { COMBUSTIBLES, MESES, PARENTESCOS, TIPOS_VEH } from './perfil.js';
import { money, nf, verCel } from './utils.js';

// "¡Todo listo" + ", Ana" + "!" (o sin el nombre, si no lo sabemos).
const conNombre = (frase, nombre) => (nombre ? `${frase}, ${nombre}` : frase);
// Solo los datos que tienen valor.
const llenos = lista => lista.filter(([, v]) => v);
const siNo = v => (v ? 'Sí' : 'No');
/** "1990-03-14" → "14 de marzo de 1990". */
const fechaLarga = f => {
  const [a, m, d] = f.split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
};

/**
 * Qué cambió en «Mis datos», para mostrarlo antes de guardar. "antes" y "ahora" tienen:
 * nombre, apellido, tel (10 números), nac (AAAA-MM-DD), wa y em (verdadero o falso).
 */
export function cambiosDeDatos(antes, ahora) {
  const lista = [
    ['Nombre', antes.nombre, ahora.nombre],
    ['Apellido', antes.apellido, ahora.apellido],
    ['Celular', verCel(antes.tel), verCel(ahora.tel)],
    ['Cumpleaños', antes.nac && fechaLarga(antes.nac), ahora.nac && fechaLarga(ahora.nac)],
    ['Novedades por WhatsApp', siNo(antes.wa), siNo(ahora.wa)],
    ['Novedades por correo', siNo(antes.em), siNo(ahora.em)]
  ];
  return lista
    .filter(([, a, b]) => (a || '') !== (b || ''))
    .map(([dato, , b]) => [dato, b || 'Sin completar']);
}

export const PREGUNTA = {
  // ---- Mis datos
  datos: (nombre, cambios, fechaNueva) => ({
    titulo: `¿${conNombre('Guardamos tus cambios', nombre)}?`,
    texto: 'Dale una última mirada y confirma si está todo bien.',
    resumen: cambios,
    alerta: fechaNueva
      ? 'Revisa bien tu cumpleaños: una vez guardado, no se puede cambiar desde aquí.'
      : '',
    aceptar: 'Sí, guardar'
  }),
  salirSinGuardar: () => ({
    titulo: '¿Sales sin guardar?',
    texto: 'Tienes cambios que todavía no guardaste. Si sales ahora, se pierden.',
    aceptar: 'Salir sin guardar',
    cancelar: 'Seguir editando',
    tono: 'peligro'
  }),
  celular: tel => ({
    titulo: '¿Es este tu celular?',
    texto: 'Lo usamos para avisarte de tus pedidos y beneficios.',
    resumen: [['Celular', verCel(tel)]],
    aceptar: 'Sí, guardar'
  }),
  foto: (url, cambia) => ({
    titulo: cambia ? '¿Cambiamos tu foto por esta?' : '¿Guardamos esta foto?',
    texto: 'Así te va a reconocer el equipo de la estación. No es pública.',
    imagen: url,
    aceptar: 'Sí, guardar'
  }),
  quitarFoto: () => ({
    titulo: '¿Quitamos tu foto?',
    texto: 'Se borra de tu cuenta. Puedes subir otra cuando quieras.',
    aceptar: 'Sí, quitar',
    tono: 'peligro'
  }),
  vehiculo: (v, esNuevo) => ({
    titulo: esNuevo ? '¿Agregamos este vehículo?' : '¿Guardamos los cambios de tu vehículo?',
    texto: 'Con estos datos te avisamos cuándo te toca el cambio de aceite.',
    resumen: llenos([
      [TIPOS_VEH[v.tipo]?.[1] || 'Vehículo', [v.marca, v.modelo, v.anio].filter(Boolean).join(' ')],
      ['Combustible', COMBUSTIBLES[v.combustible]],
      ['Kilómetros', v.km != null ? `${nf(v.km)} km` : ''],
      [
        'Último cambio de aceite',
        v.ultimo_aceite
          ? `${MESES[Number(v.ultimo_aceite.slice(5, 7)) - 1]} de ${v.ultimo_aceite.slice(0, 4)}`
          : ''
      ]
    ]),
    aceptar: esNuevo ? 'Sí, agregar' : 'Sí, guardar'
  }),
  quitarVehiculo: nombre => ({
    titulo: `¿Quitamos tu ${nombre}?`,
    texto: 'Se borra de tus vehículos y dejamos de avisarte su cambio de aceite.',
    aceptar: 'Sí, quitar',
    tono: 'peligro'
  }),
  familiar: (m, esNuevo) => ({
    titulo: esNuevo
      ? `¿Sumamos a ${m.nombre} a tu familia?`
      : `¿Guardamos los datos de ${m.nombre}?`,
    texto: 'Te avisaremos antes de su cumpleaños con ofertas para festejarlo.',
    resumen: [
      ['Parentesco', PARENTESCOS[m.parentesco]?.[1]],
      ['Cumpleaños', `${m.dia} de ${MESES[m.mes - 1]}${m.anio ? ` de ${m.anio}` : ''}`]
    ],
    aceptar: esNuevo ? 'Sí, agregar' : 'Sí, guardar'
  }),
  quitarFamiliar: nombre => ({
    titulo: `¿Quitamos a ${nombre}?`,
    texto: 'Se borra de tu familia y dejamos de avisarte de su cumpleaños.',
    aceptar: 'Sí, quitar',
    tono: 'peligro'
  }),
  sinFamilia: marcado =>
    marcado
      ? {
          titulo: '¿Dejamos este paso completo?',
          texto: 'Guardamos que no tienes familiares para cargar. Puedes cambiarlo cuando quieras.',
          aceptar: 'Sí, guardar'
        }
      : {
          titulo: '¿Quieres cargar a tu familia?',
          texto: 'Volvemos a dejar este paso pendiente para que puedas sumar a alguien.',
          aceptar: 'Sí, quiero'
        },

  // ---- Compras y comprobantes
  quitarDelCarrito: nombre => ({
    titulo: '¿Lo quitamos del carrito?',
    texto: `«${nombre}» sale de tu pedido. Puedes volver a agregarlo cuando quieras.`,
    aceptar: 'Sí, quitar',
    tono: 'peligro'
  }),
  pedido: (items, total) => ({
    titulo: '¿Confirmamos tu pedido?',
    texto: 'Lo preparamos para que lo retires en el local.',
    resumen: [
      ...items.slice(0, 5).map(({ p, q }) => [`${q} × ${p.nombre}`, money(p.precio * q)]),
      ...(items.length > 5 ? [[`Y ${items.length - 5} más`, '']] : [])
    ],
    total: ['Total a pagar', money(total)],
    aceptar: 'Sí, confirmar'
  }),
  comprobante: ({ monto, pedido, archivo }) => ({
    titulo: '¿Enviamos tu comprobante?',
    texto: 'Revisa que el monto y el archivo sean los correctos.',
    resumen: llenos([
      ['Monto', money(monto)],
      ['Pedido', pedido ? `N° ${pedido}` : ''],
      ['Archivo', archivo]
    ]),
    aceptar: 'Sí, enviar'
  }),

  // ---- La Cecilia Club
  unirse: dni => ({
    titulo: '¿Te sumamos a La Cecilia Club?',
    texto: 'Confirma que tu DNI esté bien: con él sumas tus puntos en la caja.',
    resumen: [['DNI', nf(dni)]],
    aceptar: 'Sí, sumarme'
  }),
  canje: (k, dias) => ({
    titulo: `¿Canjeamos ${nf(k.puntos)} puntos?`,
    texto:
      `Te damos un voucher para usar en los próximos ${dias} días. ${k.condicion || ''}`.trim(),
    resumen: [['Recibes', k.nombre]],
    aceptar: 'Sí, canjear'
  }),
  ticket: ({ producto, monto, ticket, fecha, puntos }) => ({
    titulo: '¿Enviamos tu ticket?',
    texto: 'Lo revisamos y, si está todo bien, sumamos tus puntos.',
    resumen: [
      ['Producto', producto],
      ['Monto', money(monto)],
      ['N° de ticket', ticket],
      ['Fecha', fecha],
      ['Sumarías', `${nf(puntos)} puntos`]
    ],
    aceptar: 'Sí, enviar'
  }),

  // ---- Panel → Clientes (solo super admin)
  eliminarCliente: (nombre, resumen) => ({
    titulo: `¿Eliminar a ${nombre}?`,
    texto: 'Revisa que sea la persona correcta antes de seguir.',
    resumen,
    alerta:
      'Se borran para siempre su cuenta, sus datos, vehículos y familiares, sus puntos y vouchers del club, y sus pedidos y comprobantes. No se puede deshacer.',
    aceptar: 'Sí, eliminar',
    cancelar: 'No, conservarlo',
    tono: 'peligro'
  }),
  // ---- Cuenta y libro de quejas
  crearCuenta: ({ nombre, apellido, email, tel }) => ({
    titulo: `¿${conNombre('Creamos tu cuenta', nombre)}?`,
    texto: 'Revisa bien tu correo: ahí te escribimos para activar la cuenta.',
    resumen: [
      ['Nombre', `${nombre} ${apellido}`],
      ['Correo', email],
      ['Celular', verCel(tel)]
    ],
    aceptar: 'Sí, crear',
    cancelar: 'Corregir'
  }),
  clave: () => ({
    titulo: '¿Cambiamos tu contraseña?',
    texto: 'Desde ahora vas a ingresar con la nueva.',
    aceptar: 'Sí, cambiar'
  }),
  salir: nombre => ({
    titulo: `¿${conNombre('Cerramos tu sesión', nombre)}?`,
    texto: 'Tu carrito y tus datos quedan guardados para cuando vuelvas.',
    aceptar: 'Sí, salir'
  }),
  libro: tipo => ({
    titulo: `¿Enviamos tu ${tipo.toLowerCase()}?`,
    texto: 'Le llega directo al equipo de la estación y te damos un número de seguimiento.',
    aceptar: 'Sí, enviar'
  })
};

export const LISTO = {
  datos: (nombre, completo) => ({
    titulo: `¡${conNombre('Todo listo', nombre)}!`,
    texto: completo
      ? 'Tu información se guardó con éxito y tu perfil está completo. ¡Gracias!'
      : 'Tu información se guardó con éxito.'
  }),
  sinCambios: () => ({
    titulo: 'Está todo al día',
    texto: 'No había cambios: tu información ya está guardada.'
  }),
  celular: () => ({
    titulo: '¡Gracias!',
    texto: 'Tu celular se guardó con éxito. Te avisaremos por ahí de tus pedidos y beneficios.'
  }),
  foto: () => ({ titulo: '¡Qué buena foto!', texto: 'Se guardó con éxito en tu cuenta.' }),
  quitarFoto: () => ({
    titulo: 'Listo',
    texto: 'Quitamos tu foto. Puedes subir otra cuando quieras.'
  }),
  vehiculo: (nombre, esNuevo) => ({
    titulo: esNuevo ? '¡Vehículo agregado!' : '¡Vehículo actualizado!',
    texto: `Los datos de tu ${nombre} se guardaron con éxito.`
  }),
  quitarVehiculo: nombre => ({
    titulo: 'Listo',
    texto: `Quitamos tu ${nombre} de tus vehículos.`
  }),
  familiar: (nombre, esNuevo) => ({
    titulo: esNuevo ? `¡Sumamos a ${nombre}!` : '¡Datos actualizados!',
    texto: `Te avisaremos antes del cumpleaños de ${nombre}.`
  }),
  quitarFamiliar: nombre => ({ titulo: 'Listo', texto: `Quitamos a ${nombre} de tu familia.` }),
  // ---- Panel → Clientes
  eliminarCliente: nombre => ({
    titulo: 'Cliente eliminado',
    texto: `${nombre} y toda su información se eliminaron correctamente.`
  }),
  sinFamilia: marcado =>
    marcado
      ? { titulo: '¡Paso completo!', texto: 'Guardamos tu respuesta con éxito.' }
      : { titulo: '¡Genial!', texto: 'Ya puedes cargar a tu familia cuando quieras.' },
  quitarDelCarrito: nombre => ({ titulo: 'Listo', texto: `Quitamos «${nombre}» de tu carrito.` }),
  agregarAlCarrito: (cant, nombre) => ({
    titulo: '¡Agregado!',
    texto: `${cant} × ${nombre} ya está en tu carrito.`
  }),
  pedido: id => ({
    titulo: '¡Gracias por tu compra!',
    texto: `Tu pedido N° ${id} se registró con éxito. Te esperamos en el local.`
  }),
  comprobante: () => ({
    titulo: '¡Comprobante enviado!',
    texto: 'Lo recibimos con éxito. Puedes seguir su estado en «Mi cuenta».'
  }),
  unirse: (puntos, pct) => ({
    titulo: '¡Te damos la bienvenida al club!',
    texto: pct
      ? `Ya tienes ${nf(puntos)} puntos y un voucher del ${pct}% de regalo.`
      : `Ya tienes ${nf(puntos)} puntos de regalo para empezar.`
  }),
  canje: puntos => ({
    titulo: '¡Canje realizado!',
    texto: `Usaste ${nf(puntos)} puntos. Tu voucher ya está listo, ¡que lo disfrutes!`
  }),
  ticket: puntos => ({
    titulo: '¡Ticket enviado!',
    texto: `Lo revisamos pronto. Si se aprueba, sumas ${nf(puntos)} puntos.`
  }),
  cuenta: nombre => ({
    titulo: `¡${conNombre('Te damos la bienvenida', nombre)}!`,
    texto: 'Tu cuenta ya está activa.'
  }),
  cuentaPorConfirmar: () => ({
    titulo: '¡Ya casi está!',
    texto: 'Creamos tu cuenta. Revisa tu correo para activarla.'
  }),
  clave: () => ({
    titulo: '¡Contraseña actualizada!',
    texto: 'Se guardó con éxito y ya ingresaste a tu cuenta.'
  }),
  salir: nombre => ({
    titulo: `¡${conNombre('Hasta pronto', nombre)}!`,
    texto: 'Cerraste tu sesión. Te esperamos cuando quieras volver.'
  }),
  libro: tipo => ({
    titulo: '¡Gracias por escribirnos!',
    texto: `Recibimos tu ${tipo.toLowerCase()} con éxito.`
  })
};

/** Festejo por puntos nuevos (sitio/FiestaPuntos.jsx). "f" es lo que devuelve puntosNuevos(). */
export const FIESTA = {
  titulo: (f, nombre) =>
    f.motivo === 'bienvenida'
      ? `¡${conNombre('Te damos la bienvenida', nombre)}!`
      : `¡${conNombre('Felicitaciones', nombre)}!`,
  texto: f =>
    f.motivo === 'bienvenida'
      ? 'Ya eres parte de La Cecilia Club y este es tu primer regalo.'
      : f.motivo === 'perfil'
        ? 'Completaste tus datos y te ganaste puntos para el club.'
        : 'Te ganaste puntos para el club. ¡Gracias por elegirnos!',
  objetivo: k => `¡Llegaste a un objetivo! Ya puedes canjear tu ${k.nombre}.`,
  proximo: ({ canje, falta }) =>
    `Te ${falta === 1 ? 'falta 1 punto' : `faltan ${nf(falta)} puntos`} para tu ${canje.nombre}.`,
  /** Mensaje de WhatsApp para la estación si el cliente ve algo raro en el detalle. */
  consulta: f =>
    `Hola, quisiera revisar unos puntos del club: ${f.detalle
      .map(d => `${d.texto} (+${nf(d.pts)})`)
      .join(', ')}. Mi saldo es de ${nf(f.saldo)} puntos.`
};

/** Aviso de algo que no se pudo hacer. "motivo" es el texto de traducirError(). */
export const FALLO = motivo => ({ tipo: 'error', titulo: 'No pudimos hacerlo', texto: motivo });
/** El dato se guardó, pero falló volver a pedir la lista. */
export const GUARDADO_SIN_LISTA = {
  titulo: 'Se guardó con éxito',
  texto: 'No pudimos actualizar la lista. Cierra «Mis datos» y vuelve a abrir para verla.'
};
