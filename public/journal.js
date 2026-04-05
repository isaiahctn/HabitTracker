// journal.js - minimal journal load/save for a selected date
const JOURNAL_PREFIX = 'journal:';
const todayDate = new Date();
const dateKey = todayDate.toISOString().slice(0,10);

function journalKeyForDate(dateStr){ return JOURNAL_PREFIX + dateStr; }

function loadJournalFor(dateStr){
  document.getElementById('current-date').textContent = new Date(dateStr).toLocaleDateString(undefined, {weekday:'long', year:'numeric', month:'short', day:'numeric'});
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

function saveJournalFor(dateStr){
  const wins = Array.from(document.querySelectorAll('input.win')).map(i => i.value.trim()).filter(Boolean);
  const tasks = Array.from(document.querySelectorAll('input.task')).map(i => i.value.trim()).filter(Boolean);
  const payload = { wins, tasks, savedAt: new Date().toISOString() };
  localStorage.setItem(journalKeyForDate(dateStr), JSON.stringify(payload));
  alert('Journal saved locally');
}

function clearJournalFor(dateStr){
  localStorage.removeItem(journalKeyForDate(dateStr));
  document.querySelectorAll('input.win, input.task').forEach(i => i.value = '');
}

document.addEventListener('DOMContentLoaded', () => {
  loadJournalFor(dateKey);
  document.getElementById('save-journal').addEventListener('click', () => saveJournalFor(dateKey));
  document.getElementById('clear-journal').addEventListener('click', () => { if(confirm('Clear today\'s journal?')) clearJournalFor(dateKey); });
});
