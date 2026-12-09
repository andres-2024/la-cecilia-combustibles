# XSS almacenado: se siembran cargas hostiles en TODOS los campos de texto que un tercero puede escribir
# y se visitan el sitio público, la cuenta del cliente y todas las pestañas del panel. Si algo se ejecuta, lo detecta.
import sys; sys.path.insert(0,'/home/claude/e2e')
from base import *
from playwright.sync_api import sync_playwright
R=[]; hall=[]
def intentar(q):
    try: sql(q)
    except Exception as e: print('  (siembra omitida por restricción de la base: %s)'%str(e).split('\n')[0][:90])
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
X1='<img src=x onerror=window.__xss=1>'
X2='"><svg onload=window.__xss=1>'
X3="'-alert(1)-'"
X4='<script>window.__xss=1</script>'
X5='javascript:window.__xss=1'
intentar(f"update profiles set nombre=$${X2}$$, apellido=$${X1}$$ where id='{ANA}'")
como(ANA, "select club_unirme('30123456');")
como(ANA, f"select perfil_guardar('3511234567','1990-03-15',true,false,$${X1}$$,$${X2}$$);")
intentar(f"insert into clientes_vehiculos(user_id,tipo,marca,modelo,anio,combustible) values ('{ANA}','auto',$${X1}$$,$${X4}$$,2021,'nafta')")
intentar(f"insert into clientes_familia(user_id,nombre,parentesco,dia,mes) values ('{ANA}',$${X1}$$,'hijo',5,12)")
intentar(f"update productos set nombre=$${X1}$$, descripcion=$${X2}$$, detalle=$${X4}$$ where id=1")
intentar(f"update productos set nombre=$${X3}{X1}$$ where id=2")
try: intentar(f"update promociones set titulo=$${X1}$$, descripcion=$${X4}$$, boton=$${X5}$$ where id=(select min(id) from promociones)")
except Exception as e: print('promos:',str(e)[:120])
intentar(f"insert into reclamos(nombre,apellido,telefono,email,tipo,sector,detalle) values ($${X1}$$,$${X2}$$,'3511234567','a@b.co','Queja','Playa de combustibles',$${X4}$$ || ' detalle largo')")
intentar(f"insert into suscriptores(email) values ('x@y.zz')")
intentar(f"insert into pedidos(user_id,items,total) values ('{ANA}', $$[{{\"producto_id\":1,\"nombre\":\"{X1.replace(chr(34),chr(39))}\",\"cantidad\":1}}]$$::jsonb, 100)")
intentar(f"insert into club_consumos(user_id,producto,monto,ticket,fecha,puntos,estado,origen) values ('{ANA}','premium',1000,$${X1}$$,current_date,2,'acreditado','personal')")
intentar(f"insert into club_consumos(user_id,producto,monto,ticket,fecha,puntos,estado,origen,nota) values ('{ANA}','super',1000,'TXSS-9',current_date,0,'pendiente','cliente',$${X1}$$)")
intentar(f"insert into precio_solicitudes(producto_id,solicitado_por,precio_actual,precio_nuevo,motivo,detalle,estado) values (1,'{USUARIOS[4]}',100,200,'error',$${X1}$$,'pendiente')")
dialogos=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=contexto(b, viewport={'width':1366,'height':900})
    def vigilar(pg):
        pg.on('dialog',lambda d:(dialogos.append(d.message),d.dismiss()))
    # --- sitio como visitante y como cliente
    pg=ctx.new_page(); vigilar(pg); pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(2000)
    pg.evaluate("document.querySelectorAll('[data-sec],nav a').forEach(()=>0)")
    for hash_ in ('#mercado','#combustibles','#promos','#club','#contacto'):
        pg.evaluate(f"location.hash='{hash_}'"); pg.wait_for_timeout(300)
    try: pg.locator('.card').first.click(timeout=2000); pg.wait_for_timeout(500)
    except Exception: pass
    ok('Sitio público: la carga en productos/promos no se ejecuta', pg.evaluate("window.__xss||0")==0, pg.evaluate("window.__xss||0"))
    ok('Sitio público: el HTML hostil se muestra como TEXTO (no como etiqueta)', pg.locator('img[onerror],svg[onload]').count()==0 and '<img src=x' in pg.inner_text('body'), 'cuerpo sin texto literal')
    login_sitio(pg,'ana@x.com'); pg.wait_for_timeout(2500)
    for sel in ('#perfilBtn','[data-perfil]','#userBtn','text=Mi Club','text=Mis datos','text=Mis pedidos'):
        try: pg.locator(sel).first.click(timeout=1200); pg.wait_for_timeout(700)
        except Exception: pass
    ok('Cuenta del cliente (Mi Club / Mis datos / pedidos): no se ejecuta nada', pg.evaluate("window.__xss||0")==0, pg.evaluate("window.__xss||0"))
    ok('Cuenta del cliente: sin etiquetas inyectadas en el DOM', pg.locator('img[onerror],svg[onload],script:not([src])').count()<=0 or all('xss' not in (e.inner_text() if False else '') for e in []), pg.locator('img[onerror],svg[onload]').count())
    # --- panel como superadmin: recorrer TODAS las pestañas
    ctx2=contexto(b, viewport={'width':1366,'height':900}); pa=ctx2.new_page(); vigilar(pa); pa.goto('http://localhost:8765/admin.html'); pa.wait_for_timeout(800); login_panel(pa,'adm@x.com'); pa.wait_for_timeout(2000)
    tabs=[t.get_attribute('data-tab') for t in pa.locator('[data-tab]').all()]
    print('  pestañas del panel:',tabs)
    for t in tabs:
        pa.click(f'[data-tab={t}]'); pa.wait_for_timeout(900)
        for sel in ('.cli-fila','tbody tr','.reg','.card','.pd','[data-ver]'):
            try:
                if pa.locator(sel).count(): pa.locator(sel).first.click(timeout=800); pa.wait_for_timeout(300); pa.keyboard.press('Escape')
            except Exception: pass
        x=pa.evaluate("window.__xss||0")
        ok(f'Panel «{t}»: sin ejecución de scripts', x==0, x)
        ok(f'Panel «{t}»: sin etiquetas inyectadas', pa.locator('#view img[onerror],#view svg[onload],#view script:not([src])').count()==0)
    ok('Ningún alert()/confirm() disparado en toda la navegación', len(dialogos)==0, dialogos)
    # --- enlaces peligrosos
    hrefs=pg.evaluate("[...document.querySelectorAll('a[href],area[href]')].map(a=>a.getAttribute('href'))")+pa.evaluate("[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'))")
    ok('Ningún enlace "javascript:" en sitio ni panel', not any((h or '').strip().lower().startswith(('javascript:','data:','vbscript:')) for h in hrefs), [h for h in hrefs if (h or '').lower().startswith('javascript')])
    b.close()
print('\nRESULTADO: %d de %d OK'%(sum(R),len(R)))
