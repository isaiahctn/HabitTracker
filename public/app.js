// app.js - Habit Tracker + Journal (vanilla JS)


// Storage keys
const HABITS_KEY = 'habits_v1';
const JOURNAL_PREFIX = 'journal:'; // full key will be journal:YYYY-MM-DD

// --- Supabase initialization (optional) ---
const SUPABASE_URL = 'https://sjbeeoklbjsneczkffoo.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNqYmVlb2tsYmpzbmVjemtmZm9vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1MDM2OTIsImV4cCI6MjA5MTA3OTY5Mn0.v0u_H2b00PPK_iw3zBJCC1msd1XGU3JF79_NAn6CBuQ';
let supabaseClient = null;
try{
  if(typeof supabase !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY){
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    window.supabaseClient = supabaseClient; // expose for debugging
    console.log('Supabase client initialized');
  } else if(typeof supabase !== 'undefined'){
    console.log('Supabase library loaded — set SUPABASE_URL and SUPABASE_ANON_KEY in app.js to initialize client.');
  }
}catch(e){ console.warn('Error initializing Supabase client', e); }

// In-memory state
let habits = [];

// Helpers & month state
const today = new Date();
let currentYear = today.getFullYear();
let currentMonth = today.getMonth(); // 0-indexed

function daysInCurrentMonth(){
  return new Date(currentYear, currentMonth + 1, 0).getDate();
}

// Produce a local YYYY-MM-DD string (avoids timezone offsets from toISOString)
function localISO(d){
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2,'0');
  const day = String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

function isoDateFromDay(day){
  const d = new Date(currentYear, currentMonth, day);
  return localISO(d);
}

const localTodayISO = localISO(new Date());

// Load habits array from localStorage or Supabase
async function loadHabits(){
  if(!supabaseClient){
    const raw = localStorage.getItem(HABITS_KEY);
    habits = raw ? JSON.parse(raw) : [];
    return;
  }

  // load from Supabase: habits and their completions
  try{
    const { data: habitRows, error: habitErr } = await supabaseClient
      .from('habits')
      .select('id,name,type')
      .order('id', { ascending: false });
    if(habitErr){ console.warn('Error loading habits from supabase', habitErr); habits = []; return; }

    const ids = habitRows.map(r => r.id);
    let compRows = [];
    if(ids.length){
      const { data: comps, error: compErr } = await supabaseClient
        .from('habit_completions')
        .select('habit_id,entry_date')
        .in('habit_id', ids);
      if(compErr) console.warn('Error loading completions', compErr);
      compRows = comps || [];
    }

    // build in-memory habits array
    habits = habitRows.map(r => ({ id: String(r.id), name: r.name, type: r.type || 'other', completions: {} }));
    compRows.forEach(c => {
      const h = habits.find(x => x.id === String(c.habit_id));
      if(!h) return;
      // entry_date is expected as YYYY-MM-DD
      const key = (typeof c.entry_date === 'string') ? c.entry_date : localISO(new Date(c.entry_date));
      h.completions = h.completions || {};
      h.completions[key] = true;
    });
  }catch(e){ console.error('loadHabits error', e); habits = []; }
}

// Save habits array to localStorage (no-op when using Supabase)
function saveHabits(){
  if(!supabaseClient){
    localStorage.setItem(HABITS_KEY, JSON.stringify(habits));
  } else {
    // persisted directly through Supabase operations
  }
}

// Create a new habit and persist
// Create a new habit and persist (type optional)
async function addHabit(name, type){
  if(!supabaseClient){
    const habit = { id: Date.now().toString(), name: name.trim(), type: type || 'other', completions: {} };
    habits.unshift(habit);
    saveHabits();
    renderHabitsGrid();
    return;
  }

  try{
    const { data, error } = await supabaseClient
      .from('habits')
      .insert({ name: name.trim(), type: type || 'other' })
      .select()
      .single();
    if(error){ console.warn('Error inserting habit', error); return; }
    const habit = { id: String(data.id), name: data.name, type: data.type || 'other', completions: {} };
    habits.unshift(habit);
    renderHabitsGrid();
  }catch(e){ console.error('addHabit error', e); }
}

// Toggle completion for a habit on a specific ISO date
async function toggleCompletion(habitId, isoDate){
  const h = habits.find(x => x.id === habitId);
  if(!h) return;

  if(!supabaseClient){
    if(h.completions && h.completions[isoDate]){
      delete h.completions[isoDate];
    } else {
      h.completions = h.completions || {};
      h.completions[isoDate] = true;
    }
    saveHabits();
    updateHabitRow(habitId);
    return;
  }

  try{
    const exists = h.completions && h.completions[isoDate];
    if(exists){
      const { error } = await supabaseClient
        .from('habit_completions')
        .delete()
        .match({ habit_id: Number(habitId), entry_date: isoDate });
      if(error) console.warn('Error deleting completion', error);
      delete h.completions[isoDate];
    } else {
      const { data, error } = await supabaseClient
        .from('habit_completions')
        .insert({ habit_id: Number(habitId), entry_date: isoDate })
        .select()
        .single();
      if(error) console.warn('Error inserting completion', error);
      h.completions = h.completions || {};
      h.completions[isoDate] = true;
    }
    updateHabitRow(habitId);
  }catch(e){ console.error('toggleCompletion error', e); }
}

