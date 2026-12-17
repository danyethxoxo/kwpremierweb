import { strict as assert } from 'node:assert'
import { correoCreacion, DESTINATARIO } from '../supabase/functions/firmas-aviso-creacion/correo.ts'

Deno.test('el aviso incluye solamente las ligas de Gustavo y Fernanda, por correo exacto', () => {
  const correo = correoCreacion({ id: 'documento-prueba', titulo: 'Contrato <prueba>', firmantes: [
    { nombre: 'Otro nombre', correo: 'GUSTAVO.SOLARES@KWMEXICO.MX', url_firma: 'https://app.weetrust.mx/sign/gustavo?a=1&b=2' },
    { correo: 'fernanda.pacheco@kwmexico.mx', url_firma: 'https://app.weetrust.mx/sign/fernanda' },
    { nombre: 'Gustavo Solares', correo: 'cliente@example.com', url_firma: 'https://app.weetrust.mx/sign/cliente' },
    { correo: 'gustavo.solares@kwmexico.mx', url_firma: 'https://app.weetrust.mx/sign/duplicado' },
  ] }, 'Asesor & equipo')
  assert.equal(correo.to, DESTINATARIO)
  assert.match(correo.html, /sign\/gustavo\?a=1&amp;b=2/)
  assert.match(correo.html, /sign\/fernanda/)
  assert.match(correo.html, /Contrato &lt;prueba&gt;/)
  assert.match(correo.html, /Asesor &amp; equipo/)
  assert.doesNotMatch(correo.html, /sign\/cliente|sign\/duplicado/)
  assert.equal(correo.idempotencyKey, 'firma-creada/documento-prueba')
})

Deno.test('no crea enlaces para quien no participa ni para quien ya firmo', () => {
  assert.match(correoCreacion({ id: '1', titulo: 'Contrato', firmantes: [] }, '').text, /no están incluidos/)
  const correo = correoCreacion({ id: '2', titulo: 'Contrato', firmantes: [{ correo: 'gustavo.solares@kwmexico.mx', firmado: true, url_firma: 'https://app.weetrust.mx/sign/finalizado' }] }, 'Asesor')
  assert.match(correo.text, /Ya firmó/)
  assert.doesNotMatch(correo.html, /sign\/finalizado/)
})

Deno.test('rechaza ligas ajenas a WeeTrust o con protocolo inseguro', () => {
  for (const url_firma of ['javascript:alert(1)', 'http://app.weetrust.mx/sign/x', 'https://app.weetrust.mx.ejemplo.com/x', 'https://user@app.weetrust.mx/x', '']) {
    const correo = correoCreacion({ id: '1', titulo: 'Contrato', firmantes: [{ correo: 'fernanda.pacheco@kwmexico.mx', url_firma }] }, 'Asesor')
    assert.match(correo.text, /enlace aún no está disponible/)
    assert.doesNotMatch(correo.html, /Abrir enlace de firma/)
  }
})
