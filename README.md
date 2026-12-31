# Vidriera

Tiendas online con panel propio y cierre de venta por WhatsApp. Un solo proyecto de Firebase atiende a todas: cada cliente tiene su link, su panel y sus datos. Vos entrás a cualquiera con la cuenta maestra.

## Carpetas

- `web/`: página de venta, tiendas, panel del cliente y cuenta maestra (React + Vite)
- `api/`: altas, pedidos, claves y webhook de Meta, para publicar en Vercel
- `whatsapp/`: servicio del agente para los números conectados con QR
- `compartido/`: precios, pedidos, planes y el agente. Lo usan los tres

## Probarlo sin Firebase

```
cd web
npm install
npm run dev
```

Sin `.env` arranca con datos de ejemplo en memoria y un Gemini simulado.

| Dirección | Qué es |
| --- | --- |
| `/` | Página de venta, con el formulario para pedir una tienda |
| `/ejemplo` | Tienda de ejemplo. También `/ejemplo/panel` |
| `/ingresar` | Cada cliente sigue a su panel; vos, a `/admin` |
| `/admin` | Cuenta maestra: pedidos, altas, planes, accesos, pausa y baja |
| `/la-tienda` | La tienda de un cliente |
| `/la-tienda/panel` | Su panel |

## Puesta en marcha

1. En Firebase creá el proyecto, la base de Firestore en `southamerica-east1` y activá Authentication con Email/Contraseña. Alcanza con el plan Spark.
2. Publicá las reglas: `firebase deploy --only firestore`.
3. Registrá una app web y copiá sus datos en `web/.env` (plantilla: `web/.env.ejemplo`).
4. Bajá una clave de cuenta de servicio (Configuración del proyecto › Cuentas de servicio) y guardala como `clave-firebase.json` en la raíz. No se sube al repo.
5. Tu cuenta maestra se crea sola: cargá `CLAVE_MAESTRA` en Vercel (paso 6) y entrá en `/ingresar` con el usuario `admin` y esa contraseña. La primera vez la crea; si después cambiás la variable, la próxima vez que entres con la nueva se actualiza. Una vez adentro podés borrar la variable: la cuenta queda.

   También se puede crear desde tu compu, sin la variable:

   ```
   cd api
   npm install
   GOOGLE_APPLICATION_CREDENTIALS=../clave-firebase.json node herramientas/crear-maestra.js
   ```

6. En Vercel importá el repo y cargá:

   | Variable | Valor |
   | --- | --- |
   | `VITE_FIREBASE_*` | Los cuatro de `web/.env` |
   | `FIREBASE_SERVICE_ACCOUNT` | El contenido de `clave-firebase.json` |
   | `CLAVE_CIFRADO` | Un texto al azar de 32 caracteres o más. Cifra las claves de Gemini y de Meta: si lo cambiás, cada cliente tiene que volver a cargarlas |
   | `CLAVE_MAESTRA` | La contraseña de tu cuenta `admin`, de 8 caracteres o más |

   Después de cargar o cambiar variables hay que volver a publicar: Deployments › los tres puntos del último › Redeploy.

7. En Firebase › Authentication › Configuración › Dominios autorizados sumá el dominio de Vercel.

El plan Hobby de Vercel es solo para uso no comercial.

### Si algo falla

Abrí `https://tu-dominio/api/estado`. Dice si llega a Firestore y qué variables faltan:

| Dice | Qué hacer |
| --- | --- |
| `Falta FIREBASE_SERVICE_ACCOUNT en Vercel` | Cargala con el contenido de `clave-firebase.json` y volvé a publicar |
| `está mal copiada` | Pegá el archivo `.json` entero, desde la primera `{` hasta la última `}` |
| `No existe la base de Firestore` | Creala en Firebase › Firestore Database |
| `firestore: ok` | El servidor está bien. Si el formulario sigue fallando, mirá Vercel › Logs |

Para correr la API en tu compu: `api/.env.ejemplo` a `api/.env` y `npm run dev` en `api/` junto con la web.

## Cliente nuevo

En `/admin`, **Nueva tienda** o **Crear su tienda** desde un pedido. Arranca con las categorías del rubro y 30 días de prueba. Al terminar te muestra el link, el usuario y la contraseña para mandarle.

Lo que carga el cliente:

