-- Module 5: one email per supervisor (supervisors without an email are allowed)
create unique index supervisors_email_unique
  on supervisors (lower(email))
  where email is not null;