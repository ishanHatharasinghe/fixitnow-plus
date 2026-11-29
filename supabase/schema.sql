create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'seeker' check (role in ('seeker', 'service_provider', 'admin')),
  "displayName" text not null default '',
  "firstName" text not null default '',
  "lastName" text not null default '',
  "photoURL" text not null default '',
  "profilePicture" text not null default '',
  "coverImage" text not null default '',
  "phoneNumber" text not null default '',
  bio text not null default '',
  address jsonb not null default '{}'::jsonb,
  street text not null default '',
  city text not null default '',
  state text not null default '',
  division text not null default '',
  country text not null default '',
  "postalCode" text not null default '',
  "availableServices" text[] not null default '{}',
  services text[] not null default '{}',
  "userType" text not null default 'individual',
  "businessName" text,
  "businessRegistrationNumber" text,
  "verification_status" text not null default 'pending'
    check ("verification_status" in ('pending', 'approved', 'rejected')),
  "isVerified" boolean not null default false,
  "isActive" boolean not null default true,
  availability jsonb not null default '{}'::jsonb,
  "workingHours" jsonb not null default '{}'::jsonb,
  education jsonb not null default '[]'::jsonb,
  certifications jsonb not null default '[]'::jsonb,
  experience jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  "socialLinks" jsonb not null default '{}'::jsonb,
  status text not null default 'active',
  "isAdminViewed" boolean not null default false,
  "adminViewedAt" timestamptz,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create or replace function public.current_user_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create table if not exists public.profile_private (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  nic text not null default '',
  "idNumber" text not null default '',
  "idType" text not null default '',
  "idFrontImage" text not null default '',
  "idBackImage" text not null default '',
  "updatedAt" timestamptz not null default now()
);

drop function if exists public.check_email_availability(text);
create or replace function public.check_email_availability(p_email text)
returns table(account_exists boolean, account_role text)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  normalized_email text := lower(trim(coalesce(p_email, '')));
  found_role text;
begin
  if normalized_email = '' then
    return query select false, null::text;
    return;
  end if;

  select p.role
  into found_role
  from public.profile_private pp
  join public.profiles p on p.id = pp.id
  where lower(trim(pp.email)) = normalized_email
  limit 1;

  if found_role is null then
    select p.role
    into found_role
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(trim(coalesce(u.email, ''))) = normalized_email
    limit 1;
  end if;

  if found_role is null then
    return query select false, null::text;
  else
    return query select true, found_role;
  end if;
end;
$$;

revoke all on function public.check_email_availability(text) from public;
grant execute on function public.check_email_availability(text) to anon, authenticated;

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if session_user in ('postgres', 'service_role')
    or coalesce(auth.role(), '') = 'service_role'
    or public.current_user_is_admin() then
    return new;
  end if;

  if old.role is distinct from new.role then
    if old.role = 'seeker' and new.role = 'service_provider' then
      new."verification_status" := 'pending';
      new."isVerified" := false;
    else
      raise exception 'Only an administrator can change this account role';
    end if;
  end if;

  if old."verification_status" is distinct from new."verification_status"
    or old."isVerified" is distinct from new."isVerified"
    or old."isActive" is distinct from new."isActive"
    or old.status is distinct from new.status
    or old."isAdminViewed" is distinct from new."isAdminViewed"
    or old."adminViewedAt" is distinct from new."adminViewedAt" then
    raise exception 'Only an administrator can change account approval fields';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
before update on public.profiles
for each row execute function public.protect_profile_privileges();

