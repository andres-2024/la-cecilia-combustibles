# Informe de revisión de seguridad — La Cecilia Combustibles
Fecha: 8 de diciembre de 2026 · Alcance: base de datos (RLS y funciones), API, front-end React (sitio y panel), dependencias, Edge Function.
Método: revisión del código + ataques reales contra una **copia local** de la base (nunca contra la producción).

## 1. Resultado en una línea
**3 hallazgos reales (todos de severidad media/baja), los 3 corregidos y verificados. 0 vulnerabilidades críticas.**
Las protecciones centrales (políticas de acceso por fila, permisos por rol, validaciones del servidor) resistieron todos los ataques.

## 2. Qué se probó y cómo
| Prueba | Qué hace | Resultado |
|---|---|---|
| `seg_api.py` | 128 ataques por rol (visitante, cliente, vendedor, encargado): leer datos ajenos, subirse el rol, falsificar precios/puntos/vouchers, usar funciones del personal, tokens falsificados/vencidos | **128 de 128 bloqueados** |
| `seg_sqli.py` | 3.816 peticiones hostiles (`' OR 1=1--`, `'; DROP TABLE…`, `UNION SELECT`, `pg_sleep`, 5.000 caracteres, emojis, NUL, `$$`…) a las 45 funciones, con 4 roles, y a los filtros de la API | **0 inyecciones.** La base quedó idéntica; sin retardos de `pg_sleep` |
| `seg_xss.py` | Siembra HTML/JS hostil en nombres, productos, promos, reclamos, pedidos, tickets… y recorre sitio, cuenta del cliente y las 12 pestañas del panel | **30 de 30**: nada se ejecuta, todo se muestra como texto |
| Análisis estático | Búsqueda de `dangerouslySetInnerHTML`, `innerHTML`, `eval`, enlaces `javascript:`, `target=_blank` sin `noopener` | **Ninguno** |
| `npm audit` | Dependencias que viajan al navegador | **0 vulnerabilidades** (las 6 que aparecen son solo de herramientas de prueba: vitest/tinypool, no se publican) |
| `seg_abuso.py` | Regresión de las correcciones | **13 de 13** |

## 3. Hallazgos y correcciones
| # | Severidad | Hallazgo (verificado) | Corrección |
|---|---|---|---|
| 1 | Media | **Libro de quejas inundable.** El límite "3 por hora" era por teléfono/correo: cambiando el teléfono, 40 de 40 mensajes entraron (y cada uno dispara un correo). | Tope global: 30/hora y 150/día. Los 3/hora por persona siguen. |
| 2 | Media | **Suscriptores sin límites.** Aceptó un correo de 100 KB y 200 altas seguidas. | Largo máximo 254 y tope global 60/hora y 300/día. |
| 3 | Baja | **Inyección de fórmulas en los CSV del panel.** Un cliente que ponga `=HYPERLINK(...)` en su nombre ejecutaría una fórmula al abrir el CSV en Excel. | Los textos que empiezan con `= + - @` (o tab/retorno) se guardan con comilla simple; teléfonos y números no se tocan. 20 tests nuevos. |
| 4 | Informativa | Funciones internas de triggers visibles como llamables desde la API (no explotable, solo ruido). | `revoke execute` (migración 15). Los triggers siguen funcionando. |

Archivos: `supabase/15_seguridad.sql` (también incluido en `schema.sql`) y `src/lib/panel.js`.
Regresión tras los cambios: 333 tests unitarios y todas las suites de navegador en verde.

## 4. Lo que se confirmó que está bien
- **Políticas de acceso (RLS):** todas las tablas privadas tienen RLS; el visitante no lee ni escribe nada privado; el cliente solo ve lo suyo (incluso con filtros `or=` y embebidos `select=*,profiles(*)`).
- **Escalada de privilegios:** nadie puede cambiarse el rol (ni por PATCH, ni por INSERT, ni por metadatos al registrarse).
- **Lógica de negocio en el servidor:** el precio del pedido lo pone la base (ignora el que manda el navegador); cantidades negativas, productos inexistentes, montos negativos, fechas futuras y DNI repetidos se rechazan; un ticket del cliente queda *pendiente* hasta que el personal lo aprueba.
- **IDOR:** pasar el ID de otro usuario a una función no sirve; los comprobantes y tickets no pueden apuntar al archivo de otro.
- **Tokens:** firmados con otra clave, `alg=none`, vacíos o vencidos → rechazados.
- **Sin secretos en el navegador:** solo la clave pública (publishable), diseñada para ser pública.

## 5. Pendientes que dependen de Supabase / decisiones tuyas (no se pueden probar desde acá)
**Confirmación de correo y límite de intentos de ingreso** se configuran en el panel de Supabase, no en el código. Lista para revisar:
1. *Authentication → Providers → Email*: **Confirm email = activado** (si está apagado, cualquiera se registra con un correo ajeno).
2. *Authentication → Rate Limits*: revisar intentos de ingreso/registro por hora y por IP (los valores por defecto son razonables; no los subas).
3. *Authentication → Sign In / Providers → Password*: largo mínimo 8 o más y **"Prevent use of leaked passwords"** (disponible según el plan).
4. *Authentication → URL Configuration*: Site URL y Redirect URLs con `https://andres-2024.github.io/la-cecilia-combustibles/` y `/**`.
5. *Authentication → Attack Protection*: activar **CAPTCHA** (Turnstile o hCaptcha). Sería la defensa de fondo contra bots en registro, login y libro de quejas (requiere agregar el widget en el front-end: puede ser la próxima mejora).
6. *Project Settings → API*: confirmar que la `service_role` no esté en ningún archivo ni en GitHub (hoy solo hay publishable key).
7. Recomendado a futuro: política de contenido (CSP) en el sitio. No se activó ahora porque puede bloquear fuentes/imágenes si no se prueba en producción.

## 6. Cómo repetir las pruebas
`seguridad/pruebas/` (necesitan la base local de pruebas; **no apuntarlas a producción**). Orden: `reset.sh` → `seg_api.py` → `seg_sqli.py` → `seg_xss.py` → `seg_abuso.py`.

## 7. Limitaciones honestas
Las pruebas corrieron sobre una copia local que emula Supabase (Postgres + PostgREST reales, pero Auth/Storage emulados): las políticas y funciones son las reales; la configuración propia del servicio (punto 5) hay que revisarla en el panel. No es una auditoría profesional ni un pentest de la infraestructura de Supabase/GitHub.
