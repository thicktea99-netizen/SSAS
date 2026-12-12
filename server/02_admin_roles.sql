-- Module 3: admin roles
alter table admins
  add column role text not null default 'ThickDev'
  check (role in ('root', 'ThickDev'));