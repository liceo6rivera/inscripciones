# Inscripciones · Liceo 6 Rivera

Sitio completo para Visual Studio Code: formularios, lista, importación de Excel, impresión, seguimiento, permisos y conexión a Firebase. No contiene estudiantes reales precargados.

## Empezar

Abre `Inscripciones.code-workspace`. En Terminal → Nueva terminal:

```powershell
npm install
npm run dev
```

Abre `http://127.0.0.1:5174/#demo` para explorar con datos ficticios. Para utilizar Firebase abre la misma dirección sin `#demo` e ingresa con Google. El frontend conserva el diseño de Sites, pero este proyecto no utiliza su backend ni su base D1.

## Estado y siguiente paso

Lee **ESTADO.md** antes de continuar. El proyecto Firebase es `inscripciones-liceo6-rivera`. La configuración web pública ya está en `public/firebase-config.js`; no es una clave de administración. No compartas claves privadas de cuentas de servicio.

Firestore ya está creado en São Paulo (southamerica-east1), con reglas publicadas. El sitio está en https://inscripciones-liceo6-rivera.web.app . Google y correo/contraseña están habilitados. La administración inicial ya se configuró con autorización explícita y se verificó en Firestore. Un inicio de sesión de Google por sí solo no concede acceso a las fichas.

## Primera administración

Después de crear Firestore y publicar las reglas, en su consola crea la colección `staff`. El ID del documento debe ser el correo de Google exacto y en minúsculas. Para la cuenta propietaria prevista: `[correo propietario reservado]`.

Campos del documento:

| Campo | Tipo | Valor |
| --- | --- | --- |
| email | string | El mismo correo del ID |
| role | string | admin |
| active | boolean | true |

Esta creación inicial se realiza con permisos de propietario en Firebase Console, nunca desde un formulario abierto. Después, Administración permite autorizar otros funcionarios. Las reglas impiden modificar el acceso del correo propietario indicado y el acceso propio; cualquier cambio del propietario debe hacerse deliberadamente en consola y en las reglas.

## Dónde modificar cada parte

| Archivo | Contenido |
| --- | --- |
| `public/index.html` | Pantallas y diálogos |
| `public/styles.css` | Diseño y adaptación móvil |
| `public/app.js` | Formularios, filtros, impresión e importación |
| `public/schema.js` | Campos de la ficha |
| `public/importer.js` | Lectura del Excel original y respaldos |
| `public/store.js` | Estado de la interfaz y vista de ejemplo |
| `public/firebase-backend.js` | Google Auth, Firestore, guardado y cambios en vivo |
| `public/data-policy.js` | Separación de salud y validaciones |
| `firestore.rules` | Permisos reales aplicados por Firebase |

## Datos y permisos

- `students`: ficha general. Consulta para funcionarios activos; edición para editor/admin.
- `health`: información de salud separada. Solo admin puede leer o escribir.
- `staff`: correos autorizados y roles. No existe autorregistro.
- `documents`: reserva única por documento normalizado y año lectivo. Archivar mantiene la reserva.
- `audit`: registro inmutable de cambios, con actor y fecha del servidor. No registra consultas ni constituye una auditoría institucional completa.

Cada guardado es una transacción: ficha, reserva y auditoría se confirman juntas. Se rechazan versiones antiguas. Una importación guarda **una ficha por vez** para respetar los límites de reglas de Firestore: si se interrumpe, se conservan las confirmadas y se reintentan únicamente las pendientes. No se sobrescriben duplicados. La importación con datos de salud requiere admin.

Firestore mantiene caché solo en memoria; Auth conserva la sesión durante la sesión del navegador. Los datos ficticios no se guardan. No escribir datos médicos en notas generales o actuaciones: esos textos los leen todos los funcionarios autorizados.

## Pruebas y publicación

```powershell
npm test
npm run test:rules
npm run build
firebase deploy --only firestore:rules,firestore:indexes,hosting --project inscripciones-liceo6-rivera
```

Las pruebas de reglas usan el emulador oficial y datos ficticios; necesitan Java y Firebase CLI. No tocan la base real. El despliegue se realiza solamente después de crear la base y comprobar Auth y la primera administración. Hosting sirve la interfaz; la protección de los registros está en Auth y las reglas, no en ocultar la URL.

No se usa Cloud Functions ni se requiere activarla. Los servicios tienen cuotas y planes de Firebase; no se ha habilitado facturación. Configura presupuestos si en el futuro eliges un plan de pago.

Para probar toda la aplicación sin nube: `npm run emulators` y, en otra terminal, define `$env:VITE_USE_EMULATORS='true'` antes de `npm run dev`. Crea el personal ficticio en la UI local del emulador. No actives esa variable al compilar producción.

## Límites antes del uso institucional

Debe validarse el alojamiento y tratamiento de datos de menores con la institución. Quedan por acordar conservación, eliminación, copias periódicas y restauración. El botón de respaldo descarga datos completos de administración: proteger ese archivo. No importar datos reales hasta tener resuelta la validación correspondiente.

## Trabajar con mensajes cortos

Pide una modificación concreta: «En esta carpeta, cambia X, conserva Y, ejecuta las pruebas pertinentes y actualiza ESTADO.md». No hace falta volver a pegar este chat. Ejecutar `npm run dev`, completar pasos de consola y comunicar el mensaje exacto de un error permite avanzar con menos intercambios. Se evita repetir búsquedas y pruebas sin nuevos cambios.

## Ingreso y solicitudes de edición

Google y correo/contraseña están habilitados en Firebase Authentication. La pantalla permite ingresar, crear cuenta, verificar correo y recuperar contraseña. Las contraseñas se gestionan con Firebase Auth; nunca se guardan en Firestore ni en el código.

El botón «Solicitar acceso de edición» está visible en el ingreso y para cuentas de consulta. Primero se inicia sesión; si se creó una cuenta con contraseña hay que verificar el correo. La solicitud queda en `accessRequests/{uid}` con estado pendiente. Crear una cuenta o solicitar acceso no concede lectura de fichas.

Administración muestra un contador y las solicitudes pendientes en vivo. «Aprobar edición» concede editor y cambia la solicitud a aprobada en una misma transacción; «Rechazar» mantiene el acceso cerrado. El solicitante recibe los cambios de estado en la página. No se envían invitaciones ni correos de aprobación desde el panel. La verificación y recuperación de contraseña sí usan los correos de Firebase cuando el usuario los solicita.

Las solicitudes no crean al primer administrador. La administración inicial ya está configurada y verificada (ver ESTADO.md). Las pruebas de reglas incluyen intentos de autoaprobación, identidad falsa, acceso mientras se espera y protección de salud después de aprobar edición.

## Alojamiento principal: GitHub Pages

La publicación principal se configura en https://liceo6rivera.github.io/inscripciones/ . Firebase se mantiene para Authentication y Firestore en São Paulo. Cambiar alojamiento no copia ni borra las fichas. El dominio liceo6rivera.github.io está autorizado en Firebase Authentication.

El workflow `.github/workflows/pages.yml` instala dependencias, ejecuta pruebas de política, compila y publica con cada push a main. Solo el frontend compilado de dist se publica en Pages. Los cambios de firestore.rules se prueban con el emulador y se despliegan por separado con Firebase CLI; el workflow no incluye credenciales de administración Firebase.

El repositorio contiene código y datos ficticios de pruebas, nunca registros reales ni respaldos. Para trabajar: editar en VS Code, hacer commit y push. La configuración Vite usa rutas relativas para funcionar bajo /inscripciones/ y en la versión de Firebase Hosting.
