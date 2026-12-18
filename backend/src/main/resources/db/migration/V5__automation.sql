alter table reminder add column label text;
create table reminder_state(id bigint generated always as identity primary key, reminder_id bigint not null references reminder on delete cascade,
  day date not null, status text not null, snoozed_until timestamptz, unique(reminder_id, day));
create table meal_prep(id bigint generated always as identity primary key, user_id bigint not null references users on delete cascade,
  title text not null, prep_time time not null, duration_min int not null, ingredients text, instructions text);
create index on meal_prep(user_id, prep_time);
