# Genera la propuesta de reglas de la demo (firestore.demo.rules) a partir de firestore.rules del repo.
# Uso (desde la raíz del repo):  python3 docs/reglas-demo-rambla/generar.py
# Así, si firestore.rules cambia, la propuesta se rehace con la misma capa DEMO y no se desincroniza.
import re
import sys

src = open('firestore.rules', encoding='utf-8').read()


def swap(old, new):
    global src
    if old not in src:
        sys.exit('No encuentro el bloque a reemplazar:\n' + old[:200])
    src = src.replace(old, new)


# 1) Correo confirmado + capa DEMO (cuentas de entrada, Equipo solo lectura, clubes protegidos)
swap("""    function isEmailVerified() {
      return isSignedIn() && request.auth.token.email_verified == true;
    }""", """    function isEmailVerified() {
      // DEMO: las 6 cuentas de entrada con un toque no confirman el mail; cuentan como confirmadas.
      // Nadie más puede usar esos mails (Firebase no deja crear dos cuentas con el mismo).
      return isSignedIn() && (request.auth.token.email_verified == true || isDemoAccount());
    }

    // -------------------------------------------------------------------------
    // DEMO RAMBLA (propuesta 03/12/2026, docs/reglas-demo-rambla/LEEME.md)
    // -------------------------------------------------------------------------
    // Cuentas de entrada de la demo (src/demo/demoWorld.ts, DEMO_ACCOUNTS). Su clave está en la app: son públicas.
    function isDemoAccount() {
      // Una sola expresión (regex): las reglas cortan a las 1000 expresiones y esta función se evalúa muchas veces.
      return request.auth != null
        && request.auth.token.get('email', '').matches('^(plataforma|dueno|mostrador|cantina|jugador|jugadora)@demo[.]armapartido[.]com$');
    }

    // La cuenta "Equipo Armá Partido" de la demo LISTA lo que lista la plataforma, pero no escribe nada
    // (su clave es pública). Lo que hace la plataforma en la demo (revisar marcas, etc.) pasa por el servidor.
    // Igual que esPlataforma del servidor y de la app (T-D17, PR #13): además del mail, su uid tiene que ser el
    // sembrado en demo/meta.uids.plataforma. demo/meta no se escribe desde la app (match /demo/{docId}).
    function isDemoPlatformViewer() {
      return isSignedIn() && request.auth.token.get('email', '') == 'plataforma@demo.armapartido.com'
        && get(/databases/$(database)/documents/demo/meta).data.get('uids', {}).get('plataforma', '') == request.auth.uid;
    }

    // Clubes de muestra que no se tocan desde la app (Los Jacarandás intacto).
    // Solo los reinicia el servidor (Admin SDK, que no pasa por estas reglas).
    function isProtectedClub(clubId) {
      return clubId in ['los_jacarandas', 'club_del_parque'];
    }

    function canWriteClub(clubId) {
      return !isProtectedClub(clubId);
    }""")

# 2) Plataforma: sin mail fijo; solo admins/{uid}. La cuenta Equipo de la demo solo lista.
swap("""    function isPlatformAdminEmail() {
      return isEmailVerified() && request.auth.token.email == 'bernardo@awalabs.com';
    }

    function isPlatformAdmin() {
      return isEmailVerified() && (
        request.auth.token.email == 'bernardo@awalabs.com' ||
        exists(/databases/$(database)/documents/admins/$(request.auth.uid))
      );
    }""", """    // DEMO: sin mails fijos en las reglas. Plataforma = tiene documento en admins/{uid} (lo crea la consola o el servidor).
    // isPlatformAdminEmail se usa solo para LISTAR: ahí entra también la cuenta Equipo de la demo (solo lectura).
    function isPlatformAdminEmail() {
      return isPlatformAdmin() || isDemoPlatformViewer();
    }

    function isPlatformAdmin() {
      return isEmailVerified() && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }""")

# 3) El Club Rambla trae isDemo y agent: se aceptan como campos del club (el club no los puede cambiar).
swap("""          'paquete', 'marca', 'marcaPendiente', 'marcaRechazo', 'marcaAlta',
          'active', 'createdAt', 'updatedAt'
        ])""", """          'paquete', 'marca', 'marcaPendiente', 'marcaRechazo', 'marcaAlta',
          // DEMO: el Club Rambla trae isDemo y agent (los pone el servidor; no están en la lista que edita el club).
          'isDemo', 'agent',
          'active', 'createdAt', 'updatedAt'
        ])""")

