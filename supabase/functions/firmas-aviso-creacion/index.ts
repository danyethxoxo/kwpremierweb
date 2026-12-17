import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.117.0'
import { secureServe } from '../_shared/security.ts'
import { enviarCorreo } from '../_shared/mailer.ts'
import { correoCreacion } from './correo.ts'

secureServe({ name: 'firmas-aviso-creacion', auth: 'service', maxBytes: 2048 }, async req => {
  const secreto = Deno.env.get('WEBHOOK_SECRET')
  if (!secreto || req.headers.get('x-webhook-secret') !== secreto) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const id = String(body.documento_id || '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({ error: 'Documento inválido' }, { status: 400 })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: aviso, error: errorAviso } = await admin.from('firmas_avisos_creacion').select('documento_id,enviado_at,contenido').eq('documento_id', id).maybeSingle()
  if (errorAviso) return Response.json({ error: 'No se pudo consultar el aviso' }, { status: 503 })
  if (!aviso || aviso.enviado_at) return Response.json({ ok: true, omitido: true })
  const { data: doc, error: errorDoc } = await admin.from('firmas_documentos').select('id,titulo,firmantes,user_id,estado,origen,ambiente').eq('id', id).single()
  if (errorDoc || !doc) return Response.json({ error: 'No se pudo consultar el documento' }, { status: 503 })
  if (doc.ambiente !== 'produccion' || doc.origen === 'importado') return Response.json({ ok: true, omitido: true })
  if (['cancelado','eliminado','error','borrador','preparando'].includes(doc.estado)) return Response.json({ error: 'El documento no está disponible para firma' }, { status: 409 })
  try {
    let correo = aviso.contenido
    if (!correo) {
      const { data: perfil, error: errorPerfil } = await admin.from('profiles').select('nombre,apellido').eq('id', doc.user_id).maybeSingle()
      if (errorPerfil) throw errorPerfil
      correo = correoCreacion(doc, [perfil?.nombre, perfil?.apellido].filter(Boolean).join(' '))
      // Conservar el mismo payload en reintentos para respetar la idempotencia.
      const { error } = await admin.from('firmas_avisos_creacion').update({ contenido: correo }).eq('documento_id', id).is('contenido', null)
      if (error) throw error
      const { data: persistido, error: errorPersistido } = await admin.from('firmas_avisos_creacion').select('contenido').eq('documento_id', id).single()
      if (errorPersistido || !persistido?.contenido) throw new Error('Aviso no guardado')
      correo = persistido.contenido
    }
    const entrega = await enviarCorreo(correo)
    const { error } = await admin.from('firmas_avisos_creacion').update({ enviado_at: new Date().toISOString(), mensaje_id: entrega?.id || null }).eq('documento_id', id)
    if (error) throw error
    return Response.json({ ok: true })
  } catch {
    console.error('No se pudo enviar el aviso de creación de firma')
    return Response.json({ error: 'El aviso queda pendiente de reintento' }, { status: 503 })
  }
})
