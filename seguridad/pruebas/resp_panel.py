import sys; sys.path.insert(0,'/home/claude/e2e')
from base import *
from playwright.sync_api import sync_playwright
R=[]
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (320,360,390,480,600,768,1024,1366):
        pg=contexto(b,viewport={'width':w,'height':800}).new_page()
        pg.goto('http://localhost:8765/admin.html'); pg.wait_for_timeout(800); login_panel(pg,'adm@x.com'); pg.wait_for_timeout(1800)
        print('=== ancho',w)
        ok('sin scroll horizontal', pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), pg.evaluate("document.documentElement.scrollWidth"))
        ok('Salir visible y dentro de la pantalla', pg.evaluate("(()=>{const e=document.querySelector('#salir');if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.right<=innerWidth&&r.left>=0})()"))
        ok('pestañas accesibles', pg.locator('#tabs [data-tab]').count()>0)
        pg.screenshot(path=f'/tmp/resp/panel_{w}.png')
    print('RESULTADO:',sum(R),'de',len(R),'OK')