| Sección | Qué hace |
| --- | --- |
| Ventas | Pedidos de la tienda y del chat, ventas en persona, cobros parciales |
| Chats | Tablero de oportunidades (Pro) |
| Stock | Productos, hasta 4 fotos, opciones, precio de promoción, precio por mayor, costo y unidades. Se cargan y actualizan en lote con una planilla de Excel o CSV; las fotos pegadas en cada fila del Excel también se cargan |
| Caja | Efectivo y cuenta, egresos e ingresos |
| Banners | Carrusel de la portada, con fechas |
| Categorías | Menú de la tienda |
| Apariencia | Logo, cuatro colores y estilo: Material 3 Expressive, Liquid Glass o Neumorphism. Las tiendas nuevas arrancan con Liquid Glass |
| Mi tienda | WhatsApp, dirección, horarios, envíos, pagos y si se compra con cuenta |
| Cobros | Mercado Pago en el carrito, con la cuenta de cada tienda |
| Agente | Gemini, WhatsApp y cómo atiende (Pro) |

**Pausar** deja de mostrar la tienda y no borra nada. **Eliminar** no se puede deshacer.

Las fotos se achican en el navegador y se guardan en Firestore, así no hace falta Storage.

## Envíos

Cada tienda lo configura en **Panel › Envíos** y lo puede apagar ahí mismo. Encendido, el carrito pide el código postal y muestra:

- **Retiro por el local**, si la tienda lo ofrece.
- **Uber Moto**, solo para los códigos postales que cargó la tienda. El comprador lo pide desde su celular con la app de Uber cuando la tienda le avisa que está listo, y lo paga ahí. En Ventas, el pedido tiene el botón **Avisar que está listo**, que le manda por WhatsApp el link de Uber con el retiro y la dirección cargados.
- **Andreani, Correo Argentino y OCA**, a domicilio y a sucursal, con las tarifas de la cuenta de cada tienda. La tienda carga sus datos en el panel; se guardan cifrados en `tiendas/{id}/privado/envios`.

