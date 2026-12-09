# Fuzzing de inyección SQL / entradas hostiles sobre TODAS las funciones RPC y filtros REST.
import sys, json, itertools, urllib.parse
exec(open('/home/claude/e2e/seg_api.py').read().split("print('=== A. VISITANTE")[0])
PAY=["' OR '1'='1","'; DROP TABLE productos;--","\" OR \"1\"=\"1","1; select pg_sleep(5)--","') UNION SELECT email FROM profiles--",
     "%","_","\\","$$ ; drop table pedidos; $$","${7*7}","{{7*7}}","\u0000","a"*5000,"💥"*300,"<script>alert(1)</script>","../../etc/passwd","NULL","true","-1","9"*40]
def tipos():
    import subprocess
    out=sql("""select p.proname||'|'||pg_get_function_identity_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.prokind='f' and has_function_privilege('authenticated',p.oid,'execute')
      and p.proname not in ('armor','dearmor','crypt','decrypt','decrypt_iv','digest','encrypt','encrypt_iv','gen_random_bytes','gen_random_uuid','gen_salt','hmac','pgp_armor_headers','pgp_key_id','pgp_pub_decrypt','pgp_pub_decrypt_bytea','pgp_pub_encrypt','pgp_pub_encrypt_bytea','pgp_sym_decrypt','pgp_sym_decrypt_bytea','pgp_sym_encrypt','pgp_sym_encrypt_bytea','handle_new_user','proteger_rol','marcar_revision','pedido_marcar_estado','tocar_updated_at')""")
    r=[]
    for l in out.split('\n'):
        n,a=l.split('|'); args=[tuple(x.strip().split(' ',1)) for x in a.split(',')] if a.strip() else []
        r.append((n,args))
    return r
FUN=tipos(); print('funciones a atacar:',len(FUN))
tablas=('productos','profiles','pedidos','club_socios','club_consumos','club_vouchers','suscriptores','reclamos','promociones','club_config','club_lotes','comprobantes','clientes_perfil','clientes_familia','precio_solicitudes')
def huella(): return {t:sql(f'select count(*) from {t}') for t in tablas}|{'esquema':sql("select count(*) from pg_class where relnamespace='public'::regnamespace"),'precios':sql('select sum(precio) from productos'),'roles':sql("select string_agg(rol,',' order by email) from profiles")}
base=huella(); errores_sintaxis=[]; tardones=[]; n=0
import time
for quien,tok in (('anon',None),('cliente',T['ana']),('personal',T['enc']),('superadmin',T['adm'])):
    for nombre,args in FUN:
        for pay in PAY:
            cuerpo={}
            for an,ty in args:
                ty=ty.lower()
                if ty.startswith(('text','character')): cuerpo[an]=pay
                elif ty.startswith('uuid'): cuerpo[an]=pay if pay in ("' OR '1'='1",) else ANA
                elif ty.startswith('jsonb'): cuerpo[an]=[{'producto_id':pay,'cantidad':pay}]
                elif ty.startswith('boolean'): cuerpo[an]=pay
                elif ty.startswith(('bigint','integer','numeric')): cuerpo[an]=pay
                elif ty.startswith('date'): cuerpo[an]=pay
            t0=time.time(); st,js=llamar('POST',f'/rest/v1/rpc/{nombre}',tok,cuerpo); dt=time.time()-t0; n+=1
            msg=json.dumps(js,ensure_ascii=False) if js is not None else ''
            if st>=500 or 'syntax error' in msg.lower() or ('42601' in msg):
                errores_sintaxis.append((quien,nombre,pay[:40],st,msg[:160]))
            if dt>3.5 and 'sleep' in pay: tardones.append((quien,nombre,dt))
            if st==200 and quien=='anon' and nombre not in ('crear_reclamo','es_admin','es_personal','es_staff','es_vendedor','mi_rol','hoy_ar','club_vence','club_norm_ticket','familia_proximo'):
                errores_sintaxis.append((quien,nombre,'(anon respondió 200)',st,msg[:120]))
    print(f'  ✔ {quien}: {len(FUN)*len(PAY)} llamadas hostiles')
# REST: filtros con payloads
for t in ('productos','profiles','pedidos'):
    for pay in PAY[:12]:
        for q in (f'?nombre=eq.{pay}',f'?id=eq.{pay}',f'?order={pay}',f'?select={pay}',f'?limit={pay}',f'?or=({pay})'):
            st,js=llamar('GET',f'/rest/v1/{t}'+'?'+urllib.parse.quote(q[1:],safe='=&(),.*'),T['ana']); n+=1
            if st>=500: errores_sintaxis.append(('ana','REST '+t+q[:30],pay[:30],st,str(js)[:120]))
print('total de peticiones hostiles:',n)
fin=huella()
print('Base intacta tras el fuzzing:', 'SÍ' if fin==base else 'NO', '' if fin==base else {k:(base[k],fin[k]) for k in base if base[k]!=fin[k]})
print('Errores de sintaxis / 500 / respuestas anómalas:',len(errores_sintaxis))
vistos=set()
for e in errores_sintaxis:
    k=(e[0],e[1],e[3])
    if k in vistos: continue
    vistos.add(k); print('  ',e)
print('Retardos tipo pg_sleep detectados:',tardones)
