-- Backup automático todo dia às 3h (horário de Brasília = 6h UTC).
-- A função "backup" grava no bucket privado "backups" e apaga os de mais de 30 dias.
create extension if not exists pg_cron;
select cron.schedule('backup-diario', '0 6 * * *', $job$
  select net.http_post(
    url := 'https://emagurqtdnjomofmcxtg.supabase.co/functions/v1/backup',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-backup-segredo', (select valor #>> '{}' from public.config_privada where chave = 'backup_segredo')),
    body := '{"acao":"criar"}'::jsonb,
    timeout_milliseconds := 60000);
$job$);
