import sys; sys.path.insert(0,'/home/claude/e2e')
from base import *
from playwright.sync_api import sync_playwright
AXE=open('/home/claude/e2e/node_modules/axe-core/axe.min.js').read()
R=[]
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=contexto(b,viewport={'width':1366,'height':800}); ctx.add_init_script("try{localStorage.setItem('lcc-tema','claro')}catch(e){}")
    pg=ctx.new_page(); pg.goto('http://localhost:8765/admin.html'); pg.wait_for_timeout(800); login_panel(pg,'adm@x.com'); pg.wait_for_timeout(1800)
    ok('El panel respeta el tema guardado', pg.evaluate("document.documentElement.dataset.tema")=='claro')
    ok('El panel tiene su botón de tema', pg.locator('#temaBtn').is_visible())
    tabs=pg.eval_on_selector_all('#tabs [data-tab]','e=>e.map(x=>x.dataset.tab)')
    pg.evaluate(AXE)
    for t in tabs:
        pg.click(f'#tabs [data-tab={t}]'); pg.wait_for_timeout(700)
        r=pg.evaluate("axe.run(document,{runOnly:{type:'rule',values:['color-contrast']},resultTypes:['violations']}).then(r=>r.violations.flatMap(v=>v.nodes.map(n=>n.target.join(' ')+' → '+(n.any[0]?.message||'').slice(0,80))))")
        ok(f'Panel claro · {t}: contraste correcto', not r, str(r[:3]))
        if t in ('pedidos','precios'): pg.screenshot(path=f'/tmp/resp/panel_claro_{t}.png')
    pg.click('#temaBtn'); pg.wait_for_timeout(200); ok('El botón del panel pasa a oscuro', pg.evaluate("document.documentElement.dataset.tema")==None)
    # estado "clic": verde oscuro
    pg2=contexto(b,viewport={'width':1366,'height':800}).new_page(); pg2.goto('http://localhost:8765/'); pg2.wait_for_timeout(1200)
    pg2.click('#temaBtn'); pg2.wait_for_timeout(300)
    ch=pg2.locator('.chip').nth(1); box=ch.bounding_box(); pg2.mouse.move(box['x']+10,box['y']+10); pg2.mouse.down(); pg2.wait_for_timeout(300)
    bg=pg2.evaluate("(e=>getComputedStyle(e).backgroundColor)(document.querySelectorAll('.chip')[1])")
    ok('Al presionar un botón queda verde oscuro', bg=='rgb(6, 95, 70)', bg)
    pg2.screenshot(path='/tmp/resp/tema_clic.png',clip={'x':80,'y':740,'width':400,'height':60}); pg2.mouse.up(); pg2.wait_for_timeout(300)
    ok('Al soltar, el filtro elegido queda verde oscuro', pg2.evaluate("(e=>getComputedStyle(e).backgroundColor)(document.querySelector('.chip[aria-pressed=true]'))")=='rgb(6, 95, 70)')
    print('RESULTADO:',sum(R),'de',len(R),'OK')
