---
title: "Armá Partido · Preguntas para el abogado (y 3 para el contador)"
---

> Lista para llevar a la consulta. **No se contactó a nadie.** 06/12/2026.
> Llevar junto con: términos de uso (1), política de privacidad (2) y condiciones para clubes (3), todos borradores.

## Contexto en 5 líneas

Armá Partido es una app web (no está en las tiendas de apps) para clubes de pádel en Uruguay. El club paga una cuota mensual; el jugador la usa gratis. Cada club tiene su propia app con sus datos aparte (un entorno técnico por club); el jugador crea una cuenta en la app de cada club. Solo mayores de 18. Cada club carga sus clientes, ventas de cantina, cuponeras y datos para factura. Los datos están en Google Firebase (servidores en EE.UU. y Brasil), la app se publica con Cloudflare y los mails salen con Resend (EE.UU.). La app arma partidos sola (elige a quién invitar según categoría, disponibilidad y una lista privada de "prefiero no jugar con").

## Preguntas para el abogado (Ley 18.331 y relacionadas)

1. **Roles de datos.** ¿Está bien que cada club sea *responsable* de todos los datos de su app y Armá Partido solo *encargado*? ¿Cada club necesita su propia política de privacidad publicada (una plantilla con sus datos)?
2. **Contrato con el club.** ¿El borrador de condiciones para clubes alcanza como contrato de servicio y acuerdo de encargado? ¿Qué le falta para poder cobrar y firmar?
3. **Inscripción ante la URCDP.** ¿Qué bases tenemos que inscribir (jugadores, clientes de clubes) y quién las inscribe: Armá Partido, cada club, o los dos? ¿Cuánto demora? ¿Se puede empezar con un club antes de tener el número?
4. **Datos fuera de Uruguay.** Google y Cloudflare están adheridos al Marco de Privacidad UE-EE.UU.; Resend no lo sabemos. Parte de los datos puede quedar en Brasil (no figura como país adecuado). ¿Hace falta pedir autorización previa a la URCDP o firmar cláusulas modelo (Res. 8/026)? ¿Conviene guardar todo en un solo lugar para simplificar?
5. **Consentimiento.** Hoy el registro tiene una casilla: "Acepto las condiciones de uso y que [club] y Armá Partido guarden mis datos para las reservas y los avisos". ¿Alcanza? ¿Hay que separar la casilla de novedades/promociones (ya existe aparte)?
6. **Armado automático de partidos.** ¿El artículo 16 (decisiones automatizadas) nos obliga a algo más que ofrecer revisión humana? La lista "prefiero no jugar con" es privada: ¿hay algún riesgo legal en guardarla?
7. **Género y categoría.** Se usan para armar partidos. ¿Alguno es dato sensible o necesita cuidado especial?
8. **Menores de edad.** Decidimos solo mayores de 18. ¿Alcanza con declararlo en los términos y una casilla en el registro, o hay que pedir algo más?
9. **Defensa del consumidor (Ley 17.250).** El jugador no paga a Armá Partido, pero sí al club. ¿Qué límites de responsabilidad son válidos en los términos sin ser abusivos? ¿Quién responde si un aviso no llega y el jugador pierde un turno?
10. **Delegado de protección de datos.** Por el volumen y tipo de datos, ¿estamos obligados a designar uno (Ley 19.670, art. 40)?
11. **Vulneraciones.** ¿Qué tenemos que tener escrito desde el día uno (protocolo, registro de incidentes) para cumplir el Decreto 64/020?
12. **Plazos de borrado.** ¿Cuánto tiempo hay que guardar datos de ventas y pagos del club, y quién los guarda si el club se va?
13. **Marca.** La búsqueda en DNPI se hizo y el registro quedó para más adelante. ¿Hay riesgo de usar "Armá Partido" comercialmente sin registrarla?
14. **Costo y forma.** ¿Cuánto cobra por revisar estos tres documentos y dejarlos listos? ¿Y por la inscripción ante la URCDP?

## Preguntas para el contador

1. Figuro como Bernardo Arnelli con el nombre comercial "Malackath Labs" (hoy no está inscripta). ¿Con qué forma facturo la cuota a los clubes (unipersonal, literal E, SAS u otra)? ¿Conviene una SAS para no responder con mi patrimonio personal? ¿Qué cuesta por mes?
2. Los precios se publicaron **con IVA incluido** (US$ 39 / US$ 59). ¿Cómo queda el número neto, y puedo facturar en dólares?
3. Los servicios que pago afuera (Google, Cloudflare, Resend): ¿cómo se registran?
