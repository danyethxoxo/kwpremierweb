import { escaparHtml, plantillaCorreo } from '../_shared/mailer.ts'

export const DESTINATARIO = 'dani.guerrero@kwmexico.mx'
const EQUIPO = new Map([
  ['gustavo.solares@kwmexico.mx', 'Gustavo Solares Campos'],
  ['fernanda.pacheco@kwmexico.mx', 'María Fernanda Pacheco'],
])

type Firmante = { correo?: string; nombre?: string; url_firma?: string; firmado?: boolean }

export function correoCreacion(documento: { titulo: string; id: string; firmantes?: Firmante[] }, asesor: string) {
  const titulo = String(documento.titulo || 'Documento sin título')
  const vistos = new Set<string>()
  const seleccionados = (Array.isArray(documento.firmantes) ? documento.firmantes : []).filter(f => {
    const correo = String(f.correo || '').trim().toLowerCase()
    if (!EQUIPO.has(correo) || vistos.has(correo)) return false
    vistos.add(correo)
    return true
  })
  const textos: string[] = []
  const bloques = seleccionados.map(f => {
    const nombre = EQUIPO.get(String(f.correo).trim().toLowerCase())!
    let enlace = ''
    try {
      const url = new URL(String(f.url_firma || ''))
      if (url.protocol === 'https:' && url.hostname === 'app.weetrust.mx' && !url.username && !url.password && !url.port) enlace = url.href
    } catch { /* El correo informa si el proveedor no entrego una liga valida. */ }
    const estado = f.firmado ? 'Ya firmó.' : !enlace ? 'El enlace aún no está disponible. Consúltalo en la plataforma.' : ''
    textos.push(nombre + ': ' + (estado || enlace))
    return `<p style="margin:0 0 18px"><strong>${escaparHtml(nombre)}</strong><br>${estado ? escaparHtml(estado) : `<a href="${escaparHtml(enlace)}" style="color:#CE011F">Abrir enlace de firma</a>`}</p>`
  }).join('')
  const liga = 'https://kweb.com.mx/hub/firmas.html'
  const contenido = `Documento: ${titulo}\nCreado por: ${asesor || 'Usuario de KWEB'}`
  const sinEnlaces = 'Gustavo y Fernanda no están incluidos como firmantes en este documento.'
  return {
    to: DESTINATARIO,
    subject: 'Nuevo documento para firma digital: ' + titulo,
    html: plantillaCorreo({ intro: 'Hola Daniel,', title: 'Nuevo documento para firma digital', content: contenido,
      bodyHtml: bloques || `<p>${sinEnlaces}</p>`, actionLabel: 'Ver en la plataforma', actionUrl: liga }),
    text: `Hola Daniel,\n\nNuevo documento para firma digital\n${contenido}\n\n${textos.join('\n\n') || sinEnlaces}\n\nVer en la plataforma: ${liga}`,
    idempotencyKey: 'firma-creada/' + documento.id,
  }
}
