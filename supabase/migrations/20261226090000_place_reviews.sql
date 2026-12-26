-- Reviews of any place, with or without a booking: one per person and place, which the author can change.
begin;
alter table public.cg_reviews alter column booking_id drop not null;
create unique index if not exists cg_reviews_user_venue_key on public.cg_reviews(user_id, venue_id);
commit;
