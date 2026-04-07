// journal.js - minimal journal load/save for a selected date
const JOURNAL_PREFIX = 'journal:';
const todayDate = new Date();
function localISO(d){
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}
const dateKey = localISO(todayDate);

function journalKeyForDate(dateStr){ return JOURNAL_PREFIX + dateStr; }

async function loadJournalFor(dateStr){
  document.getElementById('current-date').textContent = new Date(dateStr).toLocaleDateString(undefined, {weekday:'long', year:'numeric', month:'short', day:'numeric'});
  // Supabase-backed load when available
  if(typeof supabaseClient !== 'undefined' && supabaseClient){
    try{
      const { data, error } = await supabaseClient
        .from('journal_entries')
        .select('payload')
        .eq('entry_date', dateStr)
        .single();
      if(error){
        if(error.code === 'PGRST116') console.warn('No journal table found');
        else console.warn('Error loading journal from Supabase', error);
      }
      const payload = (data && data.payload) ? data.payload : null;
      if(!payload) return;
      const wins = payload.wins || [];
      const tasks = payload.tasks || [];
      const winInputs = document.querySelectorAll('input.win');
      winInputs.forEach((inp, i) => inp.value = wins[i] || '');
      const taskInputs = document.querySelectorAll('input.task');
      taskInputs.forEach((inp, i) => inp.value = tasks[i] || '');
      return;
    }catch(e){ console.error('loadJournalFor supabase error', e); }
  }

  // fallback to localStorage
  const raw = localStorage.getItem(journalKeyForDate(dateStr));
  if(!raw) return;
  try{
    const data = JSON.parse(raw);
    const wins = data.wins || [];
    const tasks = data.tasks || [];
    const winInputs = document.querySelectorAll('input.win');
    winInputs.forEach((inp, i) => inp.value = wins[i] || '');
    const taskInputs = document.querySelectorAll('input.task');
    taskInputs.forEach((inp, i) => inp.value = tasks[i] || '');
  }catch(e){console.error('Error loading journal', e)}
}

async function saveJournalFor(dateStr){
  const wins = Array.from(document.querySelectorAll('input.win')).map(i => i.value.trim()).filter(Boolean);
  const tasks = Array.from(document.querySelectorAll('input.task')).map(i => i.value.trim()).filter(Boolean);
  const payload = { wins, tasks, savedAt: new Date().toISOString() };

  if(typeof supabaseClient !== 'undefined' && supabaseClient){
    try{
      const { data, error } = await supabaseClient
        .from('journal_entries')
        .upsert({ entry_date: dateStr, payload })
        .select()
        .single();
      if(error) console.warn('Error saving journal to Supabase', error);
      else alert('Journal saved to Supabase');
      return;
    }catch(e){ console.error('saveJournalFor supabase error', e); }
  }

  localStorage.setItem(journalKeyForDate(dateStr), JSON.stringify(payload));
  alert('Journal saved locally');
}

async function clearJournalFor(dateStr){
  if(typeof supabaseClient !== 'undefined' && supabaseClient){
    try{
      const { error } = await supabaseClient
        .from('journal_entries')
        .delete()
        .match({ entry_date: dateStr });
      if(error) console.warn('Error deleting journal from Supabase', error);
      else {
        document.querySelectorAll('input.win, input.task').forEach(i => i.value = '');
      }
      return;
    }catch(e){ console.error('clearJournalFor supabase error', e); }
  }

  localStorage.removeItem(journalKeyForDate(dateStr));
  document.querySelectorAll('input.win, input.task').forEach(i => i.value = '');
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadJournalFor(dateKey);
  document.getElementById('save-journal').addEventListener('click', async () => await saveJournalFor(dateKey));
  document.getElementById('clear-journal').addEventListener('click', async () => { if(confirm('Clear today\'s journal?')) await clearJournalFor(dateKey); });
});
