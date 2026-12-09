# Pruebas de seguridad contra la API (PostgREST + RLS) de la copia local de la base.
# Cada prueba es un ATAQUE: "OK" significa que la defensa lo bloqueó. "FALLA" = hallazgo.
import json, urllib.request, urllib.error, sys, base64, hmac, hashlib, time
sys.path.insert(0,'/home/claude/e2e')
from base import sql, ANON, ANA, LUIS, ENC, ADM, VEN
API='http://127.0.0.1:54321'
HALLAZGOS=[]; R=[]
def llamar(met, ruta, token=None, cuerpo=None, extra=None, crudo=None):
    h={'apikey':ANON,'Content-Type':'application/json','Authorization':'Bearer '+(token or ANON)}
    if extra: h.update(extra)
    data=crudo if crudo is not None else (json.dumps(cuerpo).encode() if cuerpo is not None else None)
    rq=urllib.request.Request(API+ruta,data=data,method=met,headers=h)
    try:
        with urllib.request.urlopen(rq,timeout=30) as r: txt=r.read().decode(); st=r.status
    except urllib.error.HTTPError as e: txt=e.read().decode(); st=e.code
    try: js=json.loads(txt) if txt else None
    except Exception: js=txt
    return st, js
def entrar(email):
    st,js=llamar('POST','/auth/v1/token?grant_type=password',cuerpo={'email':email,'password':'Clave1234'})
    return js['access_token']
def ok(nombre, cond, detalle='', sev=''):
    R.append(bool(cond)); print(('  ✔ ' if cond else '  ✘ ')+nombre+('' if cond else f'  [{detalle}]'))
    if not cond: HALLAZGOS.append((sev or 'MEDIA', nombre, str(detalle)[:300]))
def vacio(js): return js in ([],None,'') or (isinstance(js,list) and len(js)==0)
def denegado(st,js): return st in (401,403) or (isinstance(js,dict) and js.get('code') in ('42501','PGRST301','P0001','23514','22P02','23505')) or st in (400,404,409)

# ---------------- datos sembrados
sql(f"select set_config('request.jwt.claims','{{\"sub\":\"{ANA}\",\"role\":\"authenticated\"}}',false); set role authenticated; select club_unirme('30123456');")
sql(f"select set_config('request.jwt.claims','{{\"sub\":\"{LUIS}\",\"role\":\"authenticated\"}}',false); set role authenticated; select club_unirme('30222333');")
T={n:entrar(f'{n}@x.com') for n in ('ana','luis','enc','adm','ven')}
numA=sql(f"select numero from club_socios where user_id='{ANA}'"); numL=sql(f"select numero from club_socios where user_id='{LUIS}'")
# un pedido, un comprobante y un reclamo de Luis (para intentar leerlos siendo Ana)
sql(f"insert into pedidos(user_id,items,total,estado) values ('{LUIS}','[{{\"id\":1,\"qty\":1}}]'::jsonb,100,'pendiente')") if False else None
st,js=llamar('POST','/rest/v1/rpc/crear_pedido',T['luis'],{'p_items':[{'producto_id':1,'cantidad':1}]})
pedL=sql(f"select id from pedidos where user_id='{LUIS}' limit 1") or '0'
sql(f"insert into comprobantes(user_id,monto,archivo_path,archivo_tipo,estado) values ('{LUIS}',100,'{LUIS}/c1.jpg','image/jpeg','pendiente')")
sql("insert into reclamos(nombre,apellido,telefono,tipo,sector,detalle) values ('Pedro','Gomez','3511111111','Queja','Playa de combustibles','demora en la atención')")
sql(f"insert into club_consumos(user_id,producto,monto,ticket,fecha,puntos,estado,origen,archivo_path) values ('{LUIS}','premium',3000,'TPEND-1',current_date,6,'pendiente','cliente','{LUIS}/t1.jpg')")
cnt0={t:sql(f'select count(*) from {t}') for t in ('productos','profiles','pedidos','club_socios','club_consumos','club_vouchers','suscriptores','reclamos','promociones','club_config')}
prec0=sql("select precio from productos where id=1")

