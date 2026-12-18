alter table user_profile add column calorie_target int, add column protein_target int;
-- approximate values per 100 g (cooked or ready to eat unless noted); estimates, not lab figures
create table food_item(id bigint generated always as identity primary key, name text not null unique,
  kcal numeric not null, protein numeric not null, carbs numeric not null, fat numeric not null);
insert into food_item(name, kcal, protein, carbs, fat) values
('Roti',264,9,50,3),('Rice (cooked)',130,2.7,28,0.3),('Dal (cooked)',116,7,20,1.5),('Paneer',296,18,3.4,23),
('Chicken breast (cooked)',165,31,0,3.6),('Egg (boiled)',155,13,1.1,11),('Curd',61,3.5,4.7,3.3),('Milk',61,3.2,4.8,3.3),
('Oats (dry)',389,17,66,7),('Sattu',413,20,65,7),('Mixed vegetables',65,3,10,1),('Banana',89,1.1,23,0.3),('Whey protein',400,80,8,6);
