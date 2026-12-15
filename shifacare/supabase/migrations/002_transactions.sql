-- All writes to appointment records are atomic; never grant RPCs to browser roles.
create function public.validate_slot(p_doctor text,p_date date,p_time time,p_exclude uuid default null) returns void language plpgsql set search_path='' as $$
declare d public.doctors%rowtype; c public.clinic_settings%rowtype;
begin
 select * into strict d from public.doctors where id=p_doctor;
 select * into strict c from public.clinic_settings where id=1;
 if p_date is null or p_time is null then raise exception 'Provide a valid date and time'; end if;
 if p_date<c.today or (p_date=c.today and p_time<c.clinic_time) then raise exception 'That time is in the past'; end if;
 if extract(dow from p_date) in (0,6) then raise exception 'The clinic is closed on Saturday and Sunday'; end if;
 if not extract(dow from p_date)::integer=any(d.available_days) then raise exception 'Doctor does not work on that day'; end if;
 if p_time<d.start_time or p_time>=d.end_time or p_time+interval '30 minutes'>d.end_time or extract(minute from p_time) not in (0,30) or extract(second from p_time)<>0 then raise exception 'Outside doctor hours or invalid 30-minute slot'; end if;
 if exists(select 1 from public.appointments where doctor_id=p_doctor and appointment_date=p_date and start_time=p_time and status='BOOKED' and id is distinct from p_exclude) then raise exception 'That slot is already booked'; end if;
end $$;
create function public.confirm_appointment(p_actor uuid,p_proposal uuid) returns public.appointments language plpgsql set search_path='' as $$
declare q public.proposals%rowtype; actor public.profiles%rowtype; old_a public.appointments%rowtype; a public.appointments%rowtype; p jsonb; act text; target uuid; doc text; dt date; tm time;
begin
 -- Shared lock prevents demo reset interleaving with confirmation.
 perform pg_advisory_xact_lock_shared(832615);
 select * into strict actor from public.profiles where id=p_actor;
 select * into q from public.proposals where id=p_proposal and actor_id=p_actor for update;
 if not found then raise exception 'No matching confirmation request'; end if;
 if q.used_at is not null then raise exception 'This confirmation has already been used'; end if;
 if q.expires_at<now() then raise exception 'Confirmation expired; request a new slot'; end if;
 p=q.payload; act=p->>'action'; target=case when actor.role='receptionist' then (p->>'patient')::uuid else p_actor end; doc=p->>'doctor';
 if act is null or act not in ('book','reschedule','cancel') then raise exception 'Invalid action'; end if;
 if not exists(select 1 from public.profiles where id=target and role='patient') then raise exception 'Invalid patient'; end if;
 if act<>'book' then
  select * into old_a from public.appointments where id=(p->>'id')::uuid and patient_id=target and status='BOOKED' for update;
  if not found then raise exception 'Appointment unavailable or unauthorized'; end if;
  if old_a.appointment_date is distinct from (p->'old'->>'date')::date or old_a.start_time is distinct from (p->'old'->>'time')::time or old_a.doctor_id is distinct from p->'old'->>'doctor' then raise exception 'Appointment changed; request again'; end if;
  if doc is distinct from old_a.doctor_id then raise exception 'Cannot change doctor'; end if;
 end if;
 if act<>'cancel' then
  dt=(p->>'date')::date; tm=(p->>'time')::time;
  perform public.validate_slot(doc,dt,tm,old_a.id);
 end if;
 if act='book' then insert into public.appointments(patient_id,doctor_id,appointment_date,start_time,end_time) values(target,doc,dt,tm,tm+interval '30 minutes') returning * into a;
 elsif act='reschedule' then update public.appointments set appointment_date=dt,start_time=tm,end_time=tm+interval '30 minutes',updated_at=now() where id=old_a.id returning * into a;
 else update public.appointments set status='CANCELLED',updated_at=now() where id=old_a.id returning * into a; end if;
 insert into public.appointment_history(appointment_id,changed_by,action,previous_details,new_details) values(a.id,p_actor,act,case when act='book' then null else to_jsonb(old_a) end,to_jsonb(a));
 insert into public.notifications(user_id,appointment_id,title,message) values(target,a.id,case act when 'book' then 'Appointment confirmed' when 'reschedule' then 'Appointment rescheduled' else 'Appointment cancelled' end, a.appointment_date::text||' at '||to_char(a.start_time,'HH24:MI'));
 insert into public.notifications(user_id,appointment_id,title,message) select id,a.id,case act when 'book' then 'New appointment booked' when 'reschedule' then 'Appointment rescheduled' else 'Appointment cancelled' end,a.appointment_date::text||' at '||to_char(a.start_time,'HH24:MI') from public.profiles where role='receptionist';
 update public.proposals set used_at=now(),result_id=a.id where id=q.id;
 return a;
 exception when unique_violation then raise exception 'That slot is already booked';
end $$;
create function public.reset_demo(p_actor uuid,p_initial boolean default false) returns void language plpgsql set search_path='' as $$
declare b uuid; u uuid; r uuid;
begin
 perform pg_advisory_xact_lock(832615);
 if not exists(select 1 from public.profiles where id=p_actor and role='receptionist' and email='reception@shifacare.example') then raise exception 'Demo administrator required'; end if;
 if p_initial and exists(select 1 from public.demo_initialization where id=1) then return; end if;
 -- Dedicated fictional demo project only; refuse if non-demo profiles exist.
 if exists(select 1 from public.profiles where email not in ('reception@shifacare.example','bilal@shifacare.example','usama@shifacare.example','rabia@shifacare.example','hira@shifacare.example')) then raise exception 'Reset disabled for non-demo data'; end if;
 select id into strict b from public.profiles where email='bilal@shifacare.example';
 select id into strict u from public.profiles where email='usama@shifacare.example';
 select id into strict r from public.profiles where email='rabia@shifacare.example';
 update public.clinic_settings set revision=revision+1 where id=1;
 delete from public.proposals; delete from public.chats; delete from public.appointments;
 insert into public.appointments(patient_id,doctor_id,appointment_date,start_time,end_time,reason) values(b,'nadia','2026-12-17','11:00','11:30',null),(u,'kashif','2026-12-16','16:00','16:30',null),(r,'amna','2026-12-17','11:00','11:30','For her child');
 insert into public.demo_initialization(id) values(1) on conflict do nothing;
end $$;
revoke all on function public.validate_slot(text,date,time,uuid),public.confirm_appointment(uuid,uuid),public.reset_demo(uuid,boolean) from public,anon,authenticated;
grant execute on function public.validate_slot(text,date,time,uuid),public.confirm_appointment(uuid,uuid),public.reset_demo(uuid,boolean) to service_role;

-- Reject any in-flight chat/proposal that began before the last demo reset.
create function public.create_proposal(p_actor uuid,p_payload jsonb,p_revision bigint) returns uuid language plpgsql set search_path='' as $$
declare result uuid;
begin
 perform pg_advisory_xact_lock_shared(832615);
 if (select revision from public.clinic_settings where id=1) is distinct from p_revision then raise exception 'Demo data changed; retry'; end if;
 insert into public.proposals(actor_id,payload) values(p_actor,p_payload) returning id into result;
 return result;
end $$;
create function public.save_chat(p_actor uuid,p_content jsonb,p_revision bigint) returns void language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock_shared(832615);
 if (select revision from public.clinic_settings where id=1) is distinct from p_revision then raise exception 'Demo data changed; retry'; end if;
 insert into public.chats(user_id,content) values(p_actor,p_content) on conflict(user_id) do update set content=excluded.content,updated_at=now();
end $$;
revoke all on function public.create_proposal(uuid,jsonb,bigint),public.save_chat(uuid,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.create_proposal(uuid,jsonb,bigint),public.save_chat(uuid,jsonb,bigint) to service_role;