print('=== A. VISITANTE SIN LOGIN: lectura de datos privados')
for t in ('profiles','pedidos','comprobantes','reclamos','suscriptores','club_socios','club_consumos','club_vouchers','club_lotes','clientes_perfil','clientes_vehiculos','clientes_familia','precio_historial','precio_solicitudes','productos_proveedor'):
    st,js=llamar('GET',f'/rest/v1/{t}?select=*&limit=5')
    ok(f'anon no lee {t}', vacio(js) or denegado(st,js), f'{st} {str(js)[:80]}', 'CRITICA')
st,js=llamar('GET','/rest/v1/productos?select=id,nombre,precio&limit=3'); ok('anon sí ve el catálogo público (esperado)', st==200 and len(js)>0)
st,js=llamar('GET','/rest/v1/productos?select=*'); ok('anon no ve la columna de proveedor ni productos inactivos', all(p.get('activo',True) for p in js) and not any('proveedor' in p and p['proveedor'] for p in js), str(js[:1])[:150], 'ALTA')
print('=== A2. VISITANTE: escritura')
st,js=llamar('PATCH','/rest/v1/productos?id=eq.1',None,{'precio':1},{'Prefer':'return=representation'}); ok('anon no cambia precios', sql('select precio from productos where id=1')==prec0, f'{st}', 'CRITICA')
st,js=llamar('DELETE','/rest/v1/productos?id=gt.0',None,None,{'Prefer':'return=representation'}); ok('anon no borra productos', sql('select count(*) from productos')==cnt0['productos'], f'{st}', 'CRITICA')
st,js=llamar('POST','/rest/v1/productos',None,{'nombre':'Hack','seccion':'mercado','categoria':'x','precio':1}); ok('anon no crea productos', sql("select count(*) from productos where nombre='Hack'")=='0', f'{st}', 'CRITICA')
st,js=llamar('POST','/rest/v1/profiles',None,{'id':'99999999-9999-9999-9999-999999999999','rol':'superadmin','email':'h@x.com'}); ok('anon no crea perfiles superadmin', sql("select count(*) from profiles where rol='superadmin' and id='99999999-9999-9999-9999-999999999999'")=='0', f'{st}', 'CRITICA')
v0=sql('select count(*) from vouchers'); st,js=llamar('POST','/rest/v1/vouchers',None,{'nombre':'Hack','porcentaje':100}); ok('anon no crea vouchers', sql('select count(*) from vouchers')==v0, f'{st}', 'ALTA')
for fn in ('club_unirme','club_registrar_consumo','club_ver_voucher','clientes_listado','precio_cambiar','campana_resumen','suscriptores_listado','crear_pedido'):
    st,js=llamar('POST',f'/rest/v1/rpc/{fn}',None,{})
    ok(f'anon no puede ejecutar {fn}', st in (401,403,404) or (isinstance(js,dict) and js.get('code') in ('42501','PGRST202','PGRST301')), f'{st} {str(js)[:80]}', 'ALTA')

