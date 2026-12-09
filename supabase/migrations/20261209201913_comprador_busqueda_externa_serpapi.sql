-- Piloto de Google/I24: dos consultas por perfil cada 24 horas, sin IA de pago.
create table private.comprador_externo_config (
  usuario uuid primary key references auth.users(id) on delete cascade,
  secreto_id uuid,
  activo boolean not null default false,
  cuota integer not null default 240 check(cuota between 1 and 250)
);
alter table private.comprador_externo_config enable row level security;
revoke all on private.comprador_externo_config from public,anon,authenticated;
insert into private.comprador_externo_config(usuario)
select id from auth.users where lower(email)='dani.guerrero@kwmexico.mx' and deleted_at is null;

create table private.comprador_externo_consumo (
  mes date primary key,
  consultas integer not null default 0 check(consultas>=0)
);
alter table private.comprador_externo_consumo enable row level security;
revoke all on private.comprador_externo_consumo from public,anon,authenticated;

create function private.comprador_externo_piloto(p_usuario uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join private.comprador_externo_config c on c.usuario=u.id
 where u.id=p_usuario and lower(u.email)='dani.guerrero@kwmexico.mx' and u.email_confirmed_at is not null and u.deleted_at is null)
$$;
revoke all on function private.comprador_externo_piloto(uuid) from public,anon;
grant execute on function private.comprador_externo_piloto(uuid) to authenticated,service_role;

create table public.comprador_externo_estados (
 perfil_id uuid primary key references public.perfiles_comprador(id) on delete cascade,
 criterios_hash text not null,
 revision uuid not null default gen_random_uuid(),
 trabajo uuid,
 estado text not null default 'pendiente' check(estado in ('pendiente','procesando','listo','error','limite','pausado')),
 intento_at timestamptz,
 calculado_at timestamptz,
 proxima_revision timestamptz not null default now(),
 consultas integer not null default 0 check(consultas between 0 and 2),
 ultimo_error text,
 criterios_pendientes boolean not null default true
);
create index comprador_externo_proxima on public.comprador_externo_estados(proxima_revision);
create table public.comprador_externo_resultados (
 perfil_id uuid not null references public.perfiles_comprador(id) on delete cascade,
 url text not null check(url ~ '^https://(www\.)?inmuebles24\.com/propiedades/[^?#]+'),
 datos jsonb not null,
 encontrado_at timestamptz not null default now(),
 primary key(perfil_id,url)
);
alter table public.comprador_externo_estados enable row level security;
alter table public.comprador_externo_resultados enable row level security;
revoke all on public.comprador_externo_estados,public.comprador_externo_resultados from public,anon,authenticated;
grant select on public.comprador_externo_estados,public.comprador_externo_resultados to authenticated;
grant all on public.comprador_externo_estados,public.comprador_externo_resultados to service_role;
create policy comprador_externo_estado_propio on public.comprador_externo_estados for select to authenticated using (
 private.comprador_externo_piloto((select auth.uid())) and (select public.mfa_sesion_autorizada()) and
 exists(select 1 from public.perfiles_comprador p where p.id=perfil_id and p.asesor_id=(select auth.uid()))
);
create policy comprador_externo_resultado_propio on public.comprador_externo_resultados for select to authenticated using (
 private.comprador_externo_piloto((select auth.uid())) and (select public.mfa_sesion_autorizada()) and
 exists(select 1 from public.perfiles_comprador p where p.id=perfil_id and p.asesor_id=(select auth.uid()))
);

create function private.comprador_externo_criterios(p jsonb) returns jsonb
language sql immutable set search_path='' as $$
 select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(p) x(k,v)
 where k=any(array['operacion','tipos','moneda','precio_min','precio_max','estado','municipio','municipios',
 'colonias','colonias_seleccionadas','recamaras_min','banos_min','estacionamientos_min','superficie_min'])
$$;
revoke all on function private.comprador_externo_criterios(jsonb) from public,anon,authenticated;

create function private.comprador_externo_encolar() returns trigger
language plpgsql security definer set search_path='' as $$
declare huella text;
begin
 if not private.comprador_externo_piloto(new.asesor_id) then return new; end if;
 huella:=md5(private.comprador_externo_criterios(to_jsonb(new))::text);
 insert into public.comprador_externo_estados(perfil_id,criterios_hash,estado)
 values(new.id,huella,case when new.activo then 'pendiente' else 'pausado' end)
 on conflict(perfil_id) do update set
  criterios_hash=excluded.criterios_hash,
  revision=case when comprador_externo_estados.criterios_hash<>excluded.criterios_hash then gen_random_uuid() else comprador_externo_estados.revision end,
  criterios_pendientes=comprador_externo_estados.criterios_pendientes or comprador_externo_estados.criterios_hash<>excluded.criterios_hash,
  estado=case when not new.activo then 'pausado' when comprador_externo_estados.estado='pausado' or comprador_externo_estados.criterios_hash<>excluded.criterios_hash then 'pendiente' else comprador_externo_estados.estado end;
 -- Cambiar requisitos o pausar no permite saltarse las 24 horas del ultimo intento.
 return new;
