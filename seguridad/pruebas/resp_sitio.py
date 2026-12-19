# Prueba de vista responsive del sitio: encabezado, acceso a la cuenta, botón de WhatsApp y desborde horizontal.
import sys; sys.path.insert(0,'/home/claude/e2e')
from base import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
ANCHOS=[320,360,390,414,480,600,768,900,1024,1366]
JS_CAJA="""s=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e);
 return {x:r.x,y:r.y,w:r.width,h:r.height,r:r.right,b:r.bottom,vis:cs.display!=='none'&&cs.visibility!=='hidden'}}"""
def cruza(a,b): return a and b and not (a['r']<=b['x'] or b['r']<=a['x'] or a['b']<=b['y'] or b['b']<=a['y'])
with sync_playwright() as p:
    b=p.chromium.launch()
    for anual in ('visitante','cliente'):
        print(f'=== {anual.upper()}')
        for w in ANCHOS:
            ctx=contexto(b, viewport={'width':w,'height':760}, device_scale_factor=1); pg=ctx.new_page()
            pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(1200)
            if anual=='cliente':
                pg.click('#loginBtn'); pg.fill('#lg [name=e]','ana@x.com'); pg.fill('#lg [name=p]','Clave1234'); pg.click('#lgSubmit'); pg.wait_for_timeout(1800)
                try: pg.keyboard.press('Escape')
                except Exception: pass
                pg.wait_for_timeout(300)
            # 1) sin desborde horizontal
            sc=pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
            ok(f'{w}px: sin barra horizontal', sc[0]<=sc[1], sc)
            # 2) acceso a la cuenta visible y menú del sitio (desplegado arriba, botón ☰ al bajar)
            ing=pg.evaluate(JS_CAJA,'#loginBtn'); bur=pg.evaluate(JS_CAJA,'#burger'); car=pg.evaluate(JS_CAJA,'#cartBtn')
            dentro=lambda c: c and c['vis'] and c['x']>=0 and c['r']<=w+0.5 and c['w']>0
            ok(f'{w}px: el acceso a la cuenta está SIEMPRE visible en el encabezado', dentro(ing), f'login={ing}')
            ok(f'{w}px: el botón de cuenta tiene tamaño táctil (≥ 40 px)', ing and ing['w']>=40 and ing['h']>=40, ing)
            cab=pg.evaluate("(()=>{const r=document.querySelector('header .hd').getBoundingClientRect(); return [r.x,r.right]})()")
            ok(f'{w}px: el encabezado tiene margen lateral (el contenido no toca el borde)', (ing and ing['r']<=w-8) and (car and car['r']<=w-8) and (bur is None or not bur['vis'] or bur['x']>=8), f'login={ing} cart={car} burger={bur}')
            ok(f'{w}px: carrito visible y dentro de la pantalla', dentro(car), car)
            ok(f'{w}px: el menú se ve desplegado al entrar', dentro(pg.evaluate(JS_CAJA,'#menuLista')) and not pg.evaluate("document.querySelector('#menu').classList.contains('mini')"))
            pg.evaluate("window.scrollTo({top:700,behavior:'instant'})"); pg.wait_for_timeout(700)
            ok(f'{w}px: al bajar queda el botón ☰', dentro(pg.evaluate(JS_CAJA,'#burger')) and pg.evaluate("document.querySelector('#menu').classList.contains('mini')"))
            pg.click('#burger'); pg.wait_for_timeout(700)
            ok(f'{w}px: el botón ☰ despliega el menú con el libro de quejas', dentro(pg.evaluate(JS_CAJA,'#menu [data-libro]')))
            pg.keyboard.press('Escape'); pg.evaluate("window.scrollTo({top:0,behavior:'instant'})"); pg.wait_for_timeout(500)
            # 3) WhatsApp flotante: dentro de pantalla y sin tapar botones/campos
            wa=pg.evaluate(JS_CAJA,'a.wa')
            ok(f'{w}px: botón de WhatsApp dentro de la pantalla', wa and wa['x']>=0 and wa['r']<=w and wa['y']>=0 and wa['b']<=760, wa)
            pg.screenshot(path=f'/tmp/resp/{anual}_{w}_arriba.png')
            # 4) WhatsApp: no tapa controles al inicio ni al final; se corre al bajar y vuelve al subir
            JS_TAPA="""()=>{const wa=document.querySelector('a.wa').getBoundingClientRect(); const out=[];
              for(const e of document.querySelectorAll('button,a,input,select,textarea,[role=button]')){
                if(e.classList.contains('wa')) continue; const r=e.getBoundingClientRect(); const cs=getComputedStyle(e);
                if(r.width<4||r.height<4||cs.visibility==='hidden'||cs.display==='none'||r.bottom<0||r.top>innerHeight) continue;
                if(e.closest('[inert]')||e.closest('dialog:not([open])')||e.closest('[hidden]')) continue;
                const ix=Math.min(r.right,wa.right)-Math.max(r.left,wa.left), iy=Math.min(r.bottom,wa.bottom)-Math.max(r.top,wa.top);
                if(ix>6&&iy>6) out.push((e.id?'#'+e.id:e.tagName.toLowerCase())+' «'+(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,28)+'»'); }
              return out}"""
            alto=pg.evaluate("document.documentElement.scrollHeight")
            pg.evaluate("scrollTo(0,0)"); pg.wait_for_timeout(250)
            ok(f'{w}px: arriba de todo, WhatsApp visible y sin tapar controles', 'fuera' not in (pg.get_attribute('a.wa','class') or '') and not pg.evaluate(JS_TAPA), pg.evaluate(JS_TAPA))
            for y in range(0,alto-760,320):
                pg.mouse.wheel(0,320); pg.wait_for_timeout(120)
            pg.wait_for_timeout(300)
            alfinal=pg.evaluate("innerHeight+scrollY>=document.documentElement.scrollHeight-120")
            if w<=900:
                pg.mouse.wheel(0,-600); pg.wait_for_timeout(300); pg.mouse.wheel(0,200); pg.wait_for_timeout(300)
                pg.evaluate("scrollTo(0,1400)"); pg.wait_for_timeout(100); pg.mouse.wheel(0,400); pg.wait_for_timeout(400)
                ok(f'{w}px: al bajar por la página, WhatsApp se corre y no tapa nada', 'fuera' in (pg.get_attribute('a.wa','class') or ''))
                pg.mouse.wheel(0,-400); pg.wait_for_timeout(400)
                ok(f'{w}px: al subir, WhatsApp vuelve', 'fuera' not in (pg.get_attribute('a.wa','class') or ''))
            pg.evaluate("scrollTo(0,document.documentElement.scrollHeight)"); pg.wait_for_timeout(400)
            pg.mouse.wheel(0,40); pg.wait_for_timeout(300)
            ok(f'{w}px: al final de la página WhatsApp está visible y no tapa enlaces del pie', 'fuera' not in (pg.get_attribute('a.wa','class') or '') and not pg.evaluate(JS_TAPA), pg.evaluate(JS_TAPA))
            pg.screenshot(path=f'/tmp/resp/{anual}_{w}_final.png')
            ctx.close()
    b.close()
print('\nRESULTADO: %d de %d OK'%(sum(R),len(R)))
