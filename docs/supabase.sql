-- ÉvalEPS : synchronisation wifi des séances en mode élève (Supabase / PostgreSQL)
-- À coller une seule fois dans Supabase : SQL Editor → New query → Run.
--
-- Principe :
-- * le serveur ne reçoit AUCUN nom d'élève : seulement des identifiants techniques et des valeurs saisies ;
-- * les tables sont fermées (RLS sans règle) : on n'y accède que par les fonctions ci-dessous ;
-- * les tablettes peuvent seulement envoyer des saisies dans une séance ouverte ;
-- * seul l'enseignant (secret connu de son appareil uniquement) peut lire, exclure ou fermer une séance ;
-- * une séance expire au bout de 12 h et ses données sont effacées 7 jours plus tard au plus tard.

create table if not exists public.evaleps_seances (
  id uuid primary key,
  secret_hash text not null,
  cree_le timestamptz not null default now(),
  expire_le timestamptz not null,
  fermee boolean not null default false
);

create table if not exists public.evaleps_tablettes (
  seance_id uuid not null references public.evaleps_seances (id) on delete cascade,
  tablette_id text not null check (length(tablette_id) <= 40),
  nom text not null default '' check (length(nom) <= 40),
  observateur_id text check (length(observateur_id) <= 80),
  vu_le timestamptz not null default now(),
  exclue boolean not null default false,
  primary key (seance_id, tablette_id)
);

create table if not exists public.evaleps_saisies (
  seance_id uuid not null references public.evaleps_seances (id) on delete cascade,
  tablette_id text not null,
  eleve_id text not null check (length(eleve_id) <= 60),
  critere_id text not null check (length(critere_id) <= 60),
  essai int not null default 1 check (essai between 1 and 20),
  valeur jsonb,
  saisie_le timestamptz not null,
  observateur_id text,
  recu_le timestamptz not null default now(),
  primary key (seance_id, tablette_id, eleve_id, critere_id, essai)
);
create index if not exists evaleps_saisies_recu on public.evaleps_saisies (seance_id, recu_le);

-- Binômes d'observateurs (« id1+id2 ») : limite portée à 80 caractères. Sans effet sur une base neuve.
alter table public.evaleps_tablettes drop constraint if exists evaleps_tablettes_observateur_id_check;
alter table public.evaleps_tablettes add constraint evaleps_tablettes_observateur_id_check check (length(observateur_id) <= 80);

alter table public.evaleps_seances enable row level security;
alter table public.evaleps_tablettes enable row level security;
alter table public.evaleps_saisies enable row level security;
revoke all on public.evaleps_seances, public.evaleps_tablettes, public.evaleps_saisies from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.evaleps_seances, public.evaleps_tablettes, public.evaleps_saisies from anon, authenticated';
  end if;
end $$;

create or replace function public.evaleps_empreinte(p_secret text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p_secret, ''), 'UTF8')), 'hex') $$;

-- Test de connexion depuis l'application.
create or replace function public.evaleps_ping() returns text
language sql stable as $$ select 'evaleps-ok-1' $$;

-- L'enseignant ouvre une séance (le secret reste sur son appareil, seule son empreinte est stockée).
create or replace function public.evaleps_creer_seance(p_seance uuid, p_secret text, p_duree_heures int default 12)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if length(coalesce(p_secret, '')) < 24 then raise exception 'secret trop court'; end if;
  delete from evaleps_seances where expire_le < now() - interval '7 days';
  insert into evaleps_seances (id, secret_hash, expire_le)
  values (p_seance, evaleps_empreinte(p_secret), now() + make_interval(hours => least(greatest(coalesce(p_duree_heures, 12), 1), 48)))
  on conflict (id) do nothing;
  if not exists (select 1 from evaleps_seances where id = p_seance and secret_hash = evaleps_empreinte(p_secret)) then
    raise exception 'séance inconnue';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Une tablette envoie ses saisies (et signale sa présence, même sans saisie).
