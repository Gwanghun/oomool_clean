-- 청소 당번 뽑기 웹 게임 DB 스키마
-- Supabase에서 실행하세요

-- 게임 방 (월별 1개)
create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,       -- 6자리 입장 코드 (예: "AB12CD")
  month text not null,             -- "2026-04" 형식
  host_nickname text not null,
  status text not null default 'waiting',  -- waiting | playing | done
  ladder_data jsonb,               -- 생성된 사다리 구조 (JSON)
  created_at timestamptz default now()
);

-- 참여자
create table participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade not null,
  nickname text not null,
  avatar_color text not null default '#6366f1',
  is_host boolean not null default false,
  gender text,                           -- 'male' | 'female' | null
  joined_at timestamptz default now()
);

-- 청소 구역 (방마다 최대 9개)
create table zones (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade not null,
  name text not null,
  "order" int not null,
  is_restricted boolean not null default false,  -- true: 남성 배정 제외 (밀대 계열)
  created_at timestamptz default now()
);

-- 배정 결과
create table assignments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade not null,
  participant_id uuid references participants(id) on delete cascade not null,
  zone_id uuid references zones(id) on delete cascade not null,
  created_at timestamptz default now(),
  unique(room_id, participant_id),
  unique(room_id, zone_id)
);

-- Realtime 활성화
alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table participants;
alter publication supabase_realtime add table assignments;

-- Realtime filter(room_id=eq.xxx)가 작동하려면 FULL이 필수
-- DEFAULT(d)이면 필터 구독이 이벤트를 아예 수신하지 못함
alter table rooms replica identity full;
alter table participants replica identity full;
alter table assignments replica identity full;

-- RLS 비활성화 (사내 툴이므로 단순화)
alter table rooms disable row level security;
alter table participants disable row level security;
alter table zones disable row level security;
alter table assignments disable row level security;
