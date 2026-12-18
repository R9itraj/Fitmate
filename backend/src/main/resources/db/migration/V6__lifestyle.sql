create table walk_log(id bigint generated always as identity primary key, user_id bigint not null references users on delete cascade,
  walked_on date not null, duration_sec int not null, distance_m int not null, kcal_est int);
create index on walk_log(user_id, walked_on);
create table habit(id bigint generated always as identity primary key, user_id bigint not null references users on delete cascade, title text not null);
create table habit_log(id bigint generated always as identity primary key, habit_id bigint not null references habit on delete cascade, day date not null, unique(habit_id, day));
