# Busqueda externa del perfil comprador

Una conexion SerpApi de KWEB sirve a todas las cuentas verificadas. Solo el responsable de la conexion puede guardar o cambiar la clave y activar el servicio. La clave permanece en Vault y nunca se entrega al navegador.

Al guardar un perfil, el trigger lo encola automaticamente. El worker procesa un perfil por minuto, en orden de vencimiento. Google se consulta hasta dos veces por perfil cada 24 horas; las ediciones no permiten saltarse ese intervalo. KW conserva su refresco cada 12 horas.

Al abrir las propiedades compatibles, el mismo carrusel muestra las tarjetas KW de mayor compatibilidad seguidas por los anuncios de Inmuebles24. La primera pestana se identifica como KW e Inmuebles24 cuando hay anuncios externos; las demas categorias conservan los resultados KW. Ambos usan las mismas flechas y paginacion, incluso cuando una pagina contiene resultados de las dos fuentes. Los externos no tienen porcentaje de compatibilidad ni disponibilidad verificada. El logo I24 aparece en la esquina inferior derecha de su foto.

Las nuevas busquedas conservan thumbnail u original_image del resultado organico de Google si pertenece a un CDN permitido. Si falta o falla se muestra Foto no disponible; no se inventan fotos ni se realiza una consulta adicional al abrir tarjetas. Los resultados previos sin miniatura la obtendran en su siguiente renovacion, cuando el proveedor la incluya. La marca de origen usa el logo oficial de https://cloud.info.inmuebles24.com.mx/Plataformas_Inmobiliarias, mostrando solo la marca Inmuebles24 del encabezado mediante CSS.

Cada usuario solo puede consultar sus propios perfiles, incluso mediante la API. Solo se envian requisitos del inmueble, nunca nombres, correos, telefonos ni notas del cliente.

La tarjeta coloca el precio y las caracteristicas en los mismos campos visuales de KW. Extrae unicamente valores explicitos del resumen, con moneda MN/MXN/USD para precios y unidades para recamaras, banos, estacionamientos y superficie. Omite datos ambiguos, cuotas, anticipos y precios desde. No presenta el resumen como descripcion de caracteristicas. Los datos faltantes siguen pendientes de confirmar; el buscador no garantiza fichas completas ni sustituye una integracion autorizada con el portal.

La cuota compartida es de 240 solicitudes por mes calendario UTC. Se reserva antes de cada peticion y no hay reintentos automaticos del proveedor. Al agotarse se detiene la busqueda externa; KW sigue funcionando. El limite y periodo del proveedor tambien aplican. Abrir tarjetas solo lee la cache. Los fallos conservan resultados anteriores.

El servidor filtra los anuncios antes de guardarlos y vuelve a validarlos al consultar los resultados guardados contra el perfil actual. Exige precio positivo entre minimo y maximo inclusivos, moneda identificada igual a la del perfil y operacion identificada igual a la solicitada. Los anuncios con precio desconocido, divisa desconocida, operacion desconocida o montos fuera de rango no se muestran en el carrusel. No se convierten monedas ni se aplica tolerancia al presupuesto. Incluir el importe en Google solo orienta la consulta; la validacion se realiza en KWEB.

Activacion: Perfil comprador, icono Busqueda externa, conectar una clave SerpApi valida y activar. Sin clave no se realizan busquedas. La cola existente tambien se procesara al activar; con muchos perfiles la cuota gratuita puede agotarse pronto.
