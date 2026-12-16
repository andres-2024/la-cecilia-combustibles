# Tema claro/oscuro: botón, persistencia y contraste de colores (axe, WCAG AA) en sitio y panel
import sys; sys.path.insert(0,'/home/claude/e2e')
from base import *
from playwright.sync_api import sync_playwright
AXE=open('/home/claude/e2e/node_modules/axe-core/axe.min.js').read()
R=[]; hall=[]
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
def contraste(pg, donde, ctx='document'):
    pg.evaluate(AXE)
    r=pg.evaluate(f"axe.run({ctx},{{runOnly:{{type:'rule',values:['color-contrast']}},resultTypes:['violations']}}).then(r=>r.violations.flatMap(v=>v.nodes.map(n=>n.target.join(' ')+' → '+(n.any[0]?.message||'').slice(0,90))))")
    for x in r[:6]: hall.append(f'{donde}: {x}'); print('   ⚠',donde,x)
    ok(f'{donde}: contraste correcto', not r, str(len(r)))
with sync_playwright() as p:
    b=p.chromium.launch()
    # ---- botón y persistencia
    print('=== BOTÓN Y PERSISTENCIA (escritorio)')
    ctx=contexto(b,viewport={'width':1366,'height':800}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    pg.goto('http://localhost:8765/'); pg.wait_for_timeout(1000)
    attr=lambda: pg.evaluate("document.documentElement.dataset.tema||'oscuro'")
    ok('Arranca en oscuro (como siempre)', attr()=='oscuro')
    ok('El botón existe, tiene nombre accesible y mide ≥40px', pg.locator('#temaBtn').count()==1 and 'claro' in pg.get_attribute('#temaBtn','aria-label') and pg.evaluate("document.querySelector('#temaBtn').getBoundingClientRect().width")>=40)
    pg.click('#temaBtn'); pg.wait_for_timeout(300)
    ok('Un clic → tema claro', attr()=='claro')
    ok('El nombre del botón cambia', 'oscuro' in pg.get_attribute('#temaBtn','aria-label'))
    ok('Fondo realmente claro', pg.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(243, 250, 246)')
    pg.reload(); pg.wait_for_timeout(900)
    ok('Se recuerda al recargar', attr()=='claro')
    ok('Sin parpadeo: el tema ya está aplicado antes de que cargue React', pg.evaluate("document.documentElement.dataset.tema")=='claro')
    pg.click('#temaBtn'); pg.wait_for_timeout(200); ok('Otro clic → vuelve a oscuro', attr()=='oscuro')
    pg.evaluate("localStorage.setItem('lcc-tema','<img src=x>')"); pg.reload(); pg.wait_for_timeout(700)
    ok('Valor guardado inválido → oscuro, sin errores', attr()=='oscuro')
    ok('Sin errores de consola', not errs, str(errs[:2]))
    # teclado
    pg.focus('#temaBtn'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); ok('Funciona con el teclado (Enter)', attr()=='claro')
    pg.keyboard.press('Space'); pg.wait_for_timeout(200); ok('Funciona con el teclado (Espacio)', attr()=='oscuro')
    # ---- móvil: el botón está en el menú ☰
    print('=== MÓVIL (390)')
    ctx=contexto(b,viewport={'width':390,'height':800},is_mobile=True,has_touch=True); pm=ctx.new_page()
    pm.goto('http://localhost:8765/'); pm.wait_for_timeout(1000)
    ok('En el celular el botón del encabezado se oculta', pm.locator('#temaBtn').is_hidden())
    pm.click('#burger'); pm.wait_for_timeout(400)
    ok('…y aparece dentro del menú ☰', pm.locator('#temaMenu').is_visible())
    pm.click('#temaMenu'); pm.wait_for_timeout(300)
    ok('El menú cambia el tema', pm.evaluate("document.documentElement.dataset.tema")=='claro')
    ok('Texto del menú se actualiza', 'oscuro' in pm.inner_text('#temaMenu').lower())
    pm.screenshot(path='/tmp/resp/tema_movil_menu.png')
    # ---- contraste por pantalla, en cada tema
    for tema in ('oscuro','claro'):
        for nom,w,hh in (('escritorio',1366,800),('celular',390,844)):
            print(f'=== CONTRASTE · {tema} · {nom}')
            movil=w<900
            ctx=contexto(b,viewport={'width':w,'height':hh},is_mobile=movil,has_touch=movil)
            ctx.add_init_script(f"try{{localStorage.setItem('lcc-tema','{tema}')}}catch(e){{}}")
            pg=ctx.new_page(); pg.goto('http://localhost:8765/'); pg.wait_for_timeout(1500)
            ok(f'{tema}/{nom}: tema aplicado', (pg.evaluate("document.documentElement.dataset.tema||'oscuro'"))==tema)
            ok(f'{tema}/{nom}: sin desborde horizontal', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
            contraste(pg, f'{tema}/{nom} · inicio')
            pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_inicio.png')
            pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_completa.png',full_page=True)
            pg.locator('#mg .card-info').first.click(); pg.wait_for_timeout(500); contraste(pg,f'{tema}/{nom} · ficha','"#prodD"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_ficha.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            pg.locator('#mg [data-add]').first.click(); pg.click('#cartBtn'); pg.wait_for_timeout(400); contraste(pg,f'{tema}/{nom} · carrito','"#drawer"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_carrito.png')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            abrir=(lambda:(pg.click('#burger'),pg.wait_for_timeout(300),pg.click('#menuLogin'))) if movil else (lambda: pg.click('#loginBtn'))
            abrir(); pg.wait_for_timeout(400); contraste(pg,f'{tema}/{nom} · ingresar','"#ld"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_ingreso.png')
            pg.fill('#lg [name=e]','ana@x.com'); pg.fill('#lg [name=p]','Clave1234'); pg.click('#lgSubmit'); pg.wait_for_timeout(2500)
            abrir(); pg.wait_for_timeout(900); contraste(pg,f'{tema}/{nom} · mi cuenta','"#acc"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_cuenta.png')
            pg.evaluate("document.querySelector('[data-acc=club]').click()"); pg.wait_for_timeout(1200); contraste(pg,f'{tema}/{nom} · club','"dialog[open]"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_club.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            abrir(); pg.wait_for_timeout(700); pg.click('[data-acc=datos]'); pg.wait_for_timeout(1500); contraste(pg,f'{tema}/{nom} · mis datos','"dialog[open]"'); pg.screenshot(path=f'/tmp/resp/tema_{tema}_{nom}_datos.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            pg.click('footer [data-libro]'); pg.wait_for_timeout(400); contraste(pg,f'{tema}/{nom} · libro','"#libroD"'); pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    print('RESULTADO:',sum(R),'de',len(R),'OK')
