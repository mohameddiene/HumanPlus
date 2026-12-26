-- HUMAN+ Premium : abonnements et essai gratuit (à exécuter UNE fois : Supabase > Éditeur SQL > Run)

alter table public.subscriptions add column if not exists updated_at timestamptz not null default now();
-- Un seul abonnement par utilisateur
create unique index if not exists subscriptions_user_unique on public.subscriptions (user_id);

-- Essai gratuit : une seule fois par compte, durée fixée ICI côté serveur (7 jours).
-- Si tu changes la durée, change aussi trialDays dans premium-config.js (affichage).
create or replace function public.start_trial()
returns json language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from public.subscriptions where user_id = uid) then
    return json_build_object('ok', false, 'reason', 'already_used');
  end if;
  insert into public.subscriptions (user_id, plan, status, current_period_end)
  values (uid, 'trial', 'trialing', now() + interval '7 days');
  return json_build_object('ok', true);
end $$;
revoke all on function public.start_trial() from public, anon;
grant execute on function public.start_trial() to authenticated;

-- Les utilisateurs LISENT leur abonnement (déjà autorisé) mais ne peuvent pas l'écrire :
-- seuls le serveur (paiement) ou toi (SQL) l'activent.

-- Activation manuelle d'un abonné (exemple, remplace l'e-mail et la durée) :
-- insert into public.subscriptions (user_id, plan, status, current_period_end)
-- select id, 'monthly', 'active', now() + interval '30 days' from auth.users where email = 'client@exemple.com'
-- on conflict (user_id) do update set plan = 'monthly', status = 'active',
--   current_period_end = now() + interval '30 days', updated_at = now();
