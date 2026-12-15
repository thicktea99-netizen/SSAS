-- Module 5: batch names must be unique (ignoring capitals)
create unique index batches_name_unique
  on batches (lower(btrim(name)));