# La Cecilia Combustibles — versión React

Sitio de la estación de servicio y su panel de gestión, hechos con **React 18 + Vite** y **Supabase**
(base de datos, ingreso de usuarios y archivos). Se publica como sitio estático en **GitHub Pages**.

Qué incluye:

- **Sitio público** (`index.html`): catálogo con buscador y categorías, carrusel de promociones, carrito y pedido,
  comprobantes de pago, libro de quejas (llega en PDF por correo), ingreso / registro / recuperar contraseña,
  **La Cecilia Club** (puntos, canjes, vouchers con QR, ticket por foto) y **Mis datos** (celular, cumpleaños, vehículos, familia).
- **Panel de gestión** (`admin.html`): productos, promociones y vouchers (con fotos), pedidos, comprobantes, clientes,
  club (cargar consumos, validar vouchers, tickets, socios, control por persona, reglas), precios, reclamos, campañas,
  suscriptores y usuarios.

La versión original (HTML/JS) sigue intacta en la carpeta `PROYECTO` y funciona sin cambios.

## Requisitos
Node.js 18 o superior (recomendado 20).

## Uso en tu computadora
```bash
npm install
cp .env.example .env     # completa con tus datos de Supabase (vacío = modo demostración, sin base de datos)
npm run dev              # servidor local con recarga automática (sitio: /  ·  panel: /admin.html)
npm test                 # pruebas unitarias y de componentes (vitest)
npm run build            # genera dist/ con las dos páginas listo para publicar
npm run preview          # sirve dist/ para revisarlo antes de publicar
```
En Windows, en lugar de `cp` usa `copy .env.example .env`.

## Puesta en marcha de Supabase (una sola vez)
1. Crea el proyecto en <https://supabase.com> (región más cercana: São Paulo).
2. *SQL Editor* → pega y ejecuta **`supabase/schema.sql`** (instalación completa). Si tu base ya existía, ejecuta solo las migraciones
   que te falten, **en orden**: `02` … `20` (la 15 es la de seguridad: topes anti-spam; la 16 agrega marca y presentación, la 17, los logos de las marcas, la 18, la foto de perfil de los clientes, la 19, la foto de fondo de las secciones, y la 20, las compras: vouchers de carga, puntos por compras en la web y datos para transferir). Las del club, vendedor, clientes y fotos son necesarias para que el panel muestre todas sus secciones;
   si falta alguna, la pantalla lo avisa y dice cuál ejecutar.
3. Copia la **Project URL** y la clave **anon / publishable** (*Project Settings → API Keys*) en `.env`.
   ⚠️ Nunca uses la clave `service_role` ni la *secret* en el sitio.
4. *Authentication → URL Configuration*: en **Site URL** pon la dirección final del sitio (ver «Publicar») y en **Redirect URLs** agrega
   también `http://localhost:5173/**` para probar en tu computadora.
5. Crea el primer **super admin**: entra al sitio, toca *Ingresar → Crear cuenta*, confirma el correo y ejecuta:
   ```sql
   update public.profiles set rol = 'superadmin' where email = 'tu@correo.com';
   ```
   Desde `admin.html` → **Usuarios** asignas después los roles *Vendedor/a* y *Encargado/a*.
6. **Libro de quejas por correo:** despliega la Edge Function `supabase/functions/enviar-reclamo/index.ts`
   (*Edge Functions → Deploy a new function → Via Editor*), desactiva *Verify JWT* y carga los secrets `RESEND_API_KEY` y `MAIL_DESTINO`.

## Niveles de acceso
| Rol | Qué puede hacer |
|---|---|
| Visitante | Ver catálogo, promos y vouchers; libro de quejas; suscribirse |
| Cliente | + Pedidos, comprobantes, Mi Club y Mis datos |
| Vendedor/a | + Panel: ver pedidos y comprobantes, cargar consumos y validar vouchers del club, pedir cambios de precio |
| Encargado/a | + Cargar productos, promos y vouchers; ver reclamos y suscriptores; aprobar precios; tickets, socios, consumos y control del club |
| Super admin | + Modificar y borrar todo, reglas del club, usuarios y roles, cambios de precio directos |

Los permisos los aplica **la base de datos** (Row Level Security y funciones). Ocultar botones en la pantalla es solo comodidad:
aunque alguien manipule el navegador, la base rechaza la acción.

## Publicar en GitHub Pages
El archivo `.github/workflows/pages.yml` compila y publica solo, cada vez que subes cambios a la rama `main`
(antes corre las pruebas: si fallan, no se publica).

1. Crea un repositorio en GitHub y sube el contenido de esta carpeta (no subas `.env`: ya está en `.gitignore`).
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
3. *Settings → Secrets and variables → Actions → New repository secret*: crea `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Sube un cambio a `main` (o *Actions → Publicar en GitHub Pages → Run workflow*). Al terminar, el sitio queda en
   `https://TU-USUARIO.github.io/NOMBRE-DEL-REPO/` y el panel en `…/admin.html`.
5. Pon esa dirección en *Authentication → URL Configuration* de Supabase (Site URL y Redirect URLs).

`vite.config.js` usa `base: './'`, por lo que el sitio funciona en cualquier subcarpeta o dominio propio.

## Estructura
```
index.html, admin.html     las dos páginas de entrada
src/
  lib/          lógica pura (sin pantalla) con sus pruebas: utilidades, errores, club, perfil, catálogo, imágenes,
                precios, clientes, campañas, club (panel), permisos del panel
  hooks/        useFormulario (valores, errores y foco), useFotos (fotos de los clientes), useTema
  componentes/  Dialogo, Campo, Tooltip, Aviso, Iconos, Qr
  contextos/    Toast, Confirmar, Auth, Catalogo, Club, Perfil, Carrito, UI (sitio) y Panel (usuario y rol del panel)
  sitio/        pantallas del sitio público
  panel/        pantallas del panel de gestión (una vista por sección) y su menú lateral (MenuLateral.jsx)
supabase/       esquema, migraciones SQL y Edge Function
.github/workflows/pages.yml   publicación automática
```

## Cómo leer el código (para quien recién empieza)
Cada archivo empieza con un comentario que dice qué hace y cómo funciona, y cada función tiene su explicación.

**Por dónde empezar, en este orden:**
1. `src/main.jsx` → `src/sitio/App.jsx`: cómo arranca el sitio y en qué orden se arma la página.
2. `src/sitio/TarjetaProducto.jsx`: un componente corto, para ver cómo se muestran datos y se responde a un clic.
3. `src/contextos/Carrito.jsx`: cómo se comparten datos entre pantallas.
4. `src/hooks/useFormulario.js`, `src/componentes/Campo.jsx` y `src/sitio/DialogoNuevaClave.jsx`: cómo funcionan todos los formularios.
5. `src/lib/club.js` y `club.test.js`: lógica sin pantalla, con sus pruebas (las pruebas son ejemplos de uso).
6. `src/lib/menu.js` (grupos del menú del panel) → `src/panel/PanelApp.jsx` → `src/panel/VistaPedidos.jsx`: cómo está hecha cada sección del panel.

**Recorrido de un dato** (ejemplo, finalizar un pedido): el botón de `CarritoPanel.jsx` llama a `sb.rpc('crear_pedido')` → la función
`crear_pedido` de `supabase/schema.sql` revisa los datos, pone los precios y guarda → la pantalla muestra el número o, si algo falló,
el texto de `traducirError()`.

**Nombres cortos que se repiten:**

| Nombre | Significado |
|---|---|
| `sb` | cliente de Supabase (la conexión con la base de datos) |
| `f`, `f.v` | formulario (`useFormulario`) y sus valores |
| `F` | filtros elegidos en una lista |
| `p`, `c`, `v`, `u`, `m` | un producto o pedido, cliente o consumo, voucher o vehículo, usuario, familiar (el elemento de la lista que se recorre) |
| `e` | evento de la página (un clic, una tecla) o un error dentro de `catch` |
| `carga`, `d` | resultado de `useCarga` en el panel y sus datos |
| `confirmar`, `toast` | ventana "¿Estás seguro?" y aviso breve |

**Ideas de React que conviene conocer:**
- `useState`: un dato que, al cambiar, vuelve a dibujar la pantalla.
- `useEffect(función, [lista])`: código que corre después de dibujar, y otra vez solo si cambia algo de la lista.
- `useRef`: guarda un valor (o un elemento de la página) sin volver a dibujar.
- `useMemo` / `useCallback`: recuerdan un resultado o una función para no rehacerlos en cada dibujo.
- `{condición && <Algo />}`: muestra `<Algo />` solo si la condición se cumple.
- `a ?? b`: usa `b` solo si `a` no existe. `a?.b`: lee `b` sin fallar si `a` no existe.

**Indentación:** 2 espacios y renglones de hasta 100 caracteres. Las reglas están en `.prettierrc.json`; con la extensión *Prettier* de
VS Code, `Alt + Shift + F` ordena el archivo abierto.

## Pruebas
- `npm test`: pruebas unitarias y de componentes (vitest + Testing Library).
- Las pruebas de navegador real (Playwright) recorren el sitio y el panel con cada rol contra una base PostgreSQL con las mismas políticas de seguridad;
  cubren permisos reales, validaciones, celular a 360 px y ausencia de errores de consola.
- `seguridad/`: informe de la revisión de seguridad y los scripts de ataque (inyección SQL, acceso por rol, XSS, abuso). Solo para la base local de pruebas.

## Seguridad
- Solo la clave pública (anon / publishable) va en el navegador. Nunca la `service_role`.
- React escapa el texto por defecto: no se usa `dangerouslySetInnerHTML`.
- Los puntos del club los calcula siempre la base de datos; la pantalla solo los muestra.
