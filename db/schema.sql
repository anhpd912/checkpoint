create table if not exists public.tra_cuu_logs (
  id           bigint generated always as identity primary key,
  so_bao_danh  text        not null,
  diem_thi     text,               -- raw origin score string, nullable on failure
  ho_ten       text,
  message      text,               -- origin error/message when lookup failed
  success      boolean     not null default false,
  created_at   timestamptz not null default now()
);

create index if not exists tra_cuu_logs_so_bao_danh_idx on public.tra_cuu_logs (so_bao_danh);
create index if not exists tra_cuu_logs_created_at_idx  on public.tra_cuu_logs (created_at desc);
