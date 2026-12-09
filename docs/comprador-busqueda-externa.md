# Busqueda externa del perfil comprador

Piloto exclusivo de la cuenta verificada `dani.guerrero@kwmexico.mx`. Se conecta SerpApi desde Perfil comprador > Busqueda externa. La clave se envia por HTTPS al backend, se cifra en Supabase Vault, no se devuelve al navegador y nunca forma parte de los archivos del sitio. No se contrata ningun plan, no se configura facturacion ni se utiliza una API de modelos de IA.

## Frecuencia y consumo

- Cada perfil activo entra a una cola persistente al crearse. Un worker toma un perfil cada 15 minutos cuando la conexion esta activa.
- El ultimo intento establece una espera minima de 24 horas para ese perfil. Abrirlo, editar requisitos, fallar, pausar/reactivar o recargar la pagina no permite saltarse esta espera.
- Cada ejecucion permite como maximo dos peticiones a Google mediante SerpApi. Cada peticion reserva un credito antes de llamar al proveedor; no hay reintentos HTTP automaticos.
- El tope interno es 240 solicitudes por mes natural UTC para todo el piloto. No es una cuota por usuario ni por perfil. Al agotarse, se detienen las llamadas hasta el siguiente mes. Los limites y el periodo de la cuenta de SerpApi tambien aplican; no se activa pago por uso desde KWEB.
- Siete perfiles activos pueden consumir 14 consultas por dia, por lo que el nivel gratuito no alcanza para renovar todos durante un mes completo. La configuracion muestra cuantos perfiles activos hay. No se promete gratuidad ilimitada.
- El inventario de KW Mexico conserva su sincronizacion de medianoche/mediodia. Ademas se marcan coincidencias pendientes a las 00:05 y 12:05 CDMX; el worker de coincidencias existente procesa su cola sin llamadas a modelos ni a SerpApi. Los cambios de requisitos se siguen procesando de inmediato.

## Alcance del primer buscador

Se envian solo requisitos inmobiliarios estructurados: operacion, tipos, zonas, presupuesto y caracteristicas. No se envian nombre, telefono, correo ni notas del cliente. Se generan dos consultas complementarias `site:inmuebles24.com/propiedades/`; se guardan hasta diez enlaces unicos a anuncios HTTPS del dominio exacto. No se consulta directamente Marketplace ni se extraen paginas completas o fotografias de I24.

El panel independiente Otros portales muestra titulo, fragmento de Google, enlace y fecha. Son candidatos con datos y disponibilidad por confirmar; no tienen un porcentaje de compatibilidad inventado. Precio y moneda no se deducen de cifras ambiguas. Una lectura sin resultados es valida; un fallo conserva los anteriores. Si cambian requisitos durante una ejecucion, su revision impide sustituir resultados con datos obsoletos.

## Permisos y activacion

Las tablas publicas solo permiten SELECT del propietario habilitado y con MFA. Todas las mutaciones y la lectura de la clave pertenecen a `comprador_externo_backend`, ejecutable solo por service_role. Configuracion y cuota viven en private, sin privilegios de anon/authenticated. El worker exige el secreto interno de cron; las acciones de usuario exigen JWT, MFA y la identidad del piloto tanto en Edge como en Postgres.

La migracion deja la conexion inactiva y sin clave. Hasta que el usuario conecte su cuenta, no se realizan busquedas reales ni se consume cuota del proveedor. Las pruebas usan respuestas simuladas y verifican persistencia, aislamiento, cuota, espera de 24 horas, revision, errores, enlaces y vista movil.