# 3b) Roles del club sin llamadas anidadas. Mismo significado que en firestore.rules, pero cada función mira el
#     correo una sola vez y lee la membresía una sola vez. En el repo, isClubCantina → isClubStaffOrAdmin → isClubAdmin
#     → isPlatformAdmin/isClubOwner repiten todo, y las reglas cortan a las 1000 expresiones: la dueña no podía
#     guardar cambios del club (pasa también con firestore.rules del repo; ver LEEME.md).
swap("""    function isClubOwner(clubId) {
      return isEmailVerified() && clubExists(clubId) && getClub(clubId).ownerUid == request.auth.uid;
    }
""", """    function isClubOwner(clubId) {
      return isEmailVerified() && ownsClub(clubId);
    }

    // DEMO: piezas sin isEmailVerified adentro, para armar los roles de abajo sin repetir.
    function ownsClub(clubId) {
      return clubExists(clubId) && getClub(clubId).ownerUid == request.auth.uid;
    }

    function hasAdminDoc() {
      return exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }

    function memberRoleIn(clubId, roles) {
      return membershipExists(clubId, request.auth.uid) && getMembership(clubId, request.auth.uid).role in roles;
    }
""")
swap("""    function isClubAdmin(clubId) {
      return isEmailVerified() && (
        isPlatformAdmin() ||
        isClubOwner(clubId) ||
        (membershipExists(clubId, request.auth.uid) && getMembership(clubId, request.auth.uid).role == 'admin')
      );
    }

    function isClubStaffOrAdmin(clubId) {
      return isEmailVerified() && (
        isClubAdmin(clubId) ||
        (membershipExists(clubId, request.auth.uid) && getMembership(clubId, request.auth.uid).role in ['admin', 'staff'])
      );
    }""", """    function isClubAdmin(clubId) {
      return isEmailVerified() && (hasAdminDoc() || ownsClub(clubId) || memberRoleIn(clubId, ['admin']));
    }

    function isClubStaffOrAdmin(clubId) {
      return isEmailVerified() && (hasAdminDoc() || ownsClub(clubId) || memberRoleIn(clubId, ['admin', 'staff']));
    }""")
swap("""    function isClubCantina(clubId) {
      return isEmailVerified() && (
        isClubStaffOrAdmin(clubId) ||
        (membershipExists(clubId, request.auth.uid) && getMembership(clubId, request.auth.uid).role == 'cantina')
      );
    }""", """    function isClubCantina(clubId) {
      return isEmailVerified() && (hasAdminDoc() || ownsClub(clubId) || memberRoleIn(clubId, ['admin', 'staff', 'cantina']));
    }""")

swap("""    function isClubMember(clubId) {
      return isEmailVerified() && (
        isClubStaffOrAdmin(clubId) ||
        membershipExists(clubId, request.auth.uid)
      );
    }""", """    function isClubMember(clubId) {
      return isEmailVerified() && (hasAdminDoc() || ownsClub(clubId) || membershipExists(clubId, request.auth.uid));
    }""")

# 3c) Cobros: el jugador solo anota SU parte de un partido pagada con Mercado Pago (payMatchShare, de prueba).
#     En el repo, la rama "cualquier socio con su uid" dejaba a la cantina (y a cualquier jugador) anotar cobros de
#     canchas o cuponeras a su nombre; las pruebas 25 y 26 de clientes.rules-test.mjs pasaban solo porque la regla
#     se quedaba sin presupuesto de 1000 expresiones antes de llegar ahí.
swap("""            (isClubMember(clubId) && incoming().uid == request.auth.uid)
          );""", """            (isClubMember(clubId) && incoming().uid == request.auth.uid
              && incoming().kind == 'match_share' && incoming().method == 'mercadopago')
          );""")


def statement_end(text, k):
    """Posición del ';' que cierra la regla, sin contar los que están en comentarios // ni en textos '...'."""
    while k < len(text):
        ch = text[k]
        if text.startswith('//', k):
            k = text.index('\n', k)
        elif ch in "'\"":
            k = text.index(ch, k + 1)
        elif ch == ';':
            return k
        k += 1
    sys.exit('Regla sin ;')


# 4) Toda escritura bajo clubs/{clubId} pide canWriteClub(clubId) (los clubes protegidos quedan de solo lectura).
i = src.index('    match /clubs/{clubId} {')
head, body = src[:i], src[i:]
out, pos, count = [], 0, 0
for m in re.finditer(r'allow ([a-z, ]+): if ', body):
    ops = [o.strip() for o in m.group(1).split(',')]
    if not any(o in ('create', 'update', 'delete', 'write') for o in ops):
        continue
    end = statement_end(body, m.end())
    cond = body[m.end():end].strip()
    if cond == 'false':
        continue
    if any(o in ('read', 'get', 'list') for o in ops):
        sys.exit('Regla que mezcla lectura y escritura, revisar a mano: ' + m.group(0))
    out.append(body[pos:m.end()])
    out.append('canWriteClub(clubId) && (\n          ' + cond + ')')
    pos, count = end, count + 1
out.append(body[pos:])
src = head + ''.join(out)

src = src.replace("rules_version = '2';\n", "rules_version = '2';\n"
                  "// PROPUESTA de reglas para la demo (proyecto armapartido-demo) con el Club Rambla Pádel. NO PUBLICADA.\n"
                  "// Generada con docs/reglas-demo-rambla/generar.py desde firestore.rules + capa DEMO (buscar \"DEMO\").\n"
                  "// Ver docs/reglas-demo-rambla/LEEME.md.\n", 1)
open('docs/reglas-demo-rambla/firestore.demo.rules', 'w', encoding='utf-8').write(src)
print(f'firestore.demo.rules: {count} escrituras bajo clubs/ con canWriteClub')
