import { createClient } from '@supabase/supabase-js';

// ─── PASTE YOUR SUPABASE CREDENTIALS HERE ───────────────────────────────────
const SUPABASE_URL  = 'https://xwyyquoetdtrifodtoqj.supabase.co';
const SUPABASE_ANON = 'sb_publishable_XR6q16NFXEhKV8TZMTUjFw_tu9s8wlS';
// ─────────────────────────────────────────────────────────────────────────────

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON);

// ── Auth helpers ──────────────────────────────────────────────────────────────

export async function loginTeam(teamId, password) {
  const { data: rows, error } = await supabase.from('teams').select('*');
  if (error) return { ok: false, msg: 'DB error: ' + error.message };
  if (!rows || rows.length === 0) return { ok: false, msg: 'No teams found. Disable RLS in Supabase.' };

  const match = rows.find(r => (r.team_id || '').toUpperCase() === teamId.toUpperCase());
  if (!match)           return { ok: false, msg: 'Team ID not found.' };
  if (match.password !== password) return { ok: false, msg: 'Incorrect password.' };
  if (match.disqualified)          return { ok: false, msg: 'This team has been disqualified.' };

  if (!match.start_time) {
    await supabase.from('teams')
      .update({ start_time: new Date().toISOString(), current_round: 1 })
      .eq('team_id', match.team_id);
  }
  return { ok: true, team: { id: match.team_id, name: match.team_name || match.team_id } };
}

export async function saveProgress(teamId, update) {
  const mapped = {};
  if (update.currentRound  !== undefined) mapped.current_round   = update.currentRound;
  if (update.fragment1     !== undefined) mapped.fragment1       = update.fragment1;
  if (update.fragment2     !== undefined) mapped.fragment2       = update.fragment2;
  if (update.fragment3     !== undefined) mapped.fragment3       = update.fragment3;
  if (update.mazeSteps     !== undefined) mapped.maze_steps      = update.mazeSteps;
  mapped.last_updated = new Date().toISOString();
  await supabase.from('teams').update(mapped).eq('team_id', teamId);
}

export async function markWinner(teamId, elapsedSeconds) {
  await supabase.from('teams').update({
    finish_time:     new Date().toISOString(),
    elapsed_seconds: elapsedSeconds,
    current_round:   'COMPLETE',
  }).eq('team_id', teamId);
}

export async function fetchLeaderboard() {
  const { data } = await supabase
    .from('teams')
    .select('team_id, team_name, elapsed_seconds, finish_time, current_round')
    .order('elapsed_seconds', { ascending: true });
  return (data || []).filter(t => t.finish_time);
}
