create table public.firmas_avisos_creacion (
  documento_id uuid primary key references public.firmas_documentos(id) on delete cascade,
  creado_at timestamptz not null default now(),
  intentos integer not null default 0,
  proximo_intento timestamptz not null default now(),
  enviado_at timestamptz,
  mensaje_id text,
  contenido jsonb
);
alter table public.firmas_avisos_creacion enable row level security;
revoke all on public.firmas_avisos_creacion from public,anon,authenticated;
grant all on public.firmas_avisos_creacion to service_role;
create policy firmas_avisos_servidor on public.firmas_avisos_creacion for all to service_role using(true) with check(true);
create index firmas_avisos_pendientes on public.firmas_avisos_creacion(proximo_intento) where enviado_at is null and intentos<6;

create function private.firmas_despachar_aviso(p_documento uuid default null) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare secreto text; fila record;
begin
  select decrypted_secret into secreto from vault.decrypted_secrets where name='kw_webhook_secret' limit 1;
  if secreto is null then return; end if;
  for fila in
    select documento_id from public.firmas_avisos_creacion
    where enviado_at is null and intentos<6 and proximo_intento<=now()
      and creado_at>now()-interval '20 hours'
      and (p_documento is null or documento_id=p_documento)
    order by proximo_intento limit 5 for update skip locked
  loop
    update public.firmas_avisos_creacion set intentos=intentos+1,proximo_intento=now()+interval '10 minutes' where documento_id=fila.documento_id;
    perform net.http_post(url:='https://iloetojomzqtadkithtv.supabase.co/functions/v1/firmas-aviso-creacion',
      headers:=jsonb_build_object('Content-Type','application/json','x-webhook-secret',secreto),
      body:=jsonb_build_object('documento_id',fila.documento_id),timeout_milliseconds:=30000);
  end loop;
end; $$;
revoke all on function private.firmas_despachar_aviso(uuid) from public,anon,authenticated;

create function private.firmas_encolar_creacion() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare agregado uuid;
begin
  if new.ambiente<>'produccion' or new.origen not in ('guardado','subido')
    or new.estado<>'pendiente' or new.enviado_at is null or new.weetrust_document_id is null then return new; end if;
  if tg_op='UPDATE' and old.enviado_at is not null then return new; end if;
  insert into public.firmas_avisos_creacion(documento_id) values(new.id)
    on conflict do nothing returning documento_id into agregado;
  if agregado is not null then perform private.firmas_despachar_aviso(agregado); end if;
  return new;
end; $$;
revoke all on function private.firmas_encolar_creacion() from public,anon,authenticated;
create trigger firmas_aviso_creacion after insert or update of enviado_at,estado on public.firmas_documentos
for each row execute function private.firmas_encolar_creacion();
select cron.schedule('firmas-avisos-creacion-reintentos','7,17,27,37,47,57 * * * *','select private.firmas_despachar_aviso();');