create or replace function public.notify_profile_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  provider_name text;
begin
  if tg_op = 'UPDATE'
    and (
      old."verification_status" is distinct from new."verification_status"
      or old."isVerified" is distinct from new."isVerified"
    )
    and new."verification_status" in ('approved', 'rejected') then
    provider_name := coalesce(nullif(trim(new."displayName"), ''), 'Provider');
    insert into public.notifications (
      "recipientId", type, title, message, read
    ) values (
      new.id,
      case when new."verification_status" = 'approved'
        then 'provider_verified' else 'provider_rejected' end,
      case when new."verification_status" = 'approved'
        then 'Account Verified' else 'Provider Verification Rejected' end,
      case when new."verification_status" = 'approved'
        then 'Congratulations ' || provider_name || ', your provider account has been verified and you can now create posts.'
        else 'Your provider verification request was rejected. Please check the admin feedback or resubmit after making the required changes.' end,
      false
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_profile_verification on public.profiles;
create trigger notify_profile_verification
after update on public.profiles
for each row execute function public.notify_profile_verification();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  full_name text;
begin
  requested_role := case
    when new.raw_user_meta_data ->> 'role' = 'service_provider' then 'service_provider'
    else 'seeker'
  end;
  full_name := coalesce(
    new.raw_user_meta_data ->> 'displayName',
    new.raw_user_meta_data ->> 'full_name',
    ''
  );

  insert into public.profiles (id, role, "displayName", "firstName", "lastName", "photoURL", "profilePicture", "phoneNumber", bio, address, services, "availableServices", "userType", "businessName", "businessRegistrationNumber", availability, "workingHours", "verification_status", "isVerified")
  values (
    new.id,
    requested_role,
    full_name,
    coalesce(new.raw_user_meta_data ->> 'firstName', ''),
    coalesce(new.raw_user_meta_data ->> 'lastName', ''),
    coalesce(new.raw_user_meta_data ->> 'photoURL', new.raw_user_meta_data ->> 'avatar_url', ''),
    coalesce(new.raw_user_meta_data ->> 'photoURL', new.raw_user_meta_data ->> 'avatar_url', ''),
    coalesce(new.raw_user_meta_data ->> 'phoneNumber', ''),
    coalesce(new.raw_user_meta_data ->> 'bio', ''),
    coalesce(new.raw_user_meta_data -> 'address', '{}'::jsonb),
    coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data -> 'services')), '{}'),
    coalesce(array(select jsonb_array_elements_text(new.raw_user_meta_data -> 'services')), '{}'),
    coalesce(new.raw_user_meta_data ->> 'userType', 'individual'),
    new.raw_user_meta_data ->> 'businessName',
    new.raw_user_meta_data ->> 'businessRegistrationNumber',
    coalesce(new.raw_user_meta_data -> 'availability', '{}'::jsonb),
    coalesce(new.raw_user_meta_data -> 'workingHours', '{}'::jsonb),
    case when requested_role = 'service_provider' then 'pending' else 'approved' end,
    false
  )
  on conflict (id) do nothing;

  insert into public.profile_private (id, email, nic, "idNumber", "idType")
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'idNumber', ''),
    coalesce(new.raw_user_meta_data ->> 'idNumber', ''),
    coalesce(new.raw_user_meta_data ->> 'idType', '')
  )
  on conflict (id) do update set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  category text not null default '',
  specializations text,
  location text not null default '',
  "specificCities" text,
  "travelDistance" text,
  "pricingModel" text,
  description text,
  keywords text,
  checklist text[] not null default '{}',
  "clientMaterials" text not null default '',
  "timeFromHour" text not null default '',
  "timeFromAmPm" text not null default '',
  "timeToHour" text not null default '',
  "timeToAmPm" text not null default '',
  "availableDays" text[] not null default '{}',
  "startingPrice" text,
  "inspectionFee" text,
  emergency text not null default '',
  "ownerName" text not null default '',
  "ownerAddress" text,
  nic text,
  mobile text not null default '',
  email text not null default '',
  images text[] not null default '{}',
  pdf text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'draft')),
  "serviceProviderId" uuid not null references auth.users(id) on delete cascade,
  "isAdminViewed" boolean not null default false,
  "adminViewedAt" timestamptz,
  "rejectionReason" text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create or replace function public.protect_post_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status is distinct from new.status and not public.current_user_is_admin()
    and session_user not in ('postgres', 'service_role')
    and coalesce(auth.role(), '') <> 'service_role' then
    if new.status <> 'pending' then
      raise exception 'Only an administrator can approve or reject posts';
    end if;
  end if;
  if (old."isAdminViewed" is distinct from new."isAdminViewed"
    or old."adminViewedAt" is distinct from new."adminViewedAt")
    and not public.current_user_is_admin()
    and session_user not in ('postgres', 'service_role')
    and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only an administrator can change post review fields';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_post_status on public.posts;
