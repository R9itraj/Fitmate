create table refresh_token(id bigint generated always as identity primary key, user_id bigint not null references users on delete cascade,
  token_hash text not null unique, expires_at timestamptz not null, revoked boolean not null default false);
create index on refresh_token(user_id);
create table workout_plan(id bigint generated always as identity primary key, user_id bigint not null references users on delete cascade,
  day_of_week int not null check (day_of_week between 1 and 7), focus text not null, unique(user_id, day_of_week));
