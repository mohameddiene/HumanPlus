-- HUMAN+ : suppression des rappels côté serveur (à exécuter UNE fois : Supabase > Éditeur SQL > Run)

-- 1) Arrête le planificateur qui appelait la fonction chaque minute
do $$ begin perform cron.unschedule('humanplus-send-reminders'); exception when others then null; end $$;

-- 2) Supprime les tables des notifications
drop table if exists public.push_sent;
drop table if exists public.push_subscriptions;