create trigger protect_post_status before update on public.posts
for each row execute function public.protect_post_status();

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  "customerId" uuid not null references auth.users(id) on delete cascade,
  "providerId" uuid not null references auth.users(id) on delete cascade,
  "customerName" text not null default '',
  "customerContact" text not null default '',
  address text not null default '',
  "homeLocation" text not null default '',
  "bookingDate" timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'declined', 'completed', 'cancelled')),
  "createdByRole" text not null default 'seeker',
  "cancellationReason" text,
  "cancelledBy" text,
  "declinedReason" text,
  "reminderDayBeforeSent" boolean not null default false,
  "reminderThreeHoursSent" boolean not null default false,
  "overdueReminderSent" boolean not null default false,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create or replace function public.protect_booking_updates()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if current_user = 'service_role' or public.current_user_is_admin() then
    return new;
  end if;

  if caller_id = old."customerId" then
    if old.status = 'pending' and new.status = 'cancelled'
      and (to_jsonb(new) - array['status', 'updatedAt']) = (to_jsonb(old) - array['status', 'updatedAt']) then
      return new;
    end if;
    if old.status = 'approved' and new.status = 'cancelled'
      and new."cancelledBy" = 'customer'
      and length(trim(coalesce(new."cancellationReason", ''))) > 0
      and (to_jsonb(new) - array['status', 'cancellationReason', 'cancelledBy', 'updatedAt'])
        = (to_jsonb(old) - array['status', 'cancellationReason', 'cancelledBy', 'updatedAt']) then
      return new;
    end if;
    if old.status = 'approved' and new.status = 'completed'
      and (to_jsonb(new) - array['status', 'updatedAt']) = (to_jsonb(old) - array['status', 'updatedAt']) then
      return new;
    end if;
  elsif caller_id = old."providerId" then
    if old.status = 'pending' and new.status = 'approved'
      and (to_jsonb(new) - array['status', 'updatedAt']) = (to_jsonb(old) - array['status', 'updatedAt']) then
      return new;
    end if;
    if old.status in ('pending', 'approved') and new.status = 'declined'
      and length(trim(coalesce(new."declinedReason", ''))) > 0
      and (to_jsonb(new) - array['status', 'declinedReason', 'updatedAt'])
        = (to_jsonb(old) - array['status', 'declinedReason', 'updatedAt']) then
      return new;
    end if;
    if old.status = 'approved' and new.status = 'cancelled'
      and new."cancelledBy" = 'provider'
      and length(trim(coalesce(new."cancellationReason", ''))) > 0
      and (to_jsonb(new) - array['status', 'cancellationReason', 'cancelledBy', 'updatedAt'])
        = (to_jsonb(old) - array['status', 'cancellationReason', 'cancelledBy', 'updatedAt']) then
      return new;
    end if;
  end if;

  if old.status = 'approved' and new.status = old.status
    and (
      (old."reminderDayBeforeSent" = false and new."reminderDayBeforeSent" = true
        and (to_jsonb(new) - array['reminderDayBeforeSent']) = (to_jsonb(old) - array['reminderDayBeforeSent']))
      or (old."reminderThreeHoursSent" = false and new."reminderThreeHoursSent" = true
        and (to_jsonb(new) - array['reminderThreeHoursSent']) = (to_jsonb(old) - array['reminderThreeHoursSent']))
      or (old."overdueReminderSent" = false and new."overdueReminderSent" = true
        and (to_jsonb(new) - array['overdueReminderSent']) = (to_jsonb(old) - array['overdueReminderSent']))
    ) and caller_id in (old."customerId", old."providerId") then
    return new;
  end if;

  raise exception 'You are not allowed to make this booking update';