end $$;
revoke all on function private.comprador_externo_encolar() from public,anon,authenticated;
create trigger comprador_externo_encolar after insert or update on public.perfiles_comprador
for each row execute function private.comprador_externo_encolar();
insert into public.comprador_externo_estados(perfil_id,criterios_hash,estado)
select id,md5(private.comprador_externo_criterios(to_jsonb(p))::text),case when activo then 'pendiente' else 'pausado' end
from public.perfiles_comprador p where private.comprador_externo_piloto(asesor_id);

-- API interna: solo el servidor puede configurar, tomar trabajos y gastar cuota.
create function public.comprador_externo_backend(p_accion text,p_usuario uuid default null,p_perfil uuid default null,p_datos jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg private.comprador_externo_config; e public.comprador_externo_estados;
 p public.perfiles_comprador; mes_actual date:=date_trunc('month',now() at time zone 'UTC')::date;
 usadas integer; clave text; fila jsonb; conexion jsonb;
begin
 if p_usuario is not null and not private.comprador_externo_piloto(p_usuario) then raise insufficient_privilege using message='Piloto no habilitado'; end if;
 select * into cfg from private.comprador_externo_config limit 1 for update;
 if cfg.usuario is null then raise exception 'Piloto no configurado'; end if;
 if p_accion in ('estado','configurar') and p_usuario is distinct from cfg.usuario then raise insufficient_privilege; end if;
 if p_accion='configurar' then
  clave:=coalesce(p_datos->>'clave','');
  if clave<>'' then
   if clave !~ '^[a-fA-F0-9]{64}$' then raise exception 'Clave de SerpApi invalida'; end if;
   if cfg.secreto_id is null then
    select vault.create_secret(clave,'kw_comprador_serpapi','Busqueda externa del perfil comprador') into cfg.secreto_id;
   else perform vault.update_secret(cfg.secreto_id,clave); end if;
  end if;
  if coalesce((p_datos->>'activo')::boolean,true) and cfg.secreto_id is null then raise exception 'Falta conectar SerpApi'; end if;
  update private.comprador_externo_config set secreto_id=cfg.secreto_id,activo=coalesce((p_datos->>'activo')::boolean,true) where usuario=cfg.usuario;
  return jsonb_build_object('ok',true);
 end if;
 select coalesce(consultas,0) into usadas from private.comprador_externo_consumo where mes=mes_actual;
 conexion:=jsonb_build_object('configurado',cfg.secreto_id is not null,'activo',cfg.activo,'cuota',cfg.cuota,'usadas',coalesce(usadas,0),'intervalo_horas',24,
  'perfiles_activos',(select count(*) from public.perfiles_comprador where asesor_id=cfg.usuario and activo));
 if p_accion='estado' then
  if p_perfil is null then return conexion; end if;
  select * into p from public.perfiles_comprador where id=p_perfil and asesor_id=p_usuario;
  if p.id is null then raise insufficient_privilege; end if;
  select * into e from public.comprador_externo_estados where perfil_id=p.id;
  return conexion||jsonb_build_object('busqueda',to_jsonb(e),'resultados',coalesce((select jsonb_agg(to_jsonb(r) order by (r.datos->>'orden')::integer) from public.comprador_externo_resultados r where r.perfil_id=p.id),'[]'::jsonb));
 end if;
 if p_usuario is not null then raise insufficient_privilege; end if;
 if p_accion='tomar' then
  if not cfg.activo or cfg.secreto_id is null or not private.comprador_externo_piloto(cfg.usuario) then return null; end if;
  if coalesce(usadas,0)>=cfg.cuota then return null; end if;
  select s.* into e from public.comprador_externo_estados s join public.perfiles_comprador c on c.id=s.perfil_id
   where c.activo and c.asesor_id=cfg.usuario and s.proxima_revision<=now()
   order by s.proxima_revision,s.perfil_id limit 1 for update of s skip locked;
  if e.perfil_id is null then return null; end if;
  update public.comprador_externo_estados set estado='procesando',intento_at=now(),proxima_revision=now()+interval '24 hours',
   consultas=0,trabajo=gen_random_uuid(),ultimo_error=null where perfil_id=e.perfil_id returning * into e;
  select * into p from public.perfiles_comprador where id=e.perfil_id;
  return jsonb_build_object('perfil_id',e.perfil_id,'trabajo',e.trabajo,'revision',e.revision,'criterios',private.comprador_externo_criterios(to_jsonb(p)));
 end if;
 select * into e from public.comprador_externo_estados where perfil_id=p_perfil for update;
 if e.perfil_id is null or e.trabajo is distinct from (p_datos->>'trabajo')::uuid or e.revision is distinct from (p_datos->>'revision')::uuid then return jsonb_build_object('obsoleto',true); end if;
 select * into p from public.perfiles_comprador where id=e.perfil_id;
 if not p.activo or p.asesor_id is distinct from cfg.usuario then return jsonb_build_object('obsoleto',true); end if;
 if p_accion='credito' then
  if not cfg.activo or cfg.secreto_id is null or e.consultas>=2 or coalesce(usadas,0)>=cfg.cuota then return jsonb_build_object('permitido',false); end if;
  insert into private.comprador_externo_consumo(mes,consultas) values(mes_actual,1)
   on conflict(mes) do update set consultas=comprador_externo_consumo.consultas+1;
  update public.comprador_externo_estados set consultas=consultas+1 where perfil_id=e.perfil_id;
  select decrypted_secret into clave from vault.decrypted_secrets where id=cfg.secreto_id;
  if clave is null then raise exception 'Conexion no disponible'; end if;
  return jsonb_build_object('permitido',true,'clave',clave);
 end if;
 if p_accion='terminar' then
  if p_datos->>'estado'='listo' then
   if jsonb_typeof(p_datos->'resultados')<>'array' or jsonb_array_length(p_datos->'resultados')>10 then raise exception 'Resultados invalidos'; end if;
   delete from public.comprador_externo_resultados where perfil_id=e.perfil_id;
   for fila in select value from jsonb_array_elements(p_datos->'resultados') loop
    insert into public.comprador_externo_resultados(perfil_id,url,datos) values(e.perfil_id,fila->>'url',fila)
     on conflict(perfil_id,url) do nothing;
   end loop;
   update public.comprador_externo_estados set estado='listo',calculado_at=now(),criterios_pendientes=false,ultimo_error=null where perfil_id=e.perfil_id;
  else
   update public.comprador_externo_estados set estado=case when p_datos->>'estado'='limite' then 'limite' else 'error' end,
    ultimo_error=case when p_datos->>'estado'='limite' then 'Cuota mensual agotada' else 'No se pudo completar la busqueda; se conservan los resultados anteriores' end where perfil_id=e.perfil_id;
  end if;
  return jsonb_build_object('ok',true);
 end if;
 raise exception 'Accion invalida';
end $$;
revoke all on function public.comprador_externo_backend(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.comprador_externo_backend(text,uuid,uuid,jsonb) to service_role;

-- SCHEDULE: no dispara peticiones mientras la conexion no este activa.
create function private.comprador_externo_programar() returns bigint
language plpgsql security definer set search_path='' as $$
declare solicitud bigint; secreto text;
begin
 if not exists(select 1 from private.comprador_externo_config c join public.perfiles_comprador p on p.asesor_id=c.usuario
  join public.comprador_externo_estados e on e.perfil_id=p.id
  where c.activo and c.secreto_id is not null and p.activo and e.proxima_revision<=now()
  and coalesce((select consultas from private.comprador_externo_consumo where mes=date_trunc('month',now() at time zone 'UTC')::date),0)<c.cuota) then return null; end if;
 select decrypted_secret into secreto from vault.decrypted_secrets where name='kw_webhook_secret' limit 1;
 if secreto is null then return null; end if;
 select net.http_post(url:='https://iloetojomzqtadkithtv.supabase.co/functions/v1/comprador-externo',
  headers:=jsonb_build_object('Content-Type','application/json','x-webhook-secret',secreto),body:='{"accion":"procesar"}'::jsonb,timeout_milliseconds:=90000) into solicitud;
 return solicitud;
end $$;
revoke all on function private.comprador_externo_programar() from public,anon,authenticated;
select cron.schedule('kw-comprador-externo','*/15 * * * *','select private.comprador_externo_programar();');
-- El inventario KW sigue su ciclo de 12 horas. El worker existente procesa los pendientes.
select cron.schedule('kw-comprador-refresco-12h','5 6,18 * * *','select public.comprador_marcar_inventario();');
