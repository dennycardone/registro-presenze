-- Database del servizio avvisi (progetto Supabase «agenda-avvisi»). Le tabelle non sono leggibili da fuori:
-- RLS attiva e nessuna regola. Ci lavora solo la funzione «avvisi».
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.utenti_ammessi (utente text primary key);
create table public.chiavi (
  id int primary key default 1 check (id = 1),
  pubblica text not null,
  privata text not null,
  segreto text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
create table public.dispositivi (
  endpoint text primary key,
  utente text not null,
  p256dh text not null,
  auth text not null,
  visto_il timestamptz not null default now()
);
create table public.avvisi (
  id bigint generated always as identity primary key,
  utente text not null,
  quando timestamptz not null,
  titolo text not null,
  corpo text not null default '',
  inviato_il timestamptz
);
create index avvisi_da_inviare on public.avvisi (quando) where inviato_il is null;
create index avvisi_utente on public.avvisi (utente);
create index dispositivi_utente on public.dispositivi (utente);

alter table public.utenti_ammessi enable row level security;
alter table public.chiavi enable row level security;
alter table public.dispositivi enable row level security;
alter table public.avvisi enable row level security;
grant select, insert, update, delete on public.utenti_ammessi, public.chiavi, public.dispositivi, public.avvisi to service_role;

-- Sostituisce gli avvisi futuri. Quelli già scaduti e non ancora partiti restano: li manda il controllo del minuto.
create function public.sostituisci_avvisi(p_utente text, p_lista jsonb) returns integer
language plpgsql set search_path = '' as $$
declare n integer;
begin
  delete from public.avvisi where utente = p_utente and (quando > now() or quando < now() - interval '2 days');
  insert into public.avvisi (utente, quando, titolo, corpo)
    select p_utente, x.quando, left(x.titolo, 200), left(coalesce(x.corpo, ''), 300)
    from jsonb_to_recordset(p_lista) as x(quando timestamptz, titolo text, corpo text)
    where x.quando > now() and x.titolo <> '';
  get diagnostics n = row_count;
  return n;
end $$;

-- Prende gli avvisi da mandare adesso e li segna, così due controlli insieme non li mandano due volte.
create function public.prendi_avvisi() returns setof public.avvisi
language sql set search_path = '' as $$
  update public.avvisi set inviato_il = now()
  where id in (
    select id from public.avvisi
    where inviato_il is null and quando <= now() and quando > now() - interval '1 hour'
    order by quando limit 50 for update skip locked)
  returning *;
$$;

revoke execute on function public.sostituisci_avvisi(text, jsonb) from public, anon, authenticated;
revoke execute on function public.prendi_avvisi() from public, anon, authenticated;
grant execute on function public.sostituisci_avvisi(text, jsonb) to service_role;
grant execute on function public.prendi_avvisi() to service_role;

-- Ogni minuto, se c'è qualcosa da mandare, sveglia la funzione. Una chiamata all'ora parte comunque:
-- i progetti gratuiti vanno in pausa dopo circa 7 giorni senza attività.
select cron.schedule('avvisi', '* * * * *', $$
  select net.http_post(
    url := 'https://ymjebffwkvnnzfqmyumm.supabase.co/functions/v1/avvisi/invia',
    headers := jsonb_build_object('content-type', 'application/json', 'x-segreto', (select segreto from public.chiavi)),
    timeout_milliseconds := 30000)
  where extract(minute from now()) = 0
     or exists (select 1 from public.avvisi where inviato_il is null and quando <= now() and quando > now() - interval '1 hour')
$$);
select cron.schedule('pulizia', '30 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);

-- Allegati delle note: archivio privato, 25 MB a file. Nessuna regola su storage.objects: si passa solo dalla funzione.
insert into storage.buckets (id, name, public, file_size_limit) values ('allegati', 'allegati', false, 26214400);
