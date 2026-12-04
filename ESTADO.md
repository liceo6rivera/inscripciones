# Estado del proyecto

Actualizado: 2 de diciembre de 2026.

## Objetivo

Reemplazar las pestañas de Inscripción SEPTIMOS26 por una aplicación que el usuario pueda mantener desde Visual Studio Code, con Firebase y funcionarios autorizados. Conservar el diseño y las funciones del prototipo de Sites. Minimizar intercambios y no volver a analizar todas las hojas del Excel.

## Completado

- Firma «Hecho por Prof. Marcelo Nuñez» agregada al pie de la aplicación.

- Proyecto Firebase creado: `inscripciones-liceo6-rivera`.
- Aplicación web registrada y configuración pública descargada.
- Copia completa del frontend en esta carpeta. Verificado por inventario UI: ventana «Welcome - Inscripciones (Workspace) - Visual Studio Code» abierta.
- Google Auth y Firestore implementados. Reglas de acceso, salud separada, versiones y duplicados.
- Pasan 2 pruebas de política y 8 pruebas de reglas con el emulador oficial. Compilación correcta. npm audit no informa vulnerabilidades tras fijar @grpc/grpc-js 1.14.7.
- La versión original de Sites sigue disponible y no se modificó.
- No se han importado estudiantes reales a Firebase.
- Publicados: ingreso Google, ingreso/registro con contraseña, verificación de correo, recuperación, botón de solicitar edición y bandeja administrativa de aprobación/rechazo.
- accessRequests guarda pedidos por uid. Crear cuenta no concede acceso a fichas; aprobar asigna editor en una transacción. Salud continúa solo para admin.
- QA navegador: formularios, pedido sin sesión y aprobación ficticia en modo de ejemplo. No se crearon cuentas reales ni se enviaron solicitudes reales durante QA.
- Firebase Hosting y reglas actualizados correctamente con estos cambios.

## Pendiente antes del uso

1. Authentication confirmado por API: Google habilitado con cliente configurado. Correo y contraseña habilitados explícitamente por el nuevo pedido. El paso manual anterior quedó resuelto; no hay traspaso de navegador pendiente.
2. Administración inicial completada con autorización explícita del usuario. El permiso admin activo fue verificado mediante lectura posterior en Firestore. No volver a pedir autorización para esta misma alta.
3. La cuenta propietaria puede ingresar con Google; si ya está en espera, pulsar Revisar mi acceso. La prueba interactiva del ingreso y de una ficha ficticia en la nube sigue pendiente.
4. Antes de estudiantes reales, validación institucional y conservación/respaldos.

## Infraestructura confirmada

- Firestore (default) creado en southamerica-east1 (São Paulo), uid 4db0cf87-6472-4e16-b124-3139bce9e01e. Protección de eliminación activada, freeTier=true. Se confirmó la región en la respuesta oficial de creación.
- Reglas e índices publicados correctamente en esa base.
- Hosting publicado: https://inscripciones-liceo6-rivera.web.app . HTTP 200, título y bundle verificados.
- No se importaron estudiantes reales ni se habilitó facturación.
- Se corrigió una creación automática inicial del CLI en nam5: se comprobó que tenía cero colecciones, se eliminó únicamente ese recurso nuevo y se respetó la espera de cinco minutos para recrear el nombre en Brasil. firebase.json fija ahora la región explícitamente.

## Decisiones

- Proyecto separado de EDUY, TariGuard y Jornada Deportiva.
- Sin Cloud Functions para no exigir Blaze.
- El usuario eligió Brasil por proximidad: `southamerica-east1`. La región también se fija en firebase.json para evitar que el CLI use nam5 por defecto.
- Solo admin lee/escribe salud; editor y viewer no reciben esos documentos.
- Importación reanudable, ficha por ficha; no promete atomicidad de todo el archivo.
- No cambiar ni borrar la base D1 original al migrar.

## Cómo continuar con poco contexto

Abrir esta carpeta, leer README.md y ESTADO.md, consultar `package.json`, realizar el cambio solicitado y pruebas pertinentes. Actualizar aquí lo completado, lo pendiente y cualquier bloqueo. No pegar ni releer toda la conversación.

## Traslado a GitHub Pages solicitado

- Organización verificada: liceo6rivera; cuenta autenticada tiene administración de la organización.
- Repositorio creado y código subido: https://github.com/liceo6rivera/inscripciones . La carpeta local ya es ese repositorio Git, rama main.
- Vite configurado con base relativa y workflow Pages agregado. Compilación correcta.
- Dominio liceo6rivera.github.io autorizado en Firebase Authentication.
- Mantener Firebase Auth/Firestore; no migrar ni borrar datos por cambiar el alojamiento.
- Publicación verificada: GitHub Actions 46982293945 completó build y deploy correctamente (commit cd00bdab7f5dbe33fc9d5fd63f57e002b33ddf4f). URL principal: https://liceo6rivera.github.io/inscripciones/ . HTTP 200 y recursos comprobados.
- Documentación actualizada después del despliegue con [skip ci] para no recompilar sin cambios de aplicación. Firebase Hosting queda como publicación anterior; Sites no se modificó.
