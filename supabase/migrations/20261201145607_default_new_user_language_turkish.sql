-- New City Guide accounts start in Turkish. Existing user preferences are untouched.
create or replace function private.cg_init_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.cg_users(id,email,role,payload)
  values (
    new.id,
    coalesce(new.email,''),
    'tourist',
    jsonb_build_object(
      'id',new.id,
      'email',coalesce(new.email,''),
      'role','tourist',
      'name',coalesce(new.raw_user_meta_data->>'full_name','City Guide'),
      'phone','',
      'language','tr',
      'homeAddress',''
    )
  )
  on conflict(id) do nothing;
  return new;
end;
$function$;
