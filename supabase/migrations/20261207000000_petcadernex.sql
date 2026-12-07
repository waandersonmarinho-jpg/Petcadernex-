-- =====================================================================
-- PetCadernex — esquema completo do banco (Supabase / PostgreSQL)
-- Rode no SQL Editor do Supabase ou com: supabase db push
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. PERFIS
-- ---------------------------------------------------------------------
-- Dados públicos (nome e foto) — qualquer usuário logado pode ver.
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  tipo        text not null check (tipo in ('tutor','cuidadora','admin')),
  nome        text not null default '',
  foto_url    text,
  created_at  timestamptz not null default now()
);

-- Dados privados — só o próprio usuário vê. Endereço/telefone chegam
-- à outra parte apenas pela função contato_agendamento(), após o pagamento.
create table public.dados_privados (
  id           uuid primary key references public.profiles(id) on delete cascade,
  telefone     text,
  cpf          text,
  cep          text,
  logradouro   text,
  numero       text,
  complemento  text,
  bairro       text,
  cidade       text,
  uf           text,
  lat          double precision,
  lng          double precision,
  updated_at   timestamptz not null default now()
);

-- Dados profissionais da cuidadora.
create table public.cuidadoras (
  profile_id        uuid primary key references public.profiles(id) on delete cascade,
  bio               text default '',
  experiencia_anos  int default 0,
  raio_km           numeric(5,1) not null default 5,
  max_caes_dia      int not null default 3,
  -- como a profissional atua: pet sitter (visita/hospedagem/creche) e/ou dog walker (passeios)
  categorias        text[] not null default '{pet_sitter}'
                    check (categorias <@ array['pet_sitter','dog_walker']::text[] and cardinality(categorias) > 0),
  verificada        boolean not null default false,  -- aprovada pela equipe
  ativa             boolean not null default true,
  nota_media        numeric(3,2) not null default 0,
  total_avaliacoes  int not null default 0,
  tipo_chave_pix    text check (tipo_chave_pix in ('cpf','cnpj','email','telefone','aleatoria')),
  chave_pix         text,
  cnpj              text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),  -- opcional (ex.: MEI)
  razao_social      text,
  -- subconta Woovi (criada pelo servidor com a chave Pix acima); repasses saem para essa chave
  subconta_pix      text,
  subconta_erro     text
);

-- Cria o perfil automaticamente quando alguém se cadastra.
-- O app envia { tipo, nome } em options.data do signUp.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_tipo text := coalesce(new.raw_user_meta_data->>'tipo','tutor');
begin
  if v_tipo not in ('tutor','cuidadora') then v_tipo := 'tutor'; end if;
  insert into profiles (id, tipo, nome)
    values (new.id, v_tipo, coalesce(new.raw_user_meta_data->>'nome', ''));
  insert into dados_privados (id) values (new.id);
  if v_tipo = 'cuidadora' then
    insert into cuidadoras (profile_id) values (new.id);
    if new.raw_user_meta_data ? 'categorias' then
      update cuidadoras set categorias = array(select jsonb_array_elements_text(new.raw_user_meta_data->'categorias'))
      where profile_id = new.id;
    end if;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 2. PETS
-- ---------------------------------------------------------------------
create table public.pets (
  id           uuid primary key default gen_random_uuid(),
  tutor_id     uuid not null references public.profiles(id) on delete cascade,
  nome         text not null,
  raca         text,
  porte        text check (porte in ('mini','pequeno','medio','grande','gigante')),
  nascimento   date,
  peso_kg      numeric(5,2),
  sexo         text check (sexo in ('macho','femea')),
  castrado     boolean default false,
  foto_url     text,
  comportamento text,          -- medos, convivência com outros cães etc.
  rotina       text,           -- horários de comida e passeio
  veterinario  text,           -- nome e telefone do veterinário
  created_at   timestamptz not null default now()
);

