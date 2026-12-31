const EXIGE_MOSTRAR = /^((?!chrome|chromium|android|firefox|edg).)*safari/i.test(self.navigator.userAgent)
const panelDe = (url) => new URL(url, self.location.origin).pathname.split('/').slice(0, 3).join('/')
const enPanel = (ventana, panel) => new URL(ventana.url).pathname.startsWith(panel)
const ventanas = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

const ACCIONES = {
  pedido: [
    { action: 'ver', title: 'Ver pedido' },
    { action: 'whatsapp', title: 'Escribirle' },
  ],
  pago: [{ action: 'ver', title: 'Ver pedido' }],
  chat: [{ action: 'ver', title: 'Contestar' }],
  stock: [{ action: 'ver', title: 'Ver stock' }],
}

async function mostrar(aviso) {
  const panel = panelDe(aviso.url)
  const aLaVista = (await ventanas()).some((v) => v.visibilityState === 'visible' && enPanel(v, panel))
  if (aLaVista && aviso.tipo !== 'prueba' && !EXIGE_MOSTRAR) return
  await self.registration.showNotification(aviso.titulo, {
    body: aviso.detalle,
    icon: aviso.icono,
    badge: '/insignia.png',
    tag: aviso.etiqueta,
    renotify: true,
    timestamp: Date.now(),
    vibrate: [90, 60, 90],
    lang: 'es-AR',
    data: { url: aviso.url, whatsapp: aviso.whatsapp },
    actions: (ACCIONES[aviso.tipo] ?? []).filter((a) => a.action !== 'whatsapp' || aviso.whatsapp),
  })
  await self.navigator.setAppBadge?.().catch(() => {})
}

self.addEventListener('push', (e) => {
  if (e.data) e.waitUntil(mostrar(e.data.json()))
})

async function abrir({ url, whatsapp }, accion) {
  if (accion === 'whatsapp') return self.clients.openWindow(whatsapp)
  const panel = panelDe(url)
  const abierta = (await ventanas()).find((v) => enPanel(v, panel))
  if (!abierta) return self.clients.openWindow(url)
  abierta.postMessage({ irA: url })
  return abierta.focus()
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(abrir(e.notification.data, e.action))
})
