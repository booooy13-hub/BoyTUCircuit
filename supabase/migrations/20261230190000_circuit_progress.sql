-- BoyTUCircuit: ความก้าวหน้ารายบทของนักเรียน ใช้บัญชี ห้อง และสิทธิ์ครูร่วมกับ BoyTUGrader
-- เพิ่มตารางและฟังก์ชันใหม่เท่านั้น ไม่แก้ของเดิม
create table public.circuit_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson text not null check (lesson ~ '^[a-z0-9_]{1,30}$'),
  board text not null check (board in ('uno', 'esp32')),
  typed_at timestamptz not null,
  ran_at timestamptz,
  last_at timestamptz not null,
  code text check (length(code) <= 20000), -- null = ยังไม่ได้แก้ต่อจากโค้ดในบท
  edited boolean generated always as (code is not null) stored,
  primary key (user_id, lesson, board)
);
alter table public.circuit_progress enable row level security;
revoke all on public.circuit_progress from anon, authenticated;
grant select on public.circuit_progress to authenticated;
create policy "read own or teacher" on public.circuit_progress for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_teacher()));

-- ทางเดียวที่นักเรียนเขียนข้อมูลได้ ส่งซ้ำหรือส่งสลับลำดับได้โดยข้อมูลใหม่กว่าไม่หาย
create function public.save_circuit(p_lesson text, p_board text, p_typed_at timestamptz, p_ran_at timestamptz, p_last_at timestamptz, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if private.my_room() is null and not private.is_teacher() then raise exception 'no_room' using errcode = 'P0001'; end if;
  if (select count(*) from public.circuit_progress where user_id = me and (lesson, board) <> (p_lesson, p_board)) >= 200 then
    raise exception 'too_many' using errcode = '23514';
  end if;
  insert into public.circuit_progress as c (user_id, lesson, board, typed_at, ran_at, last_at, code)
  values (me, p_lesson, p_board, least(p_typed_at, now()), case when p_ran_at is not null then least(p_ran_at, now()) end, least(p_last_at, now()), p_code)
  on conflict (user_id, lesson, board) do update set
    typed_at = least(c.typed_at, excluded.typed_at),
    ran_at = least(c.ran_at, excluded.ran_at),
    code = case when excluded.last_at >= c.last_at then coalesce(excluded.code, c.code) else coalesce(c.code, excluded.code) end,
    last_at = greatest(c.last_at, excluded.last_at);
end $$;
revoke all on function public.save_circuit(text, text, timestamptz, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.save_circuit(text, text, timestamptz, timestamptz, timestamptz, text) to authenticated;
