# Busqueda externa del perfil comprador

Una conexion SerpApi de KWEB sirve a todas las cuentas verificadas. Solo el responsable de la conexion puede guardar o cambiar la clave y activar el servicio. La clave permanece en Vault y nunca se entrega al navegador.

Al guardar un perfil, el trigger lo encola automaticamente. El worker procesa un perfil por minuto, en orden de vencimiento. Google se consulta hasta dos veces por perfil cada 24 horas; las ediciones no permiten saltarse ese intervalo. KW conserva su refresco cada 12 horas.

Al abrir las propiedades compatibles, el mismo panel muestra las tarjetas de KW y una seccion Google / Inmuebles24. Cada usuario solo puede consultar sus propios perfiles, incluso mediante la API. Los anuncios externos son candidatos sin porcentaje de compatibilidad ni disponibilidad verificada; no se inventan precios o fotos. Solo se envian requisitos del inmueble, nunca nombres, correos, telefonos ni notas del cliente.

La cuota compartida es de 240 solicitudes por mes calendario UTC. Se reserva antes de cada peticion y no hay reintentos automaticos del proveedor. Al agotarse se detiene la busqueda externa; KW sigue funcionando. El limite y periodo del proveedor tambien aplican. Abrir tarjetas solo lee la cache. Los fallos conservan resultados anteriores.

Activacion: Perfil comprador, icono Busqueda externa, conectar una clave SerpApi valida y activar. Sin clave no se realizan busquedas. La cola existente tambien se procesara al activar; con muchos perfiles la cuota gratuita puede agotarse pronto.