create table public.pet_saude (
  id          uuid primary key default gen_random_uuid(),
  pet_id      uuid not null references public.pets(id) on delete cascade,
  tipo        text not null check (tipo in ('vacina','remedio','alergia','vermifugo','outro')),
  descricao   text not null,
  dose        text,
  horario     text,
  data        date,
  proxima     date,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 3. SERVIÇOS E DISPONIBILIDADE
-- ---------------------------------------------------------------------
create table public.servicos (
  id             uuid primary key default gen_random_uuid(),
  cuidadora_id   uuid not null references public.cuidadoras(profile_id) on delete cascade,
  tipo           text not null check (tipo in ('visita','passeio','hospedagem','creche')),
  descricao      text,
  preco_centavos int  not null check (preco_centavos > 0),
  -- visita/passeio/creche: preço por atendimento; hospedagem: preço por diária
  duracao_min    int,
  adicional_pet_centavos int not null default 0, -- valor por cão extra
  ativo          boolean not null default true,
  unique (cuidadora_id, tipo)
);

-- Horários semanais (0 = domingo ... 6 = sábado)
create table public.disponibilidade (
  id            uuid primary key default gen_random_uuid(),
  cuidadora_id  uuid not null references public.cuidadoras(profile_id) on delete cascade,
  dia_semana    smallint not null check (dia_semana between 0 and 6),
  hora_inicio   time not null,
  hora_fim      time not null check (hora_fim > hora_inicio)
);

-- Datas bloqueadas (férias, folga)
create table public.bloqueios (
  id            uuid primary key default gen_random_uuid(),
  cuidadora_id  uuid not null references public.cuidadoras(profile_id) on delete cascade,
  data          date not null,
  motivo        text,
  unique (cuidadora_id, data)
);

-- Cuidadoras "online agora" (botão Ficar online no app Pro).
create table public.cuidadoras_online (
  cuidadora_id  uuid primary key references public.cuidadoras(profile_id) on delete cascade,
  lat           double precision not null,
  lng           double precision not null,
  precisao_m    real,
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. TAXAS, AGENDAMENTOS, PAGAMENTOS, CÓDIGO DE RETIRADA
-- ---------------------------------------------------------------------
-- Taxas da plataforma (uma linha só). Para mudar:
--   update taxas set taxa_cliente_percent = 12 where id = 1;
-- Exemplo com o passeio padrão de R$ 35,00 (40 min):
--   tutor paga 35,00 + 10% (3,50) + taxa do app (2,00) = 40,50
--   profissional recebe 35,00 - 5% (1,75) = 33,25
--   plataforma fica com 3,50 + 2,00 + 1,75 = 7,25
--   menos a tarifa da Woovi (1,50) = 5,75 líquidos
create table public.taxas (
  id                        int primary key default 1 check (id = 1),
  taxa_app_centavos         int not null default 200,   -- fixa por pedido, paga pelo tutor
  taxa_cliente_percent      numeric(5,2) not null default 10, -- sobre o serviço, paga pelo tutor
  taxa_profissional_percent numeric(5,2) not null default 5,  -- descontada do profissional
  preco_minimo_centavos     int not null default 3500,  -- corrida mínima de qualquer serviço
  passeio_preco_padrao_centavos int not null default 3500, -- sugerido ao cadastrar passeio
  passeio_duracao_padrao_min    int not null default 40,
  tarifa_woovi_centavos     int not null default 150,   -- custo do Pix, pago pela plataforma
  atualizado_em             timestamptz not null default now()
);
insert into public.taxas (id) values (1);

-- Corrida mínima: nenhum serviço abaixo de taxas.preco_minimo_centavos
create or replace function public.validar_preco_minimo()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_min int := (select preco_minimo_centavos from taxas where id = 1);
begin
  if new.preco_centavos < v_min then
    raise exception 'O preço mínimo de qualquer serviço é R$ %', replace(to_char(v_min / 100.0, 'FM999990.00'), '.', ',');
  end if;
  return new;
end $$;
create trigger trg_preco_minimo before insert or update of preco_centavos on public.servicos
  for each row execute function public.validar_preco_minimo();

-- ---------------------------------------------------------------------
-- ---------------------------------------------------------------------
create table public.agendamentos (
  id             uuid primary key default gen_random_uuid(),
  tutor_id       uuid not null references public.profiles(id),
  cuidadora_id   uuid not null references public.profiles(id), -- validado em criar_agendamento()
  servico_id     uuid not null references public.servicos(id),
  tipo_servico   text not null,
  pet_ids        uuid[] not null,
  inicio         timestamptz not null,
  fim            timestamptz not null check (fim > inicio),
  -- valores calculados em criar_agendamento() com a tabela "taxas"
  preco_servico_centavos     int not null,  -- preço da profissional
  taxa_cliente_centavos      int not null default 0,
  taxa_app_centavos          int not null default 0,
  taxa_profissional_centavos int not null default 0,
  repasse_centavos           int not null,  -- o que a profissional recebe
  valor_centavos             int not null,  -- total que o tutor paga no Pix
  observacoes    text,
  status         text not null default 'pendente' check (status in
                 ('pendente','aceito','recusado','pago','em_andamento',
                  'concluido','cancelado','disputa')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index on public.agendamentos (tutor_id, inicio desc);
create index on public.agendamentos (cuidadora_id, inicio desc);

create table public.pagamentos (
  id                  uuid primary key default gen_random_uuid(),
  agendamento_id      uuid not null references public.agendamentos(id) on delete cascade,
  correlation_id      text not null unique,          -- id enviado à Woovi
  woovi_charge_id     text,
  valor_centavos      int not null,
  comissao_centavos   int not null,                   -- tudo que fica com a plataforma (bruto)
  tarifa_woovi_centavos int not null default 0,       -- custo do Pix (sai da comissão)
  repasse_centavos    int not null,                   -- valor da profissional
  status              text not null default 'aguardando'
                      check (status in ('aguardando','pago','expirado','estornado')),
  -- retido -> liberado (fim do serviço) -> processando -> creditado (na subconta) -> transferido (Pix enviado)
  repasse_status      text not null default 'retido'
                      check (repasse_status in ('retido','liberado','processando','creditado','transferido','erro','cancelado')),
  repasse_erro        text,
  repasse_em          timestamptz,
  br_code             text,                           -- Pix copia e cola
  qr_code_image       text,
  payment_link        text,
  expira_em           timestamptz,
  pago_em             timestamptz,
  created_at          timestamptz not null default now()
);
create index on public.pagamentos (agendamento_id);

-- Código que o tutor passa para a cuidadora no momento de retirar o cão.
-- Só o tutor consegue ler; a cuidadora apenas valida pela função iniciar_visita().
create table public.codigos_retirada (
  agendamento_id  uuid primary key references public.agendamentos(id) on delete cascade,
  codigo          text not null,
  tentativas      int not null default 0,
  usado_em        timestamptz,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 5. VISITAS, DIÁRIO, GPS, CHAT, AVALIAÇÕES
-- ---------------------------------------------------------------------
create table public.visitas (
  id              uuid primary key default gen_random_uuid(),
  agendamento_id  uuid not null references public.agendamentos(id) on delete cascade,
  check_in        timestamptz not null default now(),
  check_out       timestamptz,
  checkin_lat     double precision,
  checkin_lng     double precision,
  modo_gps        text not null default 'padrao' check (modo_gps in ('padrao','profissional')),
  checklist       jsonb not null default '{}'::jsonb,
  relato          text,
  distancia_m     real,          -- calculado ao finalizar
  created_at      timestamptz not null default now()
);
create index on public.visitas (agendamento_id);

create table public.midias (
  id          uuid primary key default gen_random_uuid(),
  visita_id   uuid not null references public.visitas(id) on delete cascade,
  caminho     text not null,     -- caminho no bucket "visitas"
  tipo        text not null default 'foto' check (tipo in ('foto','video')),
  legenda     text,
  created_at  timestamptz not null default now()
);

-- Pontos de GPS do passeio (acompanhamento ao vivo)
create table public.rastreio (
  id            bigint generated always as identity primary key,
  visita_id     uuid not null references public.visitas(id) on delete cascade,
  lat           double precision not null,
  lng           double precision not null,
  precisao_m    real,
  altitude_m    real,
  velocidade_ms real,
  direcao       real,
  registrado_em timestamptz not null default now()
);
create index on public.rastreio (visita_id, registrado_em);

create table public.mensagens (
  id              uuid primary key default gen_random_uuid(),
  agendamento_id  uuid not null references public.agendamentos(id) on delete cascade,
  remetente_id    uuid not null references public.profiles(id),
  texto           text,
  midia_caminho   text,
  lida            boolean not null default false,
  created_at      timestamptz not null default now()
);
create index on public.mensagens (agendamento_id, created_at);

create table public.avaliacoes (
  agendamento_id  uuid primary key references public.agendamentos(id) on delete cascade,
  cuidadora_id    uuid not null references public.cuidadoras(profile_id),
  tutor_id        uuid not null references public.profiles(id),
  nota            smallint not null check (nota between 1 and 5),
  comentario      text,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. FUNÇÕES AUXILIARES
-- ---------------------------------------------------------------------
-- Distância em km (fórmula de Haversine)
create or replace function public.dist_km(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

create or replace function public.participa_agendamento(p_ag uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from agendamentos a
                where a.id = p_ag and auth.uid() in (a.tutor_id, a.cuidadora_id));
$$;

create or replace function public.participa_visita(p_visita uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from visitas v join agendamentos a on a.id = v.agendamento_id
                where v.id = p_visita and auth.uid() in (a.tutor_id, a.cuidadora_id));
$$;

-- Cuidadora pode ver a ficha do pet quando há agendamento aceito ou posterior
create or replace function public.cuidadora_atende_pet(p_pet uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from agendamentos a
                where a.cuidadora_id = auth.uid() and p_pet = any(a.pet_ids)
                  and a.status in ('aceito','pago','em_andamento','concluido'));
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger trg_ag_updated before update on public.agendamentos
  for each row execute function public.touch_updated_at();

-- Ao confirmar o pagamento, gera o código de retirada de 6 dígitos.
create or replace function public.gerar_codigo_retirada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pago' and old.status is distinct from 'pago' then
    insert into codigos_retirada (agendamento_id, codigo)
    values (new.id, lpad((floor(random() * 1000000))::int::text, 6, '0'))
    on conflict (agendamento_id) do nothing;
  end if;
  return new;
end $$;
create trigger trg_codigo_retirada after update of status on public.agendamentos
  for each row execute function public.gerar_codigo_retirada();

-- Atualiza a nota média da cuidadora
create or replace function public.atualizar_nota()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update cuidadoras c set
    nota_media = coalesce((select round(avg(nota)::numeric, 2) from avaliacoes where cuidadora_id = new.cuidadora_id), 0),
    total_avaliacoes = (select count(*) from avaliacoes where cuidadora_id = new.cuidadora_id)
  where c.profile_id = new.cuidadora_id;
  return new;
end $$;
create trigger trg_nota after insert or update on public.avaliacoes
  for each row execute function public.atualizar_nota();

-- ---------------------------------------------------------------------
-- 7. FUNÇÕES DO APP (RPC)
-- ---------------------------------------------------------------------

-- Busca profissionais (pet sitters e dog walkers) que atendem o ponto, disponíveis na data.
create or replace function public.buscar_cuidadoras(
  p_lat float8, p_lng float8, p_data date default null, p_tipo text default null,
  p_categoria text default null)
returns table (
  id uuid, nome text, foto_url text, bio text, bairro text, cidade text,
  nota_media numeric, total_avaliacoes int, distancia_km numeric,
  preco_a_partir int, tipos text[], online boolean,
  lat_aprox float8, lng_aprox float8, categorias text[], tem_cnpj boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.foto_url, c.bio, d.bairro, d.cidade,
         c.nota_media, c.total_avaliacoes,
         round(dist_km(p_lat, p_lng, d.lat, d.lng)::numeric, 1),
         (select min(s.preco_centavos) from servicos s
            where s.cuidadora_id = c.profile_id and s.ativo
              and (p_tipo is null or s.tipo = p_tipo)),
         (select array_agg(s.tipo) from servicos s where s.cuidadora_id = c.profile_id and s.ativo),
         exists(select 1 from cuidadoras_online o where o.cuidadora_id = c.profile_id
                and o.atualizado_em > now() - interval '5 minutes'),
         -- localização aproximada (~300 m) para o mapa, protege a casa da cuidadora
         round(d.lat::numeric, 3)::float8, round(d.lng::numeric, 3)::float8,
         c.categorias, c.cnpj is not null
  from cuidadoras c
  join profiles p on p.id = c.profile_id
  join dados_privados d on d.id = c.profile_id
  where c.verificada and c.ativa
    and (p_categoria is null or p_categoria = any(c.categorias))
    and d.lat is not null and d.lng is not null
    and dist_km(p_lat, p_lng, d.lat, d.lng) <= c.raio_km
    and exists(select 1 from servicos s where s.cuidadora_id = c.profile_id and s.ativo
               and (p_tipo is null or s.tipo = p_tipo))
    and (p_data is null or (
          exists(select 1 from disponibilidade x where x.cuidadora_id = c.profile_id
                 and x.dia_semana = extract(dow from p_data))
          and not exists(select 1 from bloqueios b where b.cuidadora_id = c.profile_id and b.data = p_data)
          and (select count(*) from agendamentos a where a.cuidadora_id = c.profile_id
               and a.status in ('aceito','pago','em_andamento')
               and p_data between (a.inicio at time zone 'America/Sao_Paulo')::date
                              and (a.fim at time zone 'America/Sao_Paulo')::date) < c.max_caes_dia))
  order by 12 desc, 9 asc;  -- online primeiro, depois mais perto
$$;

-- Cuidadoras online agora perto do tutor (mapa "Online agora")
create or replace function public.cuidadoras_online_proximas(
  p_lat float8, p_lng float8, p_raio_km float8 default 10)
returns table (id uuid, nome text, foto_url text, nota_media numeric,
               lat float8, lng float8, distancia_km numeric, visto_ha_seg int, categorias text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.foto_url, c.nota_media,
         round(o.lat::numeric, 3)::float8, round(o.lng::numeric, 3)::float8,
         round(dist_km(p_lat, p_lng, o.lat, o.lng)::numeric, 1),
         extract(epoch from now() - o.atualizado_em)::int, c.categorias
  from cuidadoras_online o
  join cuidadoras c on c.profile_id = o.cuidadora_id
  join profiles p on p.id = o.cuidadora_id
  where c.verificada and c.ativa
    and o.atualizado_em > now() - interval '5 minutes'
    and dist_km(p_lat, p_lng, o.lat, o.lng) <= p_raio_km
  order by 7;
$$;

-- Perfil público da cuidadora
create or replace function public.perfil_cuidadora(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'nome', p.nome, 'foto_url', p.foto_url,
    'bio', c.bio, 'experiencia_anos', c.experiencia_anos,
    'bairro', d.bairro, 'cidade', d.cidade, 'uf', d.uf,
    'nota_media', c.nota_media, 'total_avaliacoes', c.total_avaliacoes,
    'verificada', c.verificada, 'categorias', c.categorias, 'tem_cnpj', c.cnpj is not null,
    'servicos', coalesce((select jsonb_agg(to_jsonb(s) - 'cuidadora_id' order by s.preco_centavos)
                          from servicos s where s.cuidadora_id = c.profile_id and s.ativo), '[]'),
    'disponibilidade', coalesce((select jsonb_agg(jsonb_build_object('dia', x.dia_semana,
                          'inicio', x.hora_inicio, 'fim', x.hora_fim) order by x.dia_semana, x.hora_inicio)
                          from disponibilidade x where x.cuidadora_id = c.profile_id), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('nota', a.nota,
                          'comentario', a.comentario, 'data', a.created_at, 'tutor', t.nome)
                          order by a.created_at desc)
                          from (select * from avaliacoes where cuidadora_id = c.profile_id
                                order by created_at desc limit 20) a
                          join profiles t on t.id = a.tutor_id), '[]'))
  from cuidadoras c join profiles p on p.id = c.profile_id
  join dados_privados d on d.id = c.profile_id
  where c.profile_id = p_id;
$$;

-- Tutor chama a cuidadora (cria o pedido). O valor é calculado no servidor.
create or replace function public.criar_agendamento(
  p_servico uuid, p_pet_ids uuid[], p_inicio timestamptz, p_fim timestamptz,
  p_obs text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s servicos%rowtype; t taxas%rowtype; v_qtd int; v_unidades int; v_preco int;
  v_tx_cli int; v_tx_pro int; v_id uuid;
begin
  if (select tipo from profiles where id = auth.uid()) <> 'tutor' then
    raise exception 'Apenas tutores podem agendar';
  end if;
  select * into s from servicos where id = p_servico and ativo;
  if not found then raise exception 'Serviço indisponível'; end if;
  v_qtd := coalesce(array_length(p_pet_ids, 1), 0);
  if v_qtd = 0 then raise exception 'Escolha ao menos um pet'; end if;
  if exists(select 1 from unnest(p_pet_ids) pid
            where not exists(select 1 from pets where id = pid and tutor_id = auth.uid())) then
    raise exception 'Pet inválido';
  end if;
  if p_inicio < now() then raise exception 'Escolha uma data futura'; end if;
  -- hospedagem cobra por diária; demais serviços por atendimento
  v_unidades := case when s.tipo = 'hospedagem'
                     then greatest(1, ceil(extract(epoch from (p_fim - p_inicio)) / 86400)::int)
                     else 1 end;
  v_preco := (s.preco_centavos + s.adicional_pet_centavos * (v_qtd - 1)) * v_unidades;

  select * into t from taxas where id = 1;
  v_preco := greatest(v_preco, t.preco_minimo_centavos);  -- corrida mínima
  v_tx_cli := round(v_preco * t.taxa_cliente_percent / 100);
  v_tx_pro := round(v_preco * t.taxa_profissional_percent / 100);

  insert into agendamentos (tutor_id, cuidadora_id, servico_id, tipo_servico, pet_ids,
                            inicio, fim, preco_servico_centavos, taxa_cliente_centavos,
                            taxa_app_centavos, taxa_profissional_centavos, repasse_centavos,
                            valor_centavos, observacoes)
  values (auth.uid(), s.cuidadora_id, s.id, s.tipo, p_pet_ids, p_inicio, p_fim,
          v_preco, v_tx_cli, t.taxa_app_centavos, v_tx_pro, v_preco - v_tx_pro,
          v_preco + v_tx_cli + t.taxa_app_centavos, p_obs)
  returning id into v_id;
  return v_id;
end $$;

-- Cuidadora aceita ou recusa
create or replace function public.responder_agendamento(p_id uuid, p_aceitar boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update agendamentos set status = case when p_aceitar then 'aceito' else 'recusado' end
  where id = p_id and cuidadora_id = auth.uid() and status = 'pendente';
  if not found then raise exception 'Pedido não encontrado ou já respondido'; end if;
end $$;

-- Tutor ou cuidadora cancela (antes de começar)
create or replace function public.cancelar_agendamento(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update agendamentos set status = 'cancelado'
  where id = p_id and auth.uid() in (tutor_id, cuidadora_id)
    and status in ('pendente','aceito','pago');
  if not found then raise exception 'Não é possível cancelar este agendamento'; end if;
  -- se já estava pago, o repasse fica cancelado e o estorno é tratado pelo admin
  update pagamentos set repasse_status = 'cancelado'
  where agendamento_id = p_id and status = 'pago';
end $$;

-- Cuidadora digita o código que o tutor mostrou e inicia a visita/passeio.
create or replace function public.iniciar_visita(
  p_agendamento uuid, p_codigo text, p_lat float8 default null, p_lng float8 default null,
  p_modo_gps text default 'padrao')
returns uuid language plpgsql security definer set search_path = public as $$
declare a agendamentos%rowtype; c codigos_retirada%rowtype; v_id uuid;
begin
  select * into a from agendamentos where id = p_agendamento and cuidadora_id = auth.uid();
  if not found then raise exception 'Agendamento não encontrado'; end if;

  -- hospedagem de vários dias: pode haver novos check-ins com o mesmo agendamento
  if a.status = 'em_andamento' then
    insert into visitas (agendamento_id, checkin_lat, checkin_lng, modo_gps)
    values (a.id, p_lat, p_lng, coalesce(p_modo_gps,'padrao')) returning id into v_id;
    return v_id;
  end if;

  if a.status <> 'pago' then raise exception 'O pagamento ainda não foi confirmado'; end if;

  select * into c from codigos_retirada where agendamento_id = a.id for update;
  if not found then raise exception 'Código não gerado'; end if;
  if c.tentativas >= 5 then raise exception 'Muitas tentativas. Peça ao tutor para falar com o suporte.'; end if;
  if c.codigo <> regexp_replace(coalesce(p_codigo,''), '\D', '', 'g') then
    -- não usa "raise" aqui para a tentativa errada ficar registrada
    update codigos_retirada set tentativas = tentativas + 1 where agendamento_id = a.id;
    return null;  -- o app mostra "Código incorreto"
  end if;

  update codigos_retirada set usado_em = now() where agendamento_id = a.id;
  update agendamentos set status = 'em_andamento' where id = a.id;
  insert into visitas (agendamento_id, checkin_lat, checkin_lng, modo_gps)
  values (a.id, p_lat, p_lng, coalesce(p_modo_gps,'padrao')) returning id into v_id;
  return v_id;
end $$;

-- Encerra a visita. Se p_concluir = true, encerra o agendamento e libera o repasse.
create or replace function public.finalizar_visita(
  p_visita uuid, p_checklist jsonb, p_relato text, p_concluir boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v visitas%rowtype; v_dist real;
begin
  select v2.* into v from visitas v2 join agendamentos a on a.id = v2.agendamento_id
  where v2.id = p_visita and a.cuidadora_id = auth.uid() and v2.check_out is null;
  if not found then raise exception 'Visita não encontrada ou já encerrada'; end if;

  select coalesce(sum(d), 0) into v_dist from (
    select dist_km(lat, lng, lag(lat) over w, lag(lng) over w) * 1000 as d
    from rastreio where visita_id = p_visita and coalesce(precisao_m, 0) <= 50
    window w as (order by registrado_em)) t where d is not null;

  update visitas set check_out = now(), checklist = coalesce(p_checklist, '{}'::jsonb),
                     relato = p_relato, distancia_m = v_dist
  where id = p_visita;

  if p_concluir then
    update agendamentos set status = 'concluido' where id = v.agendamento_id;
    update pagamentos set repasse_status = 'liberado'
    where agendamento_id = v.agendamento_id and status = 'pago' and repasse_status = 'retido';
  end if;
end $$;

-- Contato da outra parte (liberado só depois do pagamento)
create or replace function public.contato_agendamento(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a agendamentos%rowtype; d dados_privados%rowtype; v_outro uuid;
begin
  select * into a from agendamentos where id = p_id and auth.uid() in (tutor_id, cuidadora_id);
  if not found or a.status not in ('pago','em_andamento','concluido') then return null; end if;
  v_outro := case when auth.uid() = a.tutor_id then a.cuidadora_id else a.tutor_id end;
  select * into d from dados_privados where id = v_outro;
  return jsonb_build_object('nome', (select nome from profiles where id = v_outro),
                            'telefone', d.telefone)
      || case when auth.uid() = a.cuidadora_id then jsonb_build_object(
           'endereco', concat_ws(', ', d.logradouro, d.numero, d.complemento, d.bairro,
                                 d.cidade || '/' || d.uf, d.cep),
           'lat', d.lat, 'lng', d.lng) else '{}'::jsonb end;
end $$;

-- Tutor avalia após a conclusão
create or replace function public.avaliar(p_agendamento uuid, p_nota int, p_comentario text)
returns void language plpgsql security definer set search_path = public as $$
declare a agendamentos%rowtype;
begin
  select * into a from agendamentos where id = p_agendamento and tutor_id = auth.uid()
    and status = 'concluido';
  if not found then raise exception 'Só é possível avaliar serviços concluídos'; end if;
  insert into avaliacoes (agendamento_id, cuidadora_id, tutor_id, nota, comentario)
  values (a.id, a.cuidadora_id, a.tutor_id, p_nota, p_comentario)
  on conflict (agendamento_id) do update set nota = excluded.nota, comentario = excluded.comentario;
end $$;

-- ---------------------------------------------------------------------
-- 8. SEGURANÇA (ROW LEVEL SECURITY)
-- ---------------------------------------------------------------------
alter table public.profiles           enable row level security;
alter table public.dados_privados     enable row level security;
alter table public.cuidadoras         enable row level security;
alter table public.pets               enable row level security;
alter table public.pet_saude          enable row level security;
alter table public.servicos           enable row level security;
alter table public.disponibilidade    enable row level security;
alter table public.bloqueios          enable row level security;
alter table public.cuidadoras_online  enable row level security;
alter table public.taxas              enable row level security;
alter table public.agendamentos       enable row level security;
alter table public.pagamentos         enable row level security;
alter table public.codigos_retirada   enable row level security;
alter table public.visitas            enable row level security;
alter table public.midias             enable row level security;
alter table public.rastreio           enable row level security;
alter table public.mensagens          enable row level security;
alter table public.avaliacoes         enable row level security;

-- profiles: nome e foto são públicos para usuários logados; cada um edita o seu
create policy "perfis visiveis" on public.profiles for select to authenticated using (true);
create policy "edita proprio perfil" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid() and tipo = (select p.tipo from public.profiles p where p.id = auth.uid()));

create policy "dados proprios" on public.dados_privados for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- cuidadoras: só a própria lê/edita (público vai pelas funções). Não pode se autoverificar.
create policy "cuidadora le" on public.cuidadoras for select to authenticated using (profile_id = auth.uid());
create policy "cuidadora edita" on public.cuidadoras for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid()
              and verificada = (select c.verificada from public.cuidadoras c where c.profile_id = auth.uid())
              and nota_media = (select c.nota_media from public.cuidadoras c where c.profile_id = auth.uid())
              and total_avaliacoes = (select c.total_avaliacoes from public.cuidadoras c where c.profile_id = auth.uid())
              and subconta_pix is not distinct from (select c.subconta_pix from public.cuidadoras c where c.profile_id = auth.uid()));

-- pets: tutor gerencia; cuidadora vê quando atende
create policy "tutor gerencia pets" on public.pets for all to authenticated
  using (tutor_id = auth.uid()) with check (tutor_id = auth.uid());
create policy "cuidadora ve pets" on public.pets for select to authenticated
  using (public.cuidadora_atende_pet(id));

create policy "tutor gerencia saude" on public.pet_saude for all to authenticated
  using (exists(select 1 from public.pets p where p.id = pet_id and p.tutor_id = auth.uid()))
  with check (exists(select 1 from public.pets p where p.id = pet_id and p.tutor_id = auth.uid()));
create policy "cuidadora ve saude" on public.pet_saude for select to authenticated
  using (public.cuidadora_atende_pet(pet_id));

-- serviços, disponibilidade, bloqueios: leitura pública, escrita da dona
create policy "servicos leitura" on public.servicos for select to authenticated using (true);
create policy "servicos escrita" on public.servicos for all to authenticated
  using (cuidadora_id = auth.uid()) with check (cuidadora_id = auth.uid());
create policy "disp leitura" on public.disponibilidade for select to authenticated using (true);
create policy "disp escrita" on public.disponibilidade for all to authenticated
  using (cuidadora_id = auth.uid()) with check (cuidadora_id = auth.uid());
create policy "bloq leitura" on public.bloqueios for select to authenticated using (true);
create policy "bloq escrita" on public.bloqueios for all to authenticated
  using (cuidadora_id = auth.uid()) with check (cuidadora_id = auth.uid());

-- online: só a própria cuidadora escreve; tutores consultam pela função
create policy "online propria" on public.cuidadoras_online for all to authenticated
  using (cuidadora_id = auth.uid()) with check (cuidadora_id = auth.uid());

-- taxas: todos leem (para mostrar no app); só o admin muda pelo painel do Supabase
create policy "taxas leitura" on public.taxas for select to authenticated using (true);

-- agendamentos: as duas partes leem; mudanças de status só pelas funções
create policy "ag leitura" on public.agendamentos for select to authenticated
  using (auth.uid() in (tutor_id, cuidadora_id));

-- pagamentos: as duas partes leem; escrita só pelo servidor (service role)
create policy "pag leitura" on public.pagamentos for select to authenticated
  using (public.participa_agendamento(agendamento_id));

-- código de retirada: SÓ o tutor vê
create policy "codigo tutor" on public.codigos_retirada for select to authenticated
  using (exists(select 1 from public.agendamentos a where a.id = agendamento_id and a.tutor_id = auth.uid()));

-- visitas
create policy "visitas leitura" on public.visitas for select to authenticated
  using (public.participa_agendamento(agendamento_id));

-- mídias: partes leem; cuidadora adiciona durante a visita
create policy "midias leitura" on public.midias for select to authenticated
  using (public.participa_visita(visita_id));
create policy "midias cuidadora" on public.midias for insert to authenticated
  with check (exists(select 1 from public.visitas v join public.agendamentos a on a.id = v.agendamento_id
                     where v.id = visita_id and a.cuidadora_id = auth.uid() and v.check_out is null));

-- GPS: partes leem; cuidadora grava enquanto a visita está aberta
create policy "rastreio leitura" on public.rastreio for select to authenticated
  using (public.participa_visita(visita_id));
create policy "rastreio cuidadora" on public.rastreio for insert to authenticated
  with check (exists(select 1 from public.visitas v join public.agendamentos a on a.id = v.agendamento_id
                     where v.id = visita_id and a.cuidadora_id = auth.uid() and v.check_out is null));

-- chat
create policy "msg leitura" on public.mensagens for select to authenticated
  using (public.participa_agendamento(agendamento_id));
create policy "msg envio" on public.mensagens for insert to authenticated
  with check (remetente_id = auth.uid() and public.participa_agendamento(agendamento_id));
create policy "msg marcar lida" on public.mensagens for update to authenticated
  using (public.participa_agendamento(agendamento_id) and remetente_id <> auth.uid());

-- avaliações: leitura pública
create policy "aval leitura" on public.avaliacoes for select to authenticated using (true);

-- ---------------------------------------------------------------------
-- 9. ARMAZENAMENTO DE ARQUIVOS
-- ---------------------------------------------------------------------
-- "publico": fotos de perfil e dos pets (pasta = id do usuário)
-- "visitas": fotos das visitas (pasta = id do agendamento), privado
insert into storage.buckets (id, name, public) values ('publico', 'publico', true)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('visitas', 'visitas', false)
  on conflict (id) do nothing;

create policy "publico leitura" on storage.objects for select using (bucket_id = 'publico');
create policy "publico escrita" on storage.objects for insert to authenticated
  with check (bucket_id = 'publico' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "publico atualiza" on storage.objects for update to authenticated
  using (bucket_id = 'publico' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "visitas leitura" on storage.objects for select to authenticated
  using (bucket_id = 'visitas' and public.participa_agendamento(((storage.foldername(name))[1])::uuid));
create policy "visitas escrita" on storage.objects for insert to authenticated
  with check (bucket_id = 'visitas' and public.participa_agendamento(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------------
-- 10. TEMPO REAL (chat, GPS, diário, status, pagamento)
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.mensagens, public.rastreio, public.midias, public.visitas,
  public.agendamentos, public.pagamentos;

-- Acesso das tabelas pela API do Supabase (a segurança real fica nas regras RLS acima).
-- Necessário quando o projeto é criado sem "Grant API access to new tables automatically".
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Permissões de execução das funções
grant execute on function public.buscar_cuidadoras, public.cuidadoras_online_proximas,
  public.perfil_cuidadora, public.criar_agendamento, public.responder_agendamento,
  public.cancelar_agendamento, public.iniciar_visita, public.finalizar_visita,
  public.contato_agendamento, public.avaliar to authenticated;
