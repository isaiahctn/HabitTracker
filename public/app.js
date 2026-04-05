// app.js - Habit Tracker + Journal (vanilla JS)


// Storage keys
const HABITS_KEY = 'habits_v1';
const JOURNAL_PREFIX = 'journal:'; // full key will be journal:YYYY-MM-DD

// In-memory state
let habits = [];

// Helpers & month state
const today = new Date();
let currentYear = today.getFullYear();
let currentMonth = today.getMonth(); // 0-indexed

function daysInCurrentMonth(){
  return new Date(currentYear, currentMonth + 1, 0).getDate();
}

function isoDateFromDay(day){
  const d = new Date(currentYear, currentMonth, day);
  return d.toISOString().slice(0,10);
}

// Load habits array from localStorage
function loadHabits(){
  const raw = localStorage.getItem(HABITS_KEY);
  habits = raw ? JSON.parse(raw) : [];
}

// Save habits array to localStorage
function saveHabits(){
  localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
}

// Create a new habit and persist
function addHabit(name){
  const habit = { id: Date.now().toString(), name: name.trim(), completions: {} };
  habits.unshift(habit);
  saveHabits();
  renderHabitsGrid();
}

// Toggle completion for a habit on a specific ISO date
function toggleCompletion(habitId, isoDate){
  const h = habits.find(x => x.id === habitId);
  if(!h) return;
  if(h.completions && h.completions[isoDate]){
    delete h.completions[isoDate];
  } else {
    h.completions = h.completions || {};
    h.completions[isoDate] = true;
  }
  saveHabits();
  updateHabitRow(habitId);
}

// Compute current streak ending today for a habit (counts consecutive days before and including today)
function computeStreak(habit){
  let streak = 0;
  let cursor = new Date();
  // iterate backwards while completion exists
  while(true){
    const key = cursor.toISOString().slice(0,10);
    if(habit.completions && habit.completions[key]){ streak++; }
    else break;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Render the habits grid (table)
// Render habits grid for currentYear/currentMonth
function renderHabitsGrid(){
  const wrap = document.getElementById('habit-grid-wrap');
  wrap.innerHTML = '';

  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');

  const thName = document.createElement('th');
  thName.textContent = 'Habit';
  headRow.appendChild(thName);

  const days = daysInCurrentMonth();
  for(let d=1; d<=days; d++){
    const th = document.createElement('th');
    th.textContent = d;
    const iso = isoDateFromDay(d);
    // highlight today's column only when same month/year
    if(iso === today.toISOString().slice(0,10)) th.classList.add('today');
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  habits.forEach(h => {
    const tr = document.createElement('tr');

    const nameTd = document.createElement('td');
    nameTd.className = 'name';
    const spanName = document.createElement('span');
    spanName.textContent = h.name;
    nameTd.appendChild(spanName);

    const streak = computeStreak(h);
    const s = document.createElement('span');
    s.className = 'streak';
    s.textContent = streak ? `🔥 ${streak}` : '';
    nameTd.appendChild(s);
    tr.appendChild(nameTd);

    for(let d=1; d<=days; d++){
      const td = document.createElement('td');
      td.className = 'cell';
      const iso = isoDateFromDay(d);
      td.dataset.date = iso;
      td.dataset.habitId = h.id;
      if(h.completions && h.completions[iso]) td.classList.add('checked');
      if(iso === today.toISOString().slice(0,10)) td.classList.add('today');
      td.addEventListener('click', () => toggleCompletion(h.id, iso));
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  wrap.appendChild(table);
}

// Update a single habit row without full re-render (recompute streak and cell classes)
function updateHabitRow(habitId){
  const rows = Array.from(document.querySelectorAll('tbody tr'));
  for(const row of rows){
    const idCell = row.querySelector('td.name');
    // find associated habit id from one of the row cells
    const cell = row.querySelector('td.cell');
    if(!cell) continue;
    if(cell.dataset.habitId !== habitId) continue;

    const habit = habits.find(h => h.id === habitId);
    // update row cells
    const tds = row.querySelectorAll('td.cell');
    tds.forEach(td => {
      const iso = td.dataset.date;
      if(habit.completions && habit.completions[iso]) td.classList.add('checked');
      else td.classList.remove('checked');
    });
    // update streak
    const streakEl = row.querySelector('.streak');
    const streak = computeStreak(habit);
    streakEl.textContent = streak ? `🔥 ${streak}` : '';
    break;
  }
}

// --- Journal ---
function journalKeyForDate(dateStr){
  return JOURNAL_PREFIX + dateStr;
}

function saveJournal(){
  const dateStr = today.toISOString().slice(0,10);
  const wins = Array.from(document.querySelectorAll('input.win')).map(i => i.value.trim()).filter(Boolean);
  const tasks = Array.from(document.querySelectorAll('input.task')).map(i => i.value.trim()).filter(Boolean);
  const payload = { wins, tasks, savedAt: new Date().toISOString() };
  localStorage.setItem(journalKeyForDate(dateStr), JSON.stringify(payload));
  alert('Journal saved locally');
}

function loadJournal(){
  const dateStr = today.toISOString().slice(0,10);
  document.getElementById('current-date').textContent = new Date().toLocaleDateString(undefined, {weekday:'long', year:'numeric', month:'short', day:'numeric'});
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

function clearJournal(){
  const dateStr = today.toISOString().slice(0,10);
  localStorage.removeItem(journalKeyForDate(dateStr));
  document.querySelectorAll('input.win, input.task').forEach(i => i.value = '');
}

// Setup event handlers
function init(){
  loadHabits();
  renderHabitsGrid();
  loadJournal();

  // Add habit via button + prompt (simpler UX)
  const addBtn = document.getElementById('open-add-habit');
  if(addBtn){
    addBtn.addEventListener('click', () => {
      const val = prompt('Enter a new habit name (e.g. Meditate):');
      if(!val) return;
      const trimmed = val.trim();
      if(!trimmed) return;
      addHabit(trimmed);
    });
  }

  // Month picker and navigation
  const monthPicker = document.getElementById('month-picker');
  function updateMonthPicker(){
    const pad = (n) => n.toString().padStart(2,'0');
    monthPicker.value = `${currentYear}-${pad(currentMonth+1)}`;
  }

  document.getElementById('prev-month').addEventListener('click', () => {
    currentMonth--;
    if(currentMonth < 0){ currentMonth = 11; currentYear--; }
    updateMonthPicker();
    renderHabitsGrid();
  });
  document.getElementById('next-month').addEventListener('click', () => {
    currentMonth++;
    if(currentMonth > 11){ currentMonth = 0; currentYear++; }
    updateMonthPicker();
    renderHabitsGrid();
  });

  monthPicker.addEventListener('change', (e) => {
    const [y,m] = e.target.value.split('-').map(Number);
    if(!y || !m) return;
    currentYear = y; currentMonth = m - 1;
    renderHabitsGrid();
  });
  updateMonthPicker();

  // Journal buttons
  // (journal buttons removed from this page)
}

// Initialize when DOM ready
document.addEventListener('DOMContentLoaded', init);
