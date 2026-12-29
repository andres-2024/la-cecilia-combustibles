// Íconos SVG en línea: toman el color del texto (currentColor).
/**
 * Base de los íconos: define el tamaño y el trazo. Cada ícono solo agrega sus dibujos (<path>,
 * <circle>…).
 */
export function Icono({ children, tam = 18, grosor = 2, className, ...resto }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={tam}
      height={tam}
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...resto}
    >
      {children}
    </svg>
  );
}

/** Íconos de uso general. */
export const IconoOjo = () => (
  <Icono>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </Icono>
);
export const IconoOjoNo = () => (
  <Icono>
    <path d="M3 3l18 18" />
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </Icono>
);
export const IconoInfo = () => (
  <Icono>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <path d="M12 7.5h.01" />
  </Icono>
);
export const IconoCarrito = () => (
  <Icono className="cart-ic">
    <circle cx="9" cy="20" r="1.5" />
    <circle cx="18" cy="20" r="1.5" />
    <path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.6a1.5 1.5 0 0 0 1.5-1.2L21 8H6" />
  </Icono>
);
// Íconos grandes de "Mi cuenta"
const G = { tam: 26, grosor: 1.8 };
export const IconoEstrella = () => (
  <Icono {...G}>
    <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" />
  </Icono>
);
export const IconoUsuario = () => (
  <Icono {...G}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Icono>
);
export const IconoCamara = () => (
  <Icono {...G}>
    <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13" r="4" />
  </Icono>
);
export const IconoSubir = () => (
  <Icono {...G}>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
    <path d="M14 3v6h6" />
    <path d="M12 18v-6" />
    <path d="m9 15 3-3 3 3" />
  </Icono>
);
export const IconoLista = () => (
  <Icono {...G}>
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
    <path d="m9 14 2 2 4-4" />
  </Icono>
);
export const IconoTicket = () => (
  <Icono {...G}>
    <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4Z" />
    <path d="M13 6v12" strokeDasharray="2 2" />
  </Icono>
);
export const IconoPanel = () => (
  <Icono {...G}>
    <rect x="3" y="3" width="7" height="9" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="12" width="7" height="9" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
  </Icono>
);
export const IconoSalir = () => (
  <Icono {...G}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="m16 17 5-5-5-5" />
    <path d="M21 12H9" />
  </Icono>
);
export const IconoWhatsApp = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
    <path
      fill="currentColor"
      d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z"
    />
  </svg>
);
/** Acciones sobre un registro. */
export const IconoEditar = () => (
  <Icono>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Icono>
);
export const IconoBorrar = () => (
  <Icono>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
  </Icono>
);

// Íconos del panel de gestión
export const IconoDescargar = () => (
  <Icono>
    <path d="M12 3v12" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 21h14" />
  </Icono>
);
export const IconoEnviar = () => (
  <Icono>
    <path d="m22 2-7 20-4-9-9-4Z" />
    <path d="M22 2 11 13" />
  </Icono>
);
export const IconoFicha = () => (
  <Icono>
    <rect x="4" y="3" width="16" height="18" rx="2" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </Icono>
);
export const IconoChat = () => (
  <Icono>
    <path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3Z" />
    <path d="M9 9.5c.3 1.7 1.8 3.7 4 4.6l1.2-1.2 2 .9c-.2 1-1 1.7-2 1.7C10.6 15.5 8 12.3 8 10c0-1 .7-1.8 1.7-2l.9 2Z" />
  </Icono>
);
export const IconoAprobar = () => (
  <Icono>
    <path d="M20 6 9 17l-5-5" />
  </Icono>
);
export const IconoRechazar = () => (
  <Icono>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Icono>
);
export const IconoCopiar = () => (
  <Icono>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </Icono>
);
export const IconoCorreo = () => (
  <Icono>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </Icono>
);
export const IconoSumar = () => (
  <Icono>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icono>
);

// Menú del sitio
export const IconoTienda = () => (
  <Icono {...G}>
    <path d="M4 10v10h16V10" />
    <path d="M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" />
    <path d="M10 20v-5h4v5" />
  </Icono>
);
export const IconoSurtidor = () => (
  <Icono {...G}>
    <path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" />
    <path d="M3 21h12M7 7h4v4H7z" />
    <path d="M14 13h2a2 2 0 0 1 2 2v2a1.5 1.5 0 0 0 3 0V9l-3-3" />
  </Icono>
);
export const IconoPersonas = () => (
  <Icono {...G}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6" />
  </Icono>
);
export const IconoLibro = () => (
  <Icono {...G}>
    <path d="M5 4a2 2 0 0 1 2-2h12v16H7a2 2 0 0 0-2 2Z" />
    <path d="M5 20a2 2 0 0 0 2 2h12v-4" />
    <path d="M12 6v4M12 13.5h.01" />
  </Icono>
);

// Botones de la cabecera del panel
export const IconoCasa = () => (
  <Icono tam={22}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v10h4.5v-6h4v6h4.5V10" />
  </Icono>
);
export const IconoEquis = () => (
  <Icono className="equis" tam={26} grosor={3.2}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icono>
);

// Menú lateral del panel (el tamaño lo pone el CSS del menú)
export const IconoInicio = () => (
  <Icono {...G}>
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v10h4.5v-6h4v6h4.5V10" />
  </Icono>
);
export const IconoMostrador = () => (
  <Icono {...G}>
    <path d="M4 10h16l-1 10H5Z" />
    <path d="M8 10V5h8v5M10 7h4M9 14h6" />
  </Icono>
);
export const IconoPaquete = () => (
  <Icono {...G}>
    <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" />
    <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
  </Icono>
);
export const IconoMundo = () => (
  <Icono {...G}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </Icono>
);
export const IconoAjustes = () => (
  <Icono {...G}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
  </Icono>
);
export const IconoFlecha = () => (
  <Icono>
    <path d="m9 6 6 6-6 6" />
  </Icono>
);
export const IconoMenu = () => (
  <Icono tam={22}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Icono>
);
export const IconoAchicar = () => (
  <Icono>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M9 4v16M16 10l-2 2 2 2" />
  </Icono>
);
export const IconoLupa = () => (
  <Icono>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </Icono>
);