Para Andreani alcanza una cuenta gratuita de andreani.com: en [Integraciones](https://pymes.andreani.com/integraciones/) se elige WooCommerce y se copia el Credential ID. Usa el servicio del plugin oficial de WooCommerce, que no está publicado como API para terceros: si Andreani lo cambia, hay que actualizar `api/transportistas.js`. Con contrato corporativo también se puede cargar el usuario de la API.

Si ninguna empresa responde, queda «Envío a coordinar». Las cotizaciones se guardan 6 horas en memoria y el precio que ve el comprador va firmado con `CLAVE_CIFRADO`: el pedido lo vuelve a comprobar, así nadie puede cambiarlo. El envío elegido sale en el mensaje de WhatsApp y suma al total.

## Cobros con Mercado Pago

Cada tienda conecta su cuenta en **Panel › Cobros** y la plata entra directo ahí. Encendido, al finalizar la compra se elige entre pagar con Mercado Pago o coordinar por WhatsApp. Se apaga en el mismo lugar.

Hay dos formas de conectar:

- **Con un botón.** El cliente entra a Mercado Pago y acepta. Hace falta una aplicación tuya, una sola para todas las tiendas:
  1. En [Tus integraciones](https://www.mercadopago.com.ar/developers/panel/app) creá una aplicación con Checkout Pro.
  2. En los detalles de la aplicación, poné `https://tu-dominio/api/mercadopago` como URL de redireccionamiento y dejá PKCE apagado.
  3. En Credenciales de producción, copiá el Client ID y el Client Secret a `MP_CLIENT_ID` y `MP_CLIENT_SECRET` en Vercel. Después, Redeploy.
- **Con un Access Token.** El cliente crea su propia aplicación y pega el token de producción. Anda sin cargar ninguna variable.

La credencial se guarda cifrada con `CLAVE_CIFRADO` en `tiendas/{id}/privado/mercadopago`. La del botón vence a los 180 días y se renueva sola cuando falta un mes: lo hace la tarea de cada hora, que necesita `CRON_SECRET`, o el primer pago que llegue antes.

El pedido se crea antes de pagar, con el stock reservado. Cuando el pago se acredita queda anotado en Ventas y en Caja, y el pedido sigue en «Por confirmar» hasta que la tienda lo confirme. No hay que configurar webhooks: cada link le dice a Mercado Pago a dónde avisar, y el pago se vuelve a consultar en su API antes de anotarlo. Las devoluciones se hacen desde Mercado Pago y se descuentan solas.

Con una cuenta de prueba Mercado Pago no manda avisos: el pago se anota cuando el comprador vuelve a la tienda.

Usa la API de Preferences. Mercado Pago recomienda Orders para integraciones nuevas, pero ahí los avisos se configuran a mano en cada aplicación. Si hay que cambiar, está todo en `api/mercadopago.js`.

## Avisos

Cada persona los prende en su panel, en la campana. Llegan por pedidos, por pagos online, por chats nuevos o que esperan a una persona, y cuando un pedido deja un producto sin stock o con 5 unidades o menos. Se eligen por dispositivo.

- En Android y en la compu llegan aunque el panel esté cerrado. En iPhone y iPad hay que instalarlo primero desde Safari: Compartir › Agregar a inicio.
- Con el panel abierto salen adentro, sin repetirse en el celular.
- El panel de cada tienda se instala con su nombre y su logo.
- No hay que cargar ninguna variable: las claves se crean solas y quedan en `sistema/push`. Si se borran, hay que volver a prender los avisos en cada dispositivo.
- Los chats con código QR avisan desde el servicio de `whatsapp/`. Al actualizarlo, corré `npm install` antes de `npm start`.

## Planes

Están en `compartido/planes.js`. `precio: null` se muestra como «A consultar»; poné el número y aparece en la página de venta y en `/admin`. La prueba trae lo del Pro. Al vencer no se corta nada sola: en `/admin` figura como **Prueba vencida** y ahí elegís el plan o la pausás.

## El agente

Está en `compartido/agente.js`. Por cada mensaje arma el pedido a Gemini con los datos de la tienda y le da seis herramientas: buscar productos, mostrarlos, cotizar, crear el pedido, anotar al cliente y derivar.

- Los precios y el stock salen de las herramientas. Si la respuesta trae un precio que no salió de ahí, se le pide que la corrija; si insiste, la charla pasa a una persona.
- Las fotos y los audios van a Gemini junto con el mensaje.
- Si alguien queda pensando, le vuelve a escribir entre las 9 y las 21, las veces que diga el panel. Si pide que no le escriban, no insiste.
- Al derivar, deja de contestar y le avisa al vendedor con el resumen. También se corre si respondés desde el panel.
- Si Gemini falla, no contesta: deja la charla marcada para una persona.

Cada cliente usa su clave de Gemini, que se guarda cifrada y no se puede leer desde el navegador. Los modelos están en `compartido/gemini.js`.

### Con código QR

Necesita una compu o un servidor prendido.

```
cd whatsapp
npm install
cp .env.ejemplo .env
npm start
```

`CLAVE_CIFRADO` tiene que ser la misma que en Vercel. Atiende a todas las tiendas con plan Pro, incluidas las nuevas. Cada cliente genera su QR desde Panel › Agente. Con Docker, desde la raíz: `docker build -f whatsapp/Dockerfile .`

No es la vía oficial: WhatsApp puede bloquear el número. Conviene uno dedicado.

### Con la API de Meta

1. En developers.facebook.com creá una app de tipo Empresa con el caso de uso de WhatsApp.
2. En Vercel cargá `META_APP_SECRET` (Configuración de la app › Básica › Clave secreta), `META_VERIFY_TOKEN` (un texto que elijas) y `CRON_SECRET` (otro texto al azar de 16 caracteres o más). Después, Redeploy.
3. En WhatsApp › Configuración de la app, poné `https://tu-dominio/api/whatsapp` como URL de devolución de llamada y el mismo `META_VERIFY_TOKEN`. Suscribí el campo `messages`.
4. Creá un usuario del sistema en la configuración del negocio de Meta y generá un token permanente con los permisos `whatsapp_business_messaging` y `whatsapp_business_management`.
5. En Panel › Agente de la tienda (plan Pro), elegí «API oficial de Meta» y cargá el identificador del número, el de la cuenta de WhatsApp Business y ese token. Al conectar, la cuenta se suscribe sola a los avisos de la app y el panel muestra si Meta los manda a otra dirección.
6. Publicá la app de Meta. Para eso pide la URL de privacidad: `https://tu-dominio/privacidad`.

Meta solo deja escribir libremente hasta 24 horas después del último mensaje del cliente, así que el seguimiento sale antes de ese plazo. `vercel.json` ya lo programa cada hora: solo hace falta `CRON_SECRET`.

## Nombre y datos legales

El nombre, el contacto y los datos del titular están en `web/src/marca/contacto.js`. Los términos y la política de privacidad, en `web/src/legal/Legal.jsx`.

## Pruebas

```
npm --prefix api test
npm --prefix whatsapp test
npm --prefix web run lint
```