end;
$$;

drop trigger if exists protect_booking_updates on public.bookings;
create trigger protect_booking_updates before update on public.bookings
for each row execute function public.protect_booking_updates();

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  "serviceProviderId" uuid not null references auth.users(id) on delete cascade,
  "reviewerId" uuid not null references auth.users(id) on delete cascade,
  "reviewerName" text not null default '',
  "reviewerAvatar" text,
  rating integer not null check (rating between 1 and 5),
  comment text not null check (length(trim(comment)) > 0),
  helpful integer not null default 0,
  likes integer not null default 0,
  "likedBy" uuid[] not null default '{}',
  "isVerified" boolean not null default false,
  status text not null default 'active' check (status in ('active', 'approved', 'deleted', 'flagged', 'rejected')),
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  check ("reviewerId" <> "serviceProviderId")
);

create or replace function public.protect_review_updates()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  caller_id uuid := (select auth.uid());
begin
  if current_user = 'service_role'
    or session_user in ('postgres', 'service_role')
    or coalesce(auth.role(), '') = 'service_role'
    or public.current_user_is_admin() then
    return new;
  end if;

  if caller_id is null then
    raise exception 'Sign in to update reviews';
  end if;

  if caller_id = old."reviewerId"
    and (to_jsonb(new) - array['comment', 'rating', 'updatedAt'])
      = (to_jsonb(old) - array['comment', 'rating', 'updatedAt']) then
    return new;
  end if;

  if new.likes = cardinality(new."likedBy")
    and (
      new."likedBy" = array_append(old."likedBy", caller_id)
      or new."likedBy" = array_remove(old."likedBy", caller_id)
    )
    and (to_jsonb(new) - array['likes', 'likedBy', 'updatedAt'])
      = (to_jsonb(old) - array['likes', 'likedBy', 'updatedAt']) then
    return new;
  end if;

  raise exception 'You can only edit your own review or react to a review';
end;
$$;

drop trigger if exists protect_review_updates on public.reviews;
create trigger protect_review_updates before update on public.reviews
for each row execute function public.protect_review_updates();

create or replace function public.notify_review_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (
      "recipientId", type, title, message, "postId", read
    ) values (
      new."serviceProviderId",
      'review_received',
      'New Review Received',
      coalesce(nullif(trim(new."reviewerName"), ''), 'A customer') ||
        ' left you a ' || new.rating || '-star review.',
      new."serviceProviderId"::text,
      false
    );
  elsif tg_op = 'UPDATE'
    and old.status is distinct from new.status
    and new.status in ('approved', 'rejected') then
    insert into public.notifications (
      "recipientId", type, title, message, "postId", read
    ) values (
      new."reviewerId",
      case when new.status = 'approved' then 'review_approved' else 'review_rejected' end,
      case when new.status = 'approved' then 'Review Approved' else 'Review Rejected' end,
      case when new.status = 'approved'
        then 'Your review has been approved and is now visible.'
        else 'Your review was rejected by the administrator.' end,
      new."serviceProviderId"::text,
      false
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_review_activity on public.reviews;
create trigger notify_review_activity
after insert or update on public.reviews
for each row execute function public.notify_review_activity();

create table if not exists public.conversations (
  id text primary key,
  "participantIds" uuid[] not null,
  participants jsonb not null default '{}'::jsonb,
  "lastMessage" text not null default '',
  "lastMessageTime" timestamptz not null default now(),
  "deletedBy" uuid[] not null default '{}',
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  check (cardinality("participantIds") = 2)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  "conversationId" text not null references public.conversations(id) on delete cascade,
  "senderId" uuid not null references auth.users(id) on delete cascade,
  "senderName" text not null default '',
  "senderAvatar" text,
  text text not null check (length(trim(text)) > 0),
  "readBy" uuid[] not null default '{}',
  "createdAt" timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  "recipientId" uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null default '',
  message text not null default '',
  "postId" text,
  "postTitle" text,
  "conversationId" text,
  "senderName" text,
  "bookingId" text,
  "reminderStage" text,
  read boolean not null default false,
  "createdAt" timestamptz not null default now()
);

create table if not exists public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  "targetId" text not null,
  "targetType" text not null,
  "adminId" uuid not null references auth.users(id) on delete cascade,
  "adminName" text not null default '',
  reason text,
  metadata jsonb,
  timestamp timestamptz not null default now()
);