// Compute current streak ending today for a habit (counts consecutive days before and including today)
function computeStreak(habit){
  let streak = 0;
  let cursor = new Date();
  // iterate backwards while completion exists (use localISO keys)
  while(true){
    const key = localISO(cursor);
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
    if(iso === localTodayISO) th.classList.add('today');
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
    const typeTag = document.createElement('span');
    typeTag.className = 'type-tag';
    typeTag.textContent = h.type || 'other';
    nameTd.appendChild(typeTag);

    // edit button (appears on row hover) - dataset used, click handled via delegated listener
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'edit-btn';
    editBtn.title = 'Edit habit';
    editBtn.innerHTML = '✎';
    editBtn.dataset.habitId = h.id;
    nameTd.appendChild(editBtn);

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
      if(iso === localTodayISO) td.classList.add('today');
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

function loadJournal(){
  const dateStr = localTodayISO;

  const dateEl = document.getElementById('current-date');
  if(!dateEl) return; // ✅ prevents crash on index.html

  dateEl.textContent = new Date().toLocaleDateString(undefined, {
    weekday:'long', year:'numeric', month:'short', day:'numeric'
  });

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
  }catch(e){
    console.error('Error loading journal', e);
  }
}

// Setup event handlers
async function init(){
  console.log('habit app init');
  // trace clicks for debugging (remove later)
  document.body.addEventListener('click', (e) => {
    // only log clicks that occur on buttons/controls for brevity
    const tgt = e.target;
    if(tgt && (tgt.tagName === 'BUTTON' || tgt.classList && tgt.classList.contains('btn-link') || tgt.classList && tgt.classList.contains('edit-btn'))){
      console.log('click-trace:', tgt.tagName, tgt.id || tgt.className, tgt);
    }
  }, {capture:true});

  // ensure habits are loaded before rendering
  await loadHabits();
  renderHabitsGrid();
  loadJournal();

  // Add habit via button (attach once — init runs on DOMContentLoaded)
  const addBtn = document.getElementById('open-add-habit');
  if(addBtn){
    addBtn.addEventListener('click', () => {
      console.log('addBtn clicked');
      try{ openHabitModal({ mode: 'add' }); }
      catch(err){ console.error('openHabitModal error', err); }
    });
  }

  // Month picker and navigation (guarded)
  const monthPicker = document.getElementById('month-picker');
  if(monthPicker){
    function updateMonthPicker(){
      const pad = (n) => n.toString().padStart(2,'0');
      monthPicker.value = `${currentYear}-${pad(currentMonth+1)}`;
    }

    const prev = document.getElementById('prev-month');
    const next = document.getElementById('next-month');
    if(prev) prev.addEventListener('click', () => {
      console.log('prev-month clicked');
      currentMonth--;
      if(currentMonth < 0){ currentMonth = 11; currentYear--; }
      updateMonthPicker();
      renderHabitsGrid();
    });
    if(next) next.addEventListener('click', () => {
      console.log('next-month clicked');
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
  } else {
    console.warn('month-picker not found in DOM');
  }

  // Journal buttons
  // (journal buttons removed from this page)

  // Modal elements
  const modal = document.getElementById('habit-modal');
  const inputName = document.getElementById('habit-name-input');
  const selectType = document.getElementById('habit-type-select');
  const saveBtn = document.getElementById('habit-save');
  const cancelBtn = document.getElementById('habit-cancel');
  let editingId = null;

  function openHabitModal({mode, habitId} = {mode:'add'}){
    modal.setAttribute('aria-hidden','false');
    if(mode === 'edit' && habitId){
      const h = habits.find(x => x.id === habitId);
      if(h){ inputName.value = h.name; selectType.value = h.type || 'other'; editingId = habitId; document.getElementById('modal-title').textContent = 'Edit Habit'; }
    } else {
      inputName.value = '';
      selectType.value = 'exercise';
      editingId = null;
      document.getElementById('modal-title').textContent = 'Add Habit';
    }
    inputName.focus();
  }

  // expose for debugging/testing from console
  window.openHabitModal = function(opts){
    try{ openHabitModal(opts); }
    catch(e){ console.error('openHabitModal(exposed) error', e); }
  };

  function closeHabitModal(){ modal.setAttribute('aria-hidden','true'); editingId = null; }

  // delegated click handler for edit buttons (works even though buttons are created earlier)
  document.addEventListener('click', (e) => {
    const target = e.target;
    if(!target) return;

    // delegated add button (covers cases where direct listener doesn't fire)
    const addBtnEl = e.target.closest && e.target.closest('#open-add-habit');
    if(addBtnEl){
      console.log('delegated addBtn clicked');
      try{ openHabitModal({ mode: 'add' }); }
      catch(err){ console.error('openHabitModal error', err); }
      return;
    }

    // edit button (pencil)
    if(target.classList && target.classList.contains('edit-btn')){
      e.stopPropagation();
      const id = target.dataset.habitId;
      console.log('edit-btn clicked', id);
      if(id) openHabitModal({ mode: 'edit', habitId: id });
      return;
    }
  });

  saveBtn.addEventListener('click', () => {
    const name = inputName.value.trim();
    const type = selectType.value;
    if(!name){ alert('Please enter a habit name'); inputName.focus(); return; }
    if(editingId){
      const h = habits.find(x => x.id === editingId);
      if(h){ h.name = name; h.type = type; saveHabits(); renderHabitsGrid(); }
    } else {
      addHabit(name, type);
    }
    closeHabitModal();
  });

  cancelBtn.addEventListener('click', () => { closeHabitModal(); });

  // close with Escape
  document.addEventListener('keydown', (e) => {
    if(e.key === 'Escape' && modal && modal.getAttribute('aria-hidden') === 'false') closeHabitModal();
  });
}

// Initialize when DOM ready
document.addEventListener('DOMContentLoaded', init);
