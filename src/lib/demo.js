// Datos de ejemplo para el modo demo (sin Supabase configurado).
export const DEMO = {
  productos: [
    { id: 1, seccion: 'mercado', categoria: 'Hielos', nombre: 'Hielo en cubos 2 kg', descripcion: 'Bolsa sellada, ideal para el mate o la heladera.', precio: 1800, emoji: '🧊' },
    { id: 2, seccion: 'mercado', categoria: 'Hielos', nombre: 'Hielo en cubos 5 kg', descripcion: 'Formato familiar para reuniones.', precio: 3900, emoji: '🧊' },
    { id: 3, seccion: 'mercado', categoria: 'Bebidas', nombre: 'Gaseosa cola 2,25 L', descripcion: 'Bien fría, lista para llevar.', precio: 2600, emoji: '🥤' },
    { id: 4, seccion: 'mercado', categoria: 'Bebidas', nombre: 'Agua mineral 1,5 L', descripcion: 'Sin gas, botella retornable.', precio: 1100, emoji: '💧' },
    { id: 5, seccion: 'mercado', categoria: 'Bebidas', nombre: 'Energizante 473 ml', descripcion: 'Para el viaje largo.', precio: 2400, emoji: '⚡' },
    { id: 6, seccion: 'mercado', categoria: 'Bebidas', nombre: 'Cerveza lata 473 ml', descripcion: 'Para retirar en el local.', precio: 1900, emoji: '🍺' },
    { id: 7, seccion: 'playa', categoria: 'Lubricantes', nombre: 'Aceite 10W-40 1 L', descripcion: 'Semisintético para nafteros.', precio: 9800, emoji: '🛢️' },
    { id: 8, seccion: 'playa', categoria: 'Lubricantes', nombre: 'Aceite 5W-30 sintético 4 L', descripcion: 'Protección de largo plazo.', precio: 42000, emoji: '🛢️' },
    { id: 9, seccion: 'playa', categoria: 'Lubricantes', nombre: 'Refrigerante 1 L', descripcion: 'Listo para usar.', precio: 4500, emoji: '🧴' },
    { id: 10, seccion: 'playa', categoria: 'Combustibles', nombre: 'Voucher carga $20.000', descripcion: 'Úsalo en cualquier surtidor.', precio: 18000, emoji: '⛽' },
    { id: 11, seccion: 'playa', categoria: 'Combustibles', nombre: 'Voucher carga $50.000', descripcion: 'Ahorra 10% en tu carga.', precio: 45000, emoji: '⛽' }
  ],
  promociones: [
    { titulo: 'Súmate a La Cecilia Club', descripcion: 'Te regalamos 10 puntos por sumarte. Acumula en cada carga y canjéalos por descuentos.', emoji: '⭐', color: '#14532d', enlace: '#club', boton: 'Quiero sumarme' },
    { titulo: '20% en tu primera carga', descripcion: 'Súmate a La Cecilia Club y recibe tu voucher al instante en tu cuenta.', emoji: '⛽', color: '#065f46', enlace: '#club', boton: 'Quiero mi voucher' },
    { titulo: 'Hielo 5 kg + gaseosa', descripcion: 'Combo para el fin de semana.', emoji: '🧊', color: '#0f3d4a' },
    { titulo: 'Cambio de aceite', descripcion: 'Lubricantes seleccionados con precio especial.', emoji: '🛢️', color: '#14532d' },
    { titulo: 'Bebidas bien frías', descripcion: 'Retíralas en el mini-mercado.', emoji: '🥤', color: '#1e3a2f' }
  ],
  vouchers: [
    { nombre: 'Voucher Clásico', porcentaje: 10, descripcion: 'Para tu carga semanal. Válido 30 días.' },
    { nombre: 'Voucher Viajero', porcentaje: 15, descripcion: 'Ideal para rutas largas. Válido 60 días.' },
    { nombre: 'Primera carga', porcentaje: 20, descripcion: 'Solo al registrarte por primera vez.' }
  ]
};

// Reglas del club de ejemplo para el modo demo.
export const CLUB_DEMO = {
  cfg: { puntos_bienvenida: 10, meses_vencimiento: 6, dias_voucher: 15, dias_ticket: 30, voucher_bienvenida_pct: 20, dias_voucher_bienvenida: 30 },
  productos: [
    { codigo: 'super', nombre: 'Nafta Súper', seccion: 'playa', puntos_por_mil: 1 },
    { codigo: 'gasoil500', nombre: 'Gasoil 500', seccion: 'playa', puntos_por_mil: 1 },
    { codigo: 'eurodiesel', nombre: 'Euro Diesel', seccion: 'playa', puntos_por_mil: 2 },
    { codigo: 'premium', nombre: 'Nafta Premium', seccion: 'playa', puntos_por_mil: 2 },
    { codigo: 'minimercado', nombre: 'Compras en Mini-Mercado', seccion: 'mercado', puntos_por_mil: 1 }
  ],
  canjes: [
    { id: 1, nombre: 'Voucher 5% de descuento', puntos: 500, porcentaje: 5, condicion: 'Válido para pagos en efectivo.' },
    { id: 2, nombre: 'Voucher 10% de descuento', puntos: 1000, porcentaje: 10, condicion: 'Válido para pagos en efectivo.' }
  ]
};