create or replace function public.evaleps_envoyer(p_seance uuid, p_tablette text, p_nom text, p_observateur text, p_saisies jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s evaleps_seances;
  n int := 0;
  t evaleps_tablettes;
begin
  select * into s from evaleps_seances where id = p_seance;
  if s.id is null or s.fermee or s.expire_le < now() then return jsonb_build_object('fermee', true); end if;
  if jsonb_typeof(coalesce(p_saisies, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_saisies, '[]'::jsonb)) > 500 then
    raise exception 'saisies invalides';
  end if;
  insert into evaleps_tablettes (seance_id, tablette_id, nom, observateur_id, vu_le)
  values (p_seance, left(p_tablette, 40), left(coalesce(p_nom, ''), 40), left(p_observateur, 80), now())
  on conflict (seance_id, tablette_id) do update set nom = excluded.nom, observateur_id = excluded.observateur_id, vu_le = now()
  returning * into t;
  insert into evaleps_saisies as x (seance_id, tablette_id, eleve_id, critere_id, essai, valeur, saisie_le, observateur_id)
  select p_seance, left(p_tablette, 40), left(e->>'e', 60), left(e->>'k', 60), coalesce((e->>'n')::int, 1), e->'v', (e->>'t')::timestamptz, left(coalesce(e->>'o', p_observateur), 80)
  from jsonb_array_elements(coalesce(p_saisies, '[]'::jsonb)) e
  on conflict (seance_id, tablette_id, eleve_id, critere_id, essai) do update
    set valeur = excluded.valeur, saisie_le = excluded.saisie_le, observateur_id = excluded.observateur_id, recu_le = now()
    where x.saisie_le <= excluded.saisie_le;
  get diagnostics n = row_count;
  return jsonb_build_object('recues', n, 'fermee', false, 'exclue', t.exclue);
end $$;

-- L'enseignant lit l'état de la séance : tablettes connectées et saisies reçues depuis p_depuis.
create or replace function public.evaleps_lire(p_seance uuid, p_secret text, p_depuis timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s evaleps_seances;
begin
  select * into s from evaleps_seances where id = p_seance and secret_hash = evaleps_empreinte(p_secret);
  if s.id is null then raise exception 'séance inconnue'; end if;
  return jsonb_build_object(
    'maintenant', now(),
    'fermee', s.fermee or s.expire_le < now(),
    'tablettes', coalesce((select jsonb_agg(jsonb_build_object('id', tablette_id, 'nom', nom, 'observateur', observateur_id, 'vu', vu_le, 'exclue', exclue,
        'nombre', (select count(*) from evaleps_saisies x where x.seance_id = t.seance_id and x.tablette_id = t.tablette_id)) order by vu_le)
      from evaleps_tablettes t where t.seance_id = p_seance), '[]'::jsonb),
    'saisies', coalesce((select jsonb_agg(jsonb_build_object('tablette', tablette_id, 'e', eleve_id, 'k', critere_id, 'n', essai, 'v', valeur, 't', saisie_le, 'o', observateur_id, 'r', recu_le) order by recu_le)
      from evaleps_saisies x where x.seance_id = p_seance and (p_depuis is null or x.recu_le > p_depuis)), '[]'::jsonb)
  );
end $$;

create or replace function public.evaleps_exclure(p_seance uuid, p_secret text, p_tablette text, p_exclure boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from evaleps_seances where id = p_seance and secret_hash = evaleps_empreinte(p_secret)) then raise exception 'séance inconnue'; end if;
  update evaleps_tablettes set exclue = p_exclure where seance_id = p_seance and tablette_id = p_tablette;
  return jsonb_build_object('ok', true);
end $$;

-- Ferme la séance ; avec p_effacer, supprime aussitôt toutes ses données du serveur.
create or replace function public.evaleps_fermer(p_seance uuid, p_secret text, p_effacer boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from evaleps_seances where id = p_seance and secret_hash = evaleps_empreinte(p_secret)) then raise exception 'séance inconnue'; end if;
  if p_effacer then delete from evaleps_seances where id = p_seance;
  else update evaleps_seances set fermee = true where id = p_seance; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.evaleps_empreinte(text), public.evaleps_ping(), public.evaleps_creer_seance(uuid, text, int),
  public.evaleps_envoyer(uuid, text, text, text, jsonb), public.evaleps_lire(uuid, text, timestamptz),
  public.evaleps_exclure(uuid, text, text, boolean), public.evaleps_fermer(uuid, text, boolean) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'grant execute on function public.evaleps_ping(), public.evaleps_creer_seance(uuid, text, int),
      public.evaleps_envoyer(uuid, text, text, text, jsonb), public.evaleps_lire(uuid, text, timestamptz),
      public.evaleps_exclure(uuid, text, text, boolean), public.evaleps_fermer(uuid, text, boolean) to anon, authenticated';
  end if;
end $$;
