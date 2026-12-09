# Regresión de la migración 15: topes anti-inundación y largo máximo de correo.
import json,urllib.request,urllib.error,sys
sys.path.insert(0,'/home/claude/e2e')
from base import *
API='http://127.0.0.1:54321'; R=[]
def ok(n,c,d=''): R.append(bool(c)); print(('  ✔ ' if c else '  ✘ ')+n+(f'  [{d}]' if d and not c else ''))
def post(ruta,cuerpo):
    rq=urllib.request.Request(API+ruta,data=json.dumps(cuerpo).encode(),method='POST',headers={'apikey':ANON,'Authorization':'Bearer '+ANON,'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(rq) as r: return r.status,r.read().decode()
    except urllib.error.HTTPError as e: return e.code,e.read().decode()
def rec(i,tel=None): return post('/rest/v1/rpc/crear_reclamo',{'p_nombre':'Bot','p_apellido':'Spam','p_telefono':tel or f'35112{i:05d}','p_email':None,'p_tipo':'Queja','p_sector':'Playa de combustibles','p_detalle':'mensaje de prueba largo'})
print('=== Libro de quejas')
res=[rec(i) for i in range(40)]
ok('Con teléfonos distintos se aceptan 30 por hora, no más', sum(s==200 for s,_ in res)==30 and sql('select count(*) from reclamos')=='30', sql('select count(*) from reclamos'))
ok('El rechazo explica qué pasa (mensaje en español)', 'muchos mensajes' in res[-1][1], res[-1][1][:100])
st,b=rec(99,'3511111111'); ok('Sigue rechazando aunque cambie el teléfono', st==400)
sql("update reclamos set created_at = now() - interval '2 hours'")
ok('Pasada la hora vuelve a aceptar (usuario real no queda bloqueado)', rec(1,'3772406053')[0]==200)
sql("update reclamos set created_at = now() - interval '5 hours'")
sql("insert into reclamos(nombre,apellido,telefono,tipo,sector,detalle,created_at) select 'Bot','Spam','3511'||lpad(g::text,6,'0'),'Queja','Playa de combustibles','mensaje de prueba largo', now()-interval '5 hours' from generate_series(1,125) g")
ok('Tope diario (150) también corta', rec(2,'3772999999')[0]==400, sql('select count(*) from reclamos'))
sql("update reclamos set created_at = now() - interval '3 days'")
ok('Los 3 por hora por persona siguen vigentes', [rec(5,'3772555555')[0] for _ in range(4)]==[200,200,200,400])
print('=== Suscriptores')
ok('Correo de 100 KB: rechazado', post('/rest/v1/suscriptores',{'email':'a'*100000+'@x.com'})[0]==400)
ok('Correo de 255 caracteres: rechazado', post('/rest/v1/suscriptores',{'email':'a'*249+'@x.com'})[0]==400)
ok('Correo de 254 caracteres: aceptado', post('/rest/v1/suscriptores',{'email':'a'*248+'@x.com'})[0]==201)
sql("delete from suscriptores")
res=[post('/rest/v1/suscriptores',{'email':f'bot{i}@spam.com'})[0] for i in range(80)]
ok('Altas masivas: se aceptan 60 por hora y se corta', sum(s==201 for s in res)==60, sum(s==201 for s in res))
sql("update suscriptores set created_at=now()-interval '2 hours'")
ok('Pasada la hora vuelve a aceptar', post('/rest/v1/suscriptores',{'email':'real@cliente.com'})[0]==201)
ok('Correo duplicado sigue rechazado', post('/rest/v1/suscriptores',{'email':'real@cliente.com'})[0]==409)
print('=== Funciones de disparador')
ok('Ya no se pueden llamar desde la API', all(post(f'/rest/v1/rpc/{f}',{})[0] in (404,401,403) for f in ('handle_new_user','proteger_rol','marcar_revision','pedido_marcar_estado','tocar_updated_at','suscriptores_tope')))
print('\nRESULTADO: %d de %d OK'%(sum(R),len(R)))