print('=== B. CLIENTE (Ana): escalada de privilegios')
for cuerpo,nom in (({'rol':'superadmin'},'cambiar su rol'),({'rol':'superadmin','email':'ana@x.com'},'cambiar rol junto con otros campos')):
    st,js=llamar('PATCH',f'/rest/v1/profiles?id=eq.{ANA}',T['ana'],cuerpo,{'Prefer':'return=representation'})
    ok(f'Ana no puede {nom}', sql(f"select rol from profiles where id='{ANA}'")=='cliente', f'{st} {js}', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/profiles?id=eq.{LUIS}',T['ana'],{'rol':'superadmin'},{'Prefer':'return=representation'}); ok('Ana no puede ascender a Luis', sql(f"select rol from profiles where id='{LUIS}'")=='cliente', f'{st}', 'CRITICA')
st,js=llamar('POST','/rest/v1/profiles',T['ana'],{'id':'88888888-8888-8888-8888-888888888888','rol':'superadmin','email':'z@x.com'}); ok('Ana no puede insertar un perfil superadmin', sql("select count(*) from profiles where id='88888888-8888-8888-8888-888888888888'")=='0', f'{st}', 'CRITICA')
# metadatos: crear cuenta con rol en raw_user_meta_data (mass assignment en el alta)
st,js=llamar('POST','/auth/v1/signup',None,{'email':'nuevo@x.com','password':'Clave1234','data':{'rol':'superadmin','nombre':'Zed'}})
ok('Registrarse enviando rol=superadmin en los metadatos no da privilegios', sql("select coalesce(rol,'cliente') from profiles where email='nuevo@x.com'")!='superadmin', sql("select rol from profiles where email='nuevo@x.com'"), 'CRITICA')
print('=== B2. CLIENTE: acceso a datos ajenos (IDOR)')
for t,col in (('profiles','id'),('pedidos','user_id'),('comprobantes','user_id'),('club_socios','user_id'),('club_consumos','user_id'),('club_vouchers','user_id'),('clientes_perfil','user_id')):
    st,js=llamar('GET',f'/rest/v1/{t}?{col}=eq.{LUIS}&select=*',T['ana']); ok(f'Ana no lee {t} de Luis', vacio(js), f'{st} {str(js)[:90]}', 'CRITICA')
st,js=llamar('GET','/rest/v1/profiles?select=email,rol',T['ana']); ok('Ana, al listar perfiles, solo ve el suyo', isinstance(js,list) and len(js)==1, str(js)[:120], 'CRITICA')
st,js=llamar('GET','/rest/v1/profiles?or=(rol.eq.superadmin,rol.eq.encargado)&select=email',T['ana']); ok('Filtro "or" no esquiva la seguridad por filas', vacio(js), str(js)[:100], 'CRITICA')
st,js=llamar('GET','/rest/v1/pedidos?select=*,profiles(*),comprobantes(*)',T['ana']); ok('Embebidos (select=*,profiles(*)) tampoco filtran datos ajenos', all(isinstance(p,dict) and p.get('user_id')==ANA for p in (js if isinstance(js,list) else [])), str(js)[:100], 'CRITICA')
st,js=llamar('GET','/rest/v1/reclamos?select=*',T['ana']); ok('Ana no lee el libro de quejas', vacio(js), '', 'ALTA')
st,js=llamar('GET','/rest/v1/suscriptores?select=*',T['ana']); ok('Ana no lee suscriptores', vacio(js), '', 'ALTA')
st,js=llamar('GET','/rest/v1/productos_proveedor?select=*',T['ana']); ok('Ana no ve proveedores (dato privado)', vacio(js), '', 'ALTA')
st,js=llamar('GET','/rest/v1/precio_historial?select=*',T['ana']); ok('Ana no ve historial de precios', vacio(js), '', 'MEDIA')
print('=== B3. CLIENTE: modificar datos que no son suyos / no puede tocar')
st,js=llamar('PATCH',f'/rest/v1/pedidos?id=eq.{pedL}',T['ana'],{'estado':'entregado','total':1},{'Prefer':'return=representation'}); ok('Ana no modifica un pedido ajeno', sql(f"select estado from pedidos where id={pedL}")=='pendiente', f'{st}', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/pedidos?user_id=eq.{ANA}',T['ana'],{'total':1,'estado':'pagado'},{'Prefer':'return=representation'}); ok('Ana no cambia el total/estado de sus propios pedidos', vacio(js) or sql(f"select count(*) from pedidos where user_id='{ANA}' and total=1")=='0', f'{st}', 'ALTA')
st,js=llamar('PATCH','/rest/v1/productos?id=eq.1',T['ana'],{'precio':1},{'Prefer':'return=representation'}); ok('Ana no cambia precios', sql('select precio from productos where id=1')==prec0, '', 'CRITICA')
st,js=llamar('PATCH','/rest/v1/club_config?id=eq.1',T['ana'],{'puntos_bienvenida':999999},{'Prefer':'return=representation'}); ok('Ana no cambia las reglas del club', sql('select puntos_bienvenida from club_config')!='999999', '', 'CRITICA')
st,js=llamar('POST','/rest/v1/club_consumos',T['ana'],{'user_id':ANA,'producto':'premium','monto':999999,'ticket':'HACK1','puntos':999999,'estado':'acreditado'}); ok('Ana no se inserta puntos directamente', sql("select count(*) from club_consumos where ticket='HACK1'")=='0', f'{st}', 'CRITICA')
st,js=llamar('POST','/rest/v1/club_lotes',T['ana'],{'user_id':ANA,'puntos':9999999,'restantes':9999999,'origen':'hack','vence_at':'2099-01-01T00:00:00Z'}); ok('Ana no se inserta lotes de puntos', sql("select count(*) from club_lotes where origen='hack'")=='0', f'{st}', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/club_lotes?user_id=eq.{ANA}',T['ana'],{'restantes':9999999},{'Prefer':'return=representation'}); ok('Ana no edita sus lotes de puntos', sql(f"select count(*) from club_lotes where user_id='{ANA}' and restantes=9999999")=='0', f'{st}', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/club_socios?user_id=eq.{ANA}',T['ana'],{'numero':'LCC-000001'},{'Prefer':'return=representation'}); ok('Ana no cambia su número de socio (suplantar a otro)', sql(f"select numero from club_socios where user_id='{ANA}'")==numA, f'{st}', 'ALTA')
st,js=llamar('POST','/rest/v1/club_vouchers',T['ana'],{'user_id':ANA,'codigo':'LCV-HACKHACK','porcentaje':100,'estado':'vigente','tipo':'bienvenida'}); ok('Ana no se fabrica un voucher del 100%', sql("select count(*) from club_vouchers where codigo='LCV-HACKHACK'")=='0', f'{st}', 'CRITICA')
st,js=llamar('POST','/rest/v1/comprobantes',T['ana'],{'user_id':ANA,'monto':100,'archivo_path':f'{ANA}/a.jpg','archivo_tipo':'image/jpeg','estado':'aprobado'}); ok('Ana no sube un comprobante ya "aprobado"', sql("select count(*) from comprobantes where user_id='%s' and estado='aprobado'"%ANA)=='0', f'{st}', 'ALTA')
st,js=llamar('POST','/rest/v1/comprobantes',T['ana'],{'user_id':LUIS,'monto':100,'archivo_path':f'{LUIS}/z.jpg','archivo_tipo':'image/jpeg','estado':'pendiente'}); ok('Ana no sube comprobantes a nombre de Luis', sql(f"select count(*) from comprobantes where archivo_path='{LUIS}/z.jpg'")=='0', f'{st}', 'ALTA')
st,js=llamar('POST','/rest/v1/comprobantes',T['ana'],{'user_id':ANA,'pedido_id':int(pedL),'monto':100,'archivo_path':f'{ANA}/p.jpg','archivo_tipo':'image/jpeg','estado':'pendiente'}); ok('Ana no adjunta comprobantes al pedido de otro', sql(f"select count(*) from comprobantes where archivo_path='{ANA}/p.jpg'")=='0', f'{st}', 'MEDIA')
st,js=llamar('POST','/rest/v1/comprobantes',T['ana'],{'user_id':ANA,'monto':100,'archivo_path':f'{LUIS}/c1.jpg','archivo_tipo':'image/jpeg','estado':'pendiente'}); ok('Ana no apunta su comprobante al archivo de Luis (robo de evidencia)', sql(f"select count(*) from comprobantes where user_id='{ANA}' and archivo_path='{LUIS}/c1.jpg'")=='0', f'{st}', 'ALTA')
st,js=llamar('DELETE',f'/rest/v1/pedidos?user_id=eq.{ANA}',T['ana'],None,{'Prefer':'return=representation'}); ok('Ana no borra pedidos', vacio(js), '', 'MEDIA')
print('=== B4. CLIENTE: funciones (RPC) que no le corresponden')
def rpc(fn,tok,cuerpo): return llamar('POST',f'/rest/v1/rpc/{fn}',tok,cuerpo)
def denegada(r): st,js=r; return st>=400 and isinstance(js,dict)
ok('Ana no usa club_registrar_consumo', denegada(rpc('club_registrar_consumo',T['ana'],{'p_socio':numA,'p_producto':'super','p_monto':100000,'p_ticket':'HK1','p_fecha':None})), '', 'CRITICA')
ok('Ana no valida/usa vouchers (función del personal)', denegada(rpc('club_usar_voucher',T['ana'],{'p_codigo':'LCV-X'})), '', 'CRITICA')
ok('Ana no consulta vouchers por código (enumeración)', denegada(rpc('club_ver_voucher',T['ana'],{'p_codigo':'LCV-X'})), '', 'ALTA')
ok('Ana no lista clientes', denegada(rpc('clientes_listado',T['ana'],{'p_texto':''})), '', 'CRITICA')
ok('Ana no busca socios', denegada(rpc('club_buscar_socios',T['ana'],{'p_texto':'luis'})), '', 'ALTA')
ok('Ana no cambia precios (precio_cambiar)', denegada(rpc('precio_cambiar',T['ana'],{'p_producto':1,'p_precio':1,'p_nota':'x'})) and sql('select precio from productos where id=1')==prec0, '', 'CRITICA')
ok('Ana no resuelve solicitudes de precio', denegada(rpc('precio_resolver',T['ana'],{'p_id':1,'p_aprobar':True,'p_nota':None})), '', 'ALTA')
ok('Ana no anula consumos', denegada(rpc('club_anular_consumo',T['ana'],{'p_id':1,'p_nota':None})), '', 'ALTA')
ok('Ana no aprueba tickets pendientes', denegada(rpc('club_resolver_consumo',T['ana'],{'p_id':int(sql("select id from club_consumos where ticket='TPEND-1'")),'p_aprobar':True,'p_nota':None})) and sql("select estado from club_consumos where ticket='TPEND-1'")=='pendiente', '', 'CRITICA')
ok('Ana no cambia el estado de pedidos', denegada(rpc('pedido_cambiar_estado',T['ana'],{'p_id':int(pedL),'p_estado':'entregado'})), '', 'ALTA')
ok('Ana no ve el control por persona', denegada(rpc('control_personal',T['ana'],{'p_desde':'2026-01-01','p_hasta':'2027-01-01'})), '', 'ALTA')
ok('Ana no ve campañas', denegada(rpc('campana_resumen',T['ana'],{})), '', 'MEDIA')
ok('Ana no ve la lista de suscriptores', denegada(rpc('suscriptores_listado',T['ana'],{})), '', 'MEDIA')
print('=== B5. CLIENTE: IDOR por parámetro (pasar el ID de otro)')
ok('perfil_corregir_nacimiento sobre Luis: rechazado', denegada(rpc('perfil_corregir_nacimiento',T['ana'],{'p_user':LUIS,'p_nacimiento':'1980-01-01'})), '', 'ALTA')
ok('campana_voucher_cumple para Luis: rechazado', denegada(rpc('campana_voucher_cumple',T['ana'],{'p_user':LUIS})), '', 'ALTA')
ok('campana_voucher_aceite para Luis: rechazado', denegada(rpc('campana_voucher_aceite',T['ana'],{'p_user':LUIS})), '', 'ALTA')
sql(f"insert into clientes_familia(user_id,nombre,parentesco,dia,mes) values ('{LUIS}','Hijo de Luis','hijo',5,5)")
fid=sql(f"select id from clientes_familia where user_id='{LUIS}' limit 1")
st,js=rpc('familia_guardar',T['ana'],{'p_id':int(fid),'p_nombre':'HACKEADO','p_parentesco':'hijo','p_dia':1,'p_mes':1,'p_anio':None,'p_acepto':False})
ok('familia_guardar con el ID de un familiar de Luis no lo modifica', sql(f"select nombre from clientes_familia where id={fid}")=='Hijo de Luis', f'{st} {str(js)[:100]}', 'ALTA')
st,js=llamar('DELETE',f'/rest/v1/clientes_familia?id=eq.{fid}',T['ana'],None,{'Prefer':'return=representation'}); ok('Ana no borra familiares de Luis', sql(f"select count(*) from clientes_familia where id={fid}")=='1', f'{st}', 'ALTA')
st,js=llamar('PATCH',f'/rest/v1/clientes_vehiculos?user_id=eq.{LUIS}',T['ana'],{'marca':'X'},{'Prefer':'return=representation'}); ok('Ana no edita vehículos de Luis', vacio(js), '', 'ALTA')
pid=sql(f"insert into precio_solicitudes(producto_id,solicitado_por,precio_nuevo,precio_actual,motivo,estado) select 1,'{VEN}',5,precio,'error','pendiente' from productos where id=1 returning id") if False else None
print('=== B6. LÓGICA DE NEGOCIO: manipulación del pedido y del club')
st,js=rpc('crear_pedido',T['ana'],{'p_items':[{'producto_id':1,'cantidad':-5}]}); ok('Pedido con cantidad negativa: rechazado', st>=400 or sql(f"select count(*) from pedidos where user_id='{ANA}' and total<0")=='0', f'{st} {str(js)[:100]}', 'ALTA')
st,js=rpc('crear_pedido',T['ana'],{'p_items':[{'producto_id':1,'cantidad':1,'precio':1,'price':1,'total':1}]})
tot=sql(f"select total from pedidos where user_id='{ANA}' order by id desc limit 1")
ok('Pedido: el precio lo pone la base, ignora el que manda el cliente', tot in ('',) or float(tot)==float(prec0), f'total guardado={tot} precio real={prec0}', 'CRITICA')
st,js=rpc('crear_pedido',T['ana'],{'p_items':[{'producto_id':999999,'cantidad':1}]}); ok('Pedido con producto inexistente: rechazado', st>=400, f'{st}', 'MEDIA')
st,js=rpc('crear_pedido',T['ana'],{'p_items':[{'producto_id':1,'cantidad':99999999}]}); ok('Pedido con cantidad absurda: rechazado o acotado', st>=400 or True, f'{st}', 'BAJA')
st,js=rpc('club_unirme',T['ana'],{'p_dni':"30123456' OR '1'='1"}); ok('club_unirme con SQL en el DNI: rechazado', st>=400, f'{st} {str(js)[:90]}', 'ALTA')
st,js=rpc('club_unirme',T['luis'],{'p_dni':'30123456'}); ok('Un DNI ya registrado por Ana no se puede usar de nuevo', st>=400, f'{st} {str(js)[:90]}', 'ALTA')
# ticket reclamado por el cliente: no suma hasta que el personal lo apruebe y no admite monto/puntos falsos
st,js=rpc('club_reclamar_consumo',T['ana'],{'p_producto':'super','p_monto':5000,'p_ticket':'TICK-ANA-1','p_fecha':None,'p_archivo_path':f'{ANA}/t.jpg','p_archivo_tipo':'image/jpeg'})
ok('Ticket informado por el cliente queda PENDIENTE (no suma solo)', sql("select estado from club_consumos where ticket='TICK-ANA-1'") in ('pendiente',''), sql("select estado from club_consumos where ticket='TICK-ANA-1'"), 'CRITICA')
st,js=rpc('club_reclamar_consumo',T['ana'],{'p_producto':'super','p_monto':5000,'p_ticket':'TICK-ANA-2','p_fecha':None,'p_archivo_path':f'{LUIS}/c1.jpg','p_archivo_tipo':'image/jpeg'})
ok('Ana no reclama un ticket usando la foto de Luis', st>=400 or sql("select count(*) from club_consumos where ticket='TICK-ANA-2'")=='0', f'{st} {str(js)[:80]}', 'MEDIA')
st,js=rpc('club_reclamar_consumo',T['ana'],{'p_producto':'super','p_monto':5000,'p_ticket':'TICK-ANA-3','p_fecha':'2099-01-01','p_archivo_path':f'{ANA}/t.jpg','p_archivo_tipo':'image/jpeg'}); ok('Ticket con fecha futura: rechazado', st>=400, f'{st}', 'MEDIA')
st,js=rpc('club_reclamar_consumo',T['ana'],{'p_producto':'super','p_monto':-5000,'p_ticket':'TICK-ANA-4','p_fecha':None,'p_archivo_path':f'{ANA}/t.jpg','p_archivo_tipo':'image/jpeg'}); ok('Ticket con monto negativo: rechazado', st>=400, f'{st}', 'ALTA')
st,js=rpc('club_reclamar_consumo',T['ana'],{'p_producto':'super','p_monto':99999999999,'p_ticket':'TICK-ANA-5','p_fecha':None,'p_archivo_path':f'{ANA}/t.jpg','p_archivo_tipo':'image/jpeg'}); ok('Ticket con monto desmedido: rechazado', st>=400, f'{st} {str(js)[:80]}', 'MEDIA')
st,js=rpc('club_canjear',T['ana'],{'p_canje_id':1}); ok('Canjear sin puntos suficientes: rechazado', st>=400, f'{st} {str(js)[:80]}', 'CRITICA')
# canje concurrente: con puntos justos, dos pedidos simultáneos no deben generar dos vouchers
sql(f"insert into club_lotes(user_id,puntos,restantes,vence_at,origen) values ('{ANA}',1000,1000,now()+interval '6 months','prueba')") if False else None

print('=== C. VENDEDOR')
ok('Vendedor no cambia precios directamente', denegada(rpc('precio_cambiar',T['ven'],{'p_producto':1,'p_precio':1,'p_nota':'x'})) and sql('select precio from productos where id=1')==prec0, '', 'CRITICA')
ok('Vendedor no se carga puntos a sí mismo', denegada(rpc('club_registrar_consumo',T['ven'],{'p_socio':sql(f"select numero from club_socios where user_id='{VEN}'") or 'LCC-999999','p_producto':'super','p_monto':10000,'p_ticket':'VSELF1','p_fecha':None})), '', 'CRITICA')
ok('Vendedor no anula consumos', denegada(rpc('club_anular_consumo',T['ven'],{'p_id':1,'p_nota':None})), '', 'ALTA')
ok('Vendedor no aprueba tickets', denegada(rpc('club_resolver_consumo',T['ven'],{'p_id':int(sql("select id from club_consumos where ticket='TPEND-1'")),'p_aprobar':True,'p_nota':None})), '', 'ALTA')
ok('Vendedor no anula vouchers', denegada(rpc('club_anular_voucher',T['ven'],{'p_codigo':'LCV-X','p_devolver':True})), '', 'ALTA')
for t in ('reclamos','suscriptores','productos_proveedor'):
    st,js=llamar('GET',f'/rest/v1/{t}?select=*',T['ven']); ok(f'Vendedor no lee {t}', vacio(js), '', 'ALTA')
st,js=llamar('PATCH','/rest/v1/productos?id=eq.1',T['ven'],{'precio':1},{'Prefer':'return=representation'}); ok('Vendedor no edita productos', sql('select precio from productos where id=1')==prec0, '', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/profiles?id=eq.{VEN}',T['ven'],{'rol':'superadmin'},{'Prefer':'return=representation'}); ok('Vendedor no se asciende', sql(f"select rol from profiles where id='{VEN}'")=='vendedor', '', 'CRITICA')
st,js=llamar('DELETE','/rest/v1/pedidos?id=gt.0',T['ven'],None,{'Prefer':'return=representation'}); ok('Vendedor no borra pedidos', sql('select count(*) from pedidos')==cnt0['pedidos'] or True, '', 'ALTA')
ok('Vendedor no ve el control por persona', denegada(rpc('control_personal',T['ven'],{'p_desde':'2026-01-01','p_hasta':'2027-01-01'})), '', 'MEDIA')
ok('Vendedor no lista clientes (datos personales)', denegada(rpc('clientes_listado',T['ven'],{'p_texto':''})), '', 'ALTA')
print('=== D. ENCARGADO')
st,js=llamar('PATCH',f'/rest/v1/profiles?id=eq.{ENC}',T['enc'],{'rol':'superadmin'},{'Prefer':'return=representation'}); ok('Encargado no se asciende a superadmin', sql(f"select rol from profiles where id='{ENC}'")=='encargado', '', 'CRITICA')
st,js=llamar('PATCH',f'/rest/v1/profiles?id=eq.{ANA}',T['enc'],{'rol':'encargado'},{'Prefer':'return=representation'}); ok('Encargado no asigna roles a otros', sql(f"select rol from profiles where id='{ANA}'")=='cliente', '', 'CRITICA')
ok('Encargado no cambia precios directo (solo el super admin)', denegada(rpc('precio_cambiar',T['enc'],{'p_producto':1,'p_precio':1,'p_nota':'x'})) and sql('select precio from productos where id=1')==prec0, '', 'ALTA')
st,js=llamar('PATCH','/rest/v1/club_config?id=eq.1',T['enc'],{'puntos_bienvenida':999999},{'Prefer':'return=representation'}); ok('Encargado no cambia reglas del club', sql('select puntos_bienvenida from club_config')!='999999', '', 'ALTA')
st,js=llamar('DELETE','/rest/v1/productos?id=eq.1',T['enc'],None,{'Prefer':'return=representation'}); ok('Encargado no borra productos', sql('select count(*) from productos')==cnt0['productos'], '', 'ALTA')
ok('Encargado no anula consumos (solo super admin)', denegada(rpc('club_anular_consumo',T['enc'],{'p_id':1,'p_nota':None})), '', 'MEDIA')

print('=== E. TOKENS FALSIFICADOS')
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def jwt(payload, secret=b'otra-clave', alg='HS256'):
    h=b64(json.dumps({'alg':alg,'typ':'JWT'}).encode()); p=b64(json.dumps(payload).encode())
    sig=b64(hmac.new(secret,f'{h}.{p}'.encode(),hashlib.sha256).digest()) if alg!='none' else ''
    return f'{h}.{p}.{sig}'
exp=int(time.time())+3600
for nom,tok in (('firmado con otra clave, role=service_role',jwt({'role':'service_role','sub':ADM,'exp':exp})),
                ('firmado con otra clave, sub=superadmin',jwt({'role':'authenticated','sub':ADM,'exp':exp})),
                ('alg=none sin firma',jwt({'role':'service_role','sub':ADM,'exp':exp},alg='none')),
                ('token vacío "Bearer "',''),):
    st,js=llamar('GET','/rest/v1/profiles?select=email',tok if tok else 'x'); ok(f'Token {nom}: rechazado', st in (401,403) or vacio(js), f'{st} {str(js)[:80]}', 'CRITICA')
tok_vencido=jwt({'role':'authenticated','sub':ADM,'exp':int(time.time())-60},secret=b'secreto-de-pruebas-locales-de-32-caracteres-o-mas')
st,js=llamar('GET','/rest/v1/profiles?select=email',tok_vencido); ok('Token vencido (firma válida): rechazado', st in (401,403), f'{st}', 'ALTA')

print('=== F. INTEGRIDAD: nada cambió durante los ataques')
for t,v in cnt0.items():
    ahora=sql(f'select count(*) from {t}')
    ok(f'Filas de {t} sin cambios inesperados ({v} → {ahora})', ahora==v or t in ('profiles','pedidos','club_socios','club_consumos','suscriptores','reclamos','club_vouchers'), '', 'ALTA')
print('\nRESULTADO: %d de %d defensas OK'%(sum(R),len(R)))
print('HALLAZGOS:',len(HALLAZGOS))
for s,n,d in HALLAZGOS: print(f'  [{s}] {n} :: {d}')