create index if not exists posts_status_created_idx on public.posts (status, "createdAt" desc);
create index if not exists posts_provider_created_idx on public.posts ("serviceProviderId", "createdAt" desc);
create index if not exists bookings_customer_created_idx on public.bookings ("customerId", "createdAt" desc);
create index if not exists bookings_provider_created_idx on public.bookings ("providerId", "createdAt" desc);
create index if not exists reviews_provider_status_idx on public.reviews ("serviceProviderId", status, "createdAt" desc);
create index if not exists notifications_recipient_created_idx on public.notifications ("recipientId", "createdAt" desc);
create index if not exists messages_conversation_created_idx on public.messages ("conversationId", "createdAt");
create index if not exists conversations_participants_idx on public.conversations using gin ("participantIds");

create or replace function public.user_in_conversation(conversation_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = conversation_id and (select auth.uid()) = any(c."participantIds")
  );
$$;

alter table public.profiles enable row level security;
alter table public.profile_private enable row level security;
alter table public.posts enable row level security;
alter table public.bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_logs enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable" on public.profiles for select using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated
using (id = (select auth.uid()) or public.current_user_is_admin())
with check (id = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Users delete own profile" on public.profiles;
create policy "Users delete own profile" on public.profiles for delete to authenticated
using (id = (select auth.uid()) or public.current_user_is_admin());

drop policy if exists "Private profile owner or admin access" on public.profile_private;
create policy "Private profile owner or admin access" on public.profile_private for select to authenticated
using (id = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Users update own private profile" on public.profile_private;
create policy "Users update own private profile" on public.profile_private for update to authenticated
using (id = (select auth.uid()) or public.current_user_is_admin())
with check (id = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Users create own private profile" on public.profile_private;
create policy "Users create own private profile" on public.profile_private for insert to authenticated
with check (id = (select auth.uid()));

drop policy if exists "Approved posts and owners can read posts" on public.posts;
create policy "Approved posts and owners can read posts" on public.posts for select
using (
  "serviceProviderId" = (select auth.uid())
  or public.current_user_is_admin()
  or (
    status = 'approved'
    and exists (
      select 1 from public.profiles p
      where p.id = "serviceProviderId"
        and p.role = 'service_provider'
        and p."verification_status" = 'approved'
        and p."isVerified" = true
    )
  )
);
drop policy if exists "Verified providers create posts" on public.posts;
create policy "Verified providers create posts" on public.posts for insert to authenticated
with check (
  "serviceProviderId" = (select auth.uid()) and status in ('pending', 'draft')
  and exists (select 1 from public.profiles p where p.id = (select auth.uid())
    and p.role = 'service_provider' and p."verification_status" = 'approved' and p."isVerified")
);
drop policy if exists "Owners and admins update posts" on public.posts;
create policy "Owners and admins update posts" on public.posts for update to authenticated
using ("serviceProviderId" = (select auth.uid()) or public.current_user_is_admin())
with check ("serviceProviderId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Owners and admins delete posts" on public.posts;
create policy "Owners and admins delete posts" on public.posts for delete to authenticated
using ("serviceProviderId" = (select auth.uid()) or public.current_user_is_admin());

drop policy if exists "Booking participants and admins read bookings" on public.bookings;
create policy "Booking participants and admins read bookings" on public.bookings for select to authenticated
using ("customerId" = (select auth.uid()) or "providerId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Customers create own bookings" on public.bookings;
create policy "Customers create own bookings" on public.bookings for insert to authenticated
with check ("customerId" = (select auth.uid()) and status = 'pending');
drop policy if exists "Booking participants and admins update bookings" on public.bookings;
create policy "Booking participants and admins update bookings" on public.bookings for update to authenticated
using ("customerId" = (select auth.uid()) or "providerId" = (select auth.uid()) or public.current_user_is_admin())
with check ("customerId" = (select auth.uid()) or "providerId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Customer and admin delete bookings" on public.bookings;
create policy "Customer and admin delete bookings" on public.bookings for delete to authenticated
using ("customerId" = (select auth.uid()) or public.current_user_is_admin());

drop policy if exists "Active reviews are public" on public.reviews;
create policy "Active reviews are public" on public.reviews for select
using (status in ('active', 'approved') or "reviewerId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Users create own reviews" on public.reviews;
create policy "Users create own reviews" on public.reviews for insert to authenticated
with check ("reviewerId" = (select auth.uid()) and "reviewerId" <> "serviceProviderId");
drop policy if exists "Reviewer and admin update reviews" on public.reviews;
drop policy if exists "Authenticated users update own reviews or reactions" on public.reviews;
create policy "Authenticated users update own reviews or reactions" on public.reviews for update to authenticated
using ((select auth.uid()) is not null)
with check ((select auth.uid()) is not null);
drop policy if exists "Reviewer provider and admin delete reviews" on public.reviews;
create policy "Reviewer provider and admin delete reviews" on public.reviews for delete to authenticated
using ("reviewerId" = (select auth.uid()) or "serviceProviderId" = (select auth.uid()) or public.current_user_is_admin());

drop policy if exists "Conversation participants read conversations" on public.conversations;
create policy "Conversation participants read conversations" on public.conversations for select to authenticated
using ((select auth.uid()) = any("participantIds") or public.current_user_is_admin());
drop policy if exists "Participants create conversations" on public.conversations;
create policy "Participants create conversations" on public.conversations for insert to authenticated
with check ((select auth.uid()) = any("participantIds"));
drop policy if exists "Participants update conversations" on public.conversations;
create policy "Participants update conversations" on public.conversations for update to authenticated
using ((select auth.uid()) = any("participantIds") or public.current_user_is_admin())
with check ((select auth.uid()) = any("participantIds") or public.current_user_is_admin());
drop policy if exists "Participants delete conversations" on public.conversations;
create policy "Participants delete conversations" on public.conversations for delete to authenticated
using ((select auth.uid()) = any("participantIds") or public.current_user_is_admin());

drop policy if exists "Conversation participants read messages" on public.messages;
create policy "Conversation participants read messages" on public.messages for select to authenticated
using (public.user_in_conversation("conversationId") or public.current_user_is_admin());
drop policy if exists "Participants send messages as themselves" on public.messages;
create policy "Participants send messages as themselves" on public.messages for insert to authenticated
with check ("senderId" = (select auth.uid()) and public.user_in_conversation("conversationId"));
drop policy if exists "Participants update message read state" on public.messages;
create policy "Participants update message read state" on public.messages for update to authenticated
using (public.user_in_conversation("conversationId") or public.current_user_is_admin())
with check (public.user_in_conversation("conversationId") or public.current_user_is_admin());

drop policy if exists "Recipients read notifications" on public.notifications;
create policy "Recipients read notifications" on public.notifications for select to authenticated
using ("recipientId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Authenticated users create notifications" on public.notifications;
create policy "Authenticated users create notifications" on public.notifications for insert to authenticated
with check (
  public.current_user_is_admin()
  or (
    type = 'new_message'
    and exists (
      select 1 from public.conversations c
      where c.id = "conversationId"
        and (select auth.uid()) = any(c."participantIds")
        and "recipientId" = any(c."participantIds")
        and "recipientId" <> (select auth.uid())
    )
  )
  or (
    type = 'booking_request'
    and exists (
      select 1 from public.bookings b
      where b.id::text = "bookingId"
        and b.status = 'pending'
        and (select auth.uid()) = b."customerId"
        and "recipientId" = b."providerId"
    )
  )
  or (
    type in ('booking_approved', 'booking_declined', 'booking_completed', 'booking_cancelled')
    and exists (
      select 1 from public.bookings b
      where b.id::text = "bookingId"
        and (select auth.uid()) in (b."customerId", b."providerId")
        and "recipientId" in (b."customerId", b."providerId")
        and "recipientId" <> (select auth.uid())
        and (
          (type = 'booking_approved' and b.status = 'approved')
          or (type = 'booking_declined' and b.status = 'declined')
          or (type = 'booking_completed' and b.status = 'completed')
          or (type = 'booking_cancelled' and b.status = 'cancelled')
        )
    )
  )
  or (
    type in ('booking_reminder', 'booking_overdue')
    and exists (
      select 1 from public.bookings b
      where b.id::text = "bookingId"
        and b.status = 'approved'
        and (select auth.uid()) in (b."customerId", b."providerId")
        and "recipientId" in (b."customerId", b."providerId")
        and (
          ("reminderStage" = 'day_before' and b."reminderDayBeforeSent")
          or ("reminderStage" = 'three_hours' and b."reminderThreeHoursSent")
          or ("reminderStage" = 'overdue' and b."overdueReminderSent")
        )
    )
  )
);
drop policy if exists "Recipients update notifications" on public.notifications;
create policy "Recipients update notifications" on public.notifications for update to authenticated
using ("recipientId" = (select auth.uid()) or public.current_user_is_admin())
with check ("recipientId" = (select auth.uid()) or public.current_user_is_admin());
drop policy if exists "Recipients delete notifications" on public.notifications;
create policy "Recipients delete notifications" on public.notifications for delete to authenticated
using ("recipientId" = (select auth.uid()) or public.current_user_is_admin());

drop policy if exists "Admins manage admin logs" on public.admin_logs;
create policy "Admins manage admin logs" on public.admin_logs for all to authenticated
using (public.current_user_is_admin()) with check (public.current_user_is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-media', 'public-media', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif','application/pdf']),
  ('private-verification', 'private-verification', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public media is readable" on storage.objects;
create policy "Public media is readable" on storage.objects for select
using (bucket_id = 'public-media');
drop policy if exists "Users upload own public media" on storage.objects;
create policy "Users upload own public media" on storage.objects for insert to authenticated
with check (bucket_id = 'public-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users update own public media" on storage.objects;
create policy "Users update own public media" on storage.objects for update to authenticated
using (bucket_id = 'public-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()))
with check (bucket_id = 'public-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()));
drop policy if exists "Users delete own public media" on storage.objects;
create policy "Users delete own public media" on storage.objects for delete to authenticated
using (bucket_id = 'public-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()));

drop policy if exists "Owners and admins read private verification files" on storage.objects;
create policy "Owners and admins read private verification files" on storage.objects for select to authenticated
using (bucket_id = 'private-verification' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()));
drop policy if exists "Users upload own verification files" on storage.objects;
create policy "Users upload own verification files" on storage.objects for insert to authenticated
with check (bucket_id = 'private-verification' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Owners and admins update verification files" on storage.objects;
create policy "Owners and admins update verification files" on storage.objects for update to authenticated
using (bucket_id = 'private-verification' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()))
with check (bucket_id = 'private-verification' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()));
drop policy if exists "Owners and admins delete verification files" on storage.objects;
create policy "Owners and admins delete verification files" on storage.objects for delete to authenticated
using (bucket_id = 'private-verification' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.current_user_is_admin()));

do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.profile_private;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.posts;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.bookings;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.reviews;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end;
$$;
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end;
$$;