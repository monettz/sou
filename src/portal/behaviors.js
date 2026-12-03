// Makes every button and form in the portal screens do its job.
// Data is kept in the demo store (store.js), shared by /portal and /admin.
import { db, toast, nowLabel } from './store.js';

const $ = (sel, r) => r.querySelector(sel);
const $$ = (sel, r) => [...r.querySelectorAll(sel)];
const txt = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
// find a button or link by the start of its label
const byText = (root, start, sel = 'button, a') => $$(sel, root).filter(el => txt(el).toLowerCase().startsWith(start.toLowerCase()));
const on = (els, fn) => [].concat(els).filter(Boolean).forEach(el => { el.dataset.wired = '1'; el.addEventListener('click', (e) => { if (el.tagName === 'A' || el.type === 'submit') e.preventDefault(); fn(e, el); }); });
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pickFile = (accept) => new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); });
function download(name, content, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const selText = (el) => el ? (el.tagName === 'SELECT' ? txt(el.selectedOptions[0]) : el.value.trim()) : '';

/* ======================= generic behaviours ======================= */

// filter chips: one selected per group, and they filter the lists on the page when they can
function chipGroups(root) {
  $$('[role="group"], [role="radiogroup"], [role="tablist"]', root).forEach(group => {
    const chips = $$(':scope > button', group);
    if (!chips.length || group.closest('.seg') || group.getAttribute('aria-label') === '6-digit code') return;
    chips.forEach(chip => {
      if (chip.dataset.wired || chip.dataset.dcEv !== undefined) return;
      on(chip, () => {
        chips.forEach(c => { const sel = c === chip; c.classList.toggle('on', sel); if (c.hasAttribute('aria-checked')) c.setAttribute('aria-checked', sel); if (c.hasAttribute('aria-pressed')) c.setAttribute('aria-pressed', sel); });
        if (chip.dataset.custom) return;
        filterBy(root, chip);
      });
    });
  });
}
const LIST_ITEMS = 'tbody tr, .note, .item, .offer, .conv, .req, .ev, .rep, .member';
function filterBy(root, chip) {
  const label = txt(chip).split('·')[0].trim();
  const items = $$(LIST_ITEMS, root);
  if (!items.length) return;
  if (/^(all|everything|everyone)\b/i.test(label)) { items.forEach(i => { i.style.display = ''; }); return; }
  const keys = [label, label.replace(/s$/i, ''), label.split(' ').pop()].map(k => k.toLowerCase()).filter(k => k.length > 2);
  const test = /needs attention/i.test(label)
    ? (i) => !!$('.warn', i)
    : (i) => { const t = (i.dataset.course || '') + ' ' + txt(i).toLowerCase(); return keys.some(k => t.includes(k)); };
  if (!items.some(test)) return; // nothing to filter on (e.g. period chips)
  items.forEach(i => { i.style.display = test(i) ? '' : 'none'; });
}

// search boxes filter the lists on the page
function searchBoxes(root) {
  $$('input[placeholder]', root).filter(i => /^(search|find)/i.test(i.placeholder)).forEach(input => {
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      $$(LIST_ITEMS, root).forEach(i => { i.style.display = !q || txt(i).toLowerCase().includes(q) ? '' : 'none'; });
    });
  });
}

// anything still not wired gives honest feedback instead of doing nothing
function fallback(root) {
  $$('button, a[href="#"]', root).forEach(el => {
    if (el.dataset.wired || el.dataset.dcEv !== undefined || el.dataset.demoRole || el.hasAttribute('data-activate') || el.classList.contains('menu-toggle') || el.type === 'submit' || el.closest('form#login-form, form#staff-step1, form#staff-step2')) return;
    if (el.closest('[role="group"], [role="radiogroup"], .seg')) return;
    const label = txt(el) || el.getAttribute('aria-label') || 'Done';
    on(el, () => toast(`${label}: done`));
  });
}

/* ======================= notifications ======================= */
function renderNotifications(root, role) {
  const d = db.get();
  const typeOf = (t) => /crash course/i.test(t) ? 'crash' : /message|chat/i.test(t) ? 'chat' : /class/i.test(t) ? 'class' : /pay/i.test(t) ? 'payment' : /approv|enrol/i.test(t) ? 'approval' : /login|account|student/i.test(t) ? 'account' : /report/i.test(t) ? 'report' : /homework|quiz|answer|mark/i.test(t) ? 'homework' : 'lesson';
  const col = $(`[data-role="${role}"]`, root); if (!col) return;
  const today = $('.grp', col);
  d.notifications.filter(n => n.role === 'all' || n.role === role).slice().reverse().forEach(n => {
    const ty = typeOf(n.title);
    const tpl = $(`.n[data-type="${ty}"]`, col) || $('.n', col);
    const el = tpl.cloneNode(true);
    el.classList.add('new'); el.dataset.type = ty;
    $('b', el).textContent = n.title; $('small', el).textContent = n.sub || '';
    $('.tm', el).firstChild.textContent = 'Just now';
    today.prepend(el);
  });
  const count = () => {
    const c = $$('.n.new', col).length; const s = $('#nt-sub', root);
    if (s) s.textContent = c ? `${c} new since your last visit` : 'You are all caught up';
    // keep the bell's number in step
    $$('.sou-bell', root).forEach(bell => { const n = $('.sou-bell-n', bell); bell.setAttribute('aria-label', c ? `Notifications, ${c} new` : 'Notifications'); if (!c) n?.remove(); else if (n) n.textContent = c > 9 ? '9+' : c; });
  };
  $$('.n', col).forEach(el => {
    if (d.readNotes.includes(txt($('b', el)))) el.classList.remove('new');
    el.tabIndex = 0; el.setAttribute('role', 'button');
    const read = () => { el.classList.remove('new'); db.update(x => { const t = txt($('b', el)); if (!x.readNotes.includes(t)) x.readNotes.push(t); }); count(); };
    el.addEventListener('click', read);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); read(); } });
  });
  count();
  on($('#nt-markall', root), () => { $$('.n.new', col).forEach(n => n.click()); toast('All notifications marked as read'); });
}

/* ======================= per-screen behaviours ======================= */
const SAMPLE_NOTE_LESSON = 'Module 2 · L3';

const screens = {
  /* ---------- logins ---------- */
  'Login-Student'(root) { on(byText(root, 'Forgot password'), () => { const em = $('#em', root).value.trim(); toast(em ? `A reset link has been sent to ${em}` : 'Enter your email first, then press Forgot password'); }); },
  'Login-Staff'(root) { on(byText(root, 'Forgot password'), () => { const em = $('#se', root).value.trim(); toast(em ? `A reset link has been sent to ${em}` : 'Enter your work email first'); }); },
  'Activate-Account'(root) {
    on(byText(root, 'Set my password'), () => $('#p1', root)?.focus());
    const p1 = $('#p1', root), p2 = $('#p2', root), act = $('[data-activate]', root);
    if (p1) { p1.value = ''; p2.value = ''; }
    act?.addEventListener('click', (e) => {
      if (!p1.value || p1.value.length < 8 || !/\d/.test(p1.value)) { e.preventDefault(); e.stopImmediatePropagation(); toast('Use at least 8 characters including a number', 'err'); p1.focus(); return; }
      if (p1.value !== p2.value) { e.preventDefault(); e.stopImmediatePropagation(); toast('The two passwords do not match', 'err'); p2.focus(); return; }
      if (!$('#tc', root).checked) { e.preventDefault(); e.stopImmediatePropagation(); toast('Please accept the terms to continue', 'err'); }
    }, true);
  },

  /* ---------- student ---------- */
  'Student-Dashboard'(root, ctx) {
    const d = db.get();
    const courses = byText(root, 'My courses', 'h2')[0]?.nextElementSibling;
    d.purchases.forEach(name => {
      const card = courses?.firstElementChild?.cloneNode(true); if (!card) return;
      $('.chip', card).textContent = 'Crash course';
      $('b', card).textContent = name;
      $('.small', card).textContent = 'Purchased · 0 of 15 lessons';
      $('.bar i', card).style.width = '0%';
      courses.appendChild(card);
    });
    const hwHead = byText(root, 'Homework', 'h2')[0]?.parentElement;
    d.homework.forEach(h => {
      const row = hwHead?.nextElementSibling?.cloneNode(true); if (!row) return;
      $('b', row).textContent = h.title; $('.small', row).textContent = `${h.course} · due ${h.due} · new`;
      hwHead.after(row);
    });
    if (d.quizResult) { const r = byText(root, 'Quiz: Letters that join', 'b')[0]?.closest('.row'); if (r) { $('.small', r).textContent = `Arabic · submitted · ${d.quizResult.score}/${d.quizResult.total} multiple-choice`; const b = $('a.btn', r); if (b) b.textContent = 'Review'; } }
    if (d.lessonDone) { const s = byText(root, 'You stopped at', 'span')[0]; if (s) s.textContent = 'Lesson 3 complete · next: Lesson 4'; }
    on(byText(root, 'Join on Google Meet'), () => toast('The Google Meet link opens 10 minutes before class (Monday 7:00 PM)'));
    on(byText(root, 'Manage payment card'), () => toast('Your card ending 4242 is used for auto-pay. You can change it from here once payments are live.'));
  },

  'Student-Lesson'(root) {
    const d = db.get();
    const list = $('.note', root)?.parentElement;
    const tpl = $('.note', root);
    // notes belong to a lesson: the panel shows the notes of the lesson that is open
    const lessonKey = (n) => (n === 3 ? SAMPLE_NOTE_LESSON : `Module 2 · L${n}`);
    const addNote = (n) => { const el = tpl.cloneNode(true); el.dataset.lesson = n.lesson; $('.time', el).textContent = n.time; $('span', el).textContent = n.text; list.insertBefore(el, list.firstElementChild); };
    $$('.note', root).forEach(n => { n.dataset.lesson = SAMPLE_NOTE_LESSON; });
    d.notes.filter(n => /^Module 2 · L\d$/.test(n.lesson)).forEach(addNote);
    $$('.note', root).forEach(n => { const t = txt($('span', n)); if (d.hiddenSeed.includes(t)) n.remove(); else if (d.noteEdits[t]) $('span', n).textContent = d.noteEdits[t]; });
    const empty = document.createElement('span'); empty.className = 'small'; empty.textContent = 'No notes for this lesson yet. Pause the video and write one.';
    list?.appendChild(empty);
    const noteTime = $('label[for="nt"] .time', root);
    const showNotes = (n) => { const key = lessonKey(n); let shown = 0; $$('.note', root).forEach(el => { const on = el.dataset.lesson === key; el.style.display = on ? '' : 'none'; if (on) shown++; }); empty.style.display = shown ? 'none' : ''; };
    const ta = $('#nt', root);
    on(byText(root, 'Save note'), () => {
      const text = ta.value.trim(); if (!text) { toast('Write your note first', 'err'); ta.focus(); return; }
      const cur = db.get().lessonCurrent || 3; const at = noteTime ? txt(noteTime) : '04:35';
      const n = { id: Date.now(), text, lesson: lessonKey(cur), time: at, course: 'Arabic', written: nowLabel() };
      db.update(x => x.notes.unshift(n)); addNote(n); ta.value = ''; showNotes(cur);
      toast(`Note saved at ${at} · you will find it in your Diary`);
    });
    // module playlist: open any lesson you have reached, lessons unlock in order, the quiz opens at the end
    const LESSONS = [
      { n: 1, title: 'Letter shapes at the start of a word', len: '10:02', glyphs: ['بـ', 'تـ', 'ثـ'] },
      { n: 2, title: 'Middle and end shapes', len: '11:40', glyphs: ['ـبـ', 'ـتـ', 'ـث'] },
      { n: 3, title: 'Joining the letters', len: '12:10', glyphs: ['ب', 'ت', 'ث'], resume: '04:35' },
      { n: 4, title: 'Letters that never join forward', len: '09:15', glyphs: ['ا', 'د', 'ر', 'و'] },
    ];
    const ICON_DONE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
    const ICON_LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
    const ICON_PLAY = '<svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg>';
    const state = () => { const x = db.get(); const done = new Set(x.lessonsDone || [1, 2]); if (x.lessonDone) done.add(3); return { done, current: x.lessonCurrent || 3 }; };
    const unlocked = (n, done) => n === 1 || done.has(n - 1);
    const card = byText(root, 'Module 2 · Joining letters', 'h2')[0]?.parentElement;
    const quizRow = $$('.les', card).pop();
    const doneBtn = byText(root, 'Mark as complete')[0];
    const glyphBox = $('[lang="ar"][dir="rtl"]', root);
    const timeLabel = $$('span', root).find(s => /^\d\d:\d\d \/ \d\d:\d\d$/.test(txt(s)));
    const chip = $('main .chip', root);
    const h1 = $('main h1', root);
    const meta = h1?.nextElementSibling;
    const marks = $$('[title^="Note at"]', root);
    const fill = marks[0]?.parentElement.querySelector('i');
    // header with progress
    const head = $('h2', card);
    const prog = document.createElement('div');
    prog.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:-2px 0 8px';
    prog.innerHTML = '<span class="small" data-prog></span><div style="height:6px;border-radius:999px;background:#F0E2CC;overflow:hidden"><i data-progbar style="display:block;height:100%;width:0;background:#3F7D4E;border-radius:999px;transition:width .4s"></i></div>';
    head.after(prog);
    const rows = $$('.les', card).slice(0, 4);
    const paint = () => {
      const { done, current } = state();
      rows.forEach((row, i) => {
        const L = LESSONS[i]; const isDone = done.has(L.n); const open = unlocked(L.n, done); const now = L.n === current;
        row.classList.toggle('now', now); row.classList.toggle('locked', !open);
        row.setAttribute('aria-current', now ? 'true' : 'false'); row.setAttribute('aria-disabled', open ? 'false' : 'true');
        const dot = $('.dot', row); dot.className = 'dot' + (isDone ? ' done' : ''); dot.style.borderColor = now && !isDone ? '#8A6F4D' : '';
        dot.innerHTML = isDone ? ICON_DONE : !open ? ICON_LOCK : now ? ICON_PLAY : '';
        $('.small', row).textContent = now ? 'Watching' : isDone ? `Done · ${L.len}` : open ? L.len : 'Locked';
      });
      const quizOpen = done.has(4);
      quizRow.classList.toggle('locked', !quizOpen); quizRow.setAttribute('aria-disabled', quizOpen ? 'false' : 'true');
      $('.dot', quizRow).innerHTML = quizOpen ? '' : ICON_LOCK;
      $('.small', quizRow).textContent = quizOpen ? '4 questions · open' : 'Opens after lesson 4';
      const n = [1, 2, 3, 4].filter(k => done.has(k)).length;
      $('[data-prog]', prog).textContent = `${n} of 4 lessons done${quizOpen ? ' · quiz unlocked' : ''}`;
      $('[data-progbar]', prog).style.width = `${n * 25}%`;
      // the player shows the current lesson
      const L = LESSONS[current - 1];
      if (glyphBox) glyphBox.innerHTML = L.glyphs.map(g => `<span>${g}</span>`).join('');
      if (timeLabel) timeLabel.lastChild.textContent = `${L.resume || '00:00'} / ${L.len}`;
      if (fill) fill.style.width = L.resume ? '38%' : '0%';
      marks.forEach(m => { m.style.display = L.n === 3 ? '' : 'none'; });
      if (noteTime) noteTime.textContent = L.resume || '00:00';
      showNotes(L.n);
      if (chip) chip.textContent = `Module 2 · Lesson ${L.n}`;
      if (h1) h1.textContent = L.title;
      if (meta) meta.textContent = `Ustadha Hanan · ${parseInt(L.len, 10)} min · Lesson materials: worksheet (PDF)`;
      if (doneBtn) { const isDone = done.has(L.n); doneBtn.textContent = isDone ? 'Completed' : 'Mark as complete'; doneBtn.disabled = isDone; }
    };
    const open = (n) => {
      const { done } = state();
      if (!unlocked(n, done)) { toast(`Finish lesson ${n - 1} first to unlock this one`, 'err'); return; }
      db.update(x => { x.lessonCurrent = n; }); paint();
      root.querySelector('main')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    rows.forEach((row, i) => {
      row.tabIndex = 0; row.setAttribute('role', 'button'); row.dataset.wired = '1';
      row.addEventListener('click', () => open(i + 1));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i + 1); } });
    });
    quizRow.tabIndex = 0; quizRow.setAttribute('role', 'button');
    const openQuiz = () => { if (!state().done.has(4)) { toast('Finish lesson 4 to unlock the quiz', 'err'); return; } location.hash = '#/homework'; };
    quizRow.addEventListener('click', openQuiz);
    quizRow.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openQuiz(); } });
    on(doneBtn, () => {
      const { current } = state();
      db.update(x => { const s = new Set(x.lessonsDone || [1, 2]); if (x.lessonDone) s.add(3); s.add(current); x.lessonsDone = [...s]; if (current === 3) x.lessonDone = true; });
      if (current < 4) { toast(`Lesson ${current} complete · lesson ${current + 1} is unlocked`); db.update(x => { x.lessonCurrent = current + 1; }); }
      else toast('Module complete · the quiz is unlocked');
      paint();
    });
    paint();
    on(byText(root, 'Download worksheet'), () => { download('joining-the-letters-worksheet.txt', 'SOU · Arabic Beginners · Module 2, Lesson 3: Joining the letters\n\n1. Join: ب + ت + ث\n2. Write the word "book" (كتاب)\n3. Circle the letters that never join forward: ا د ذ ر ز و\n'); toast('Worksheet downloaded'); });
    const pause = $('button[aria-label="Pause"], button[aria-label="Play"]', root);
    on(pause, () => { const playing = pause.getAttribute('aria-label') === 'Pause'; pause.setAttribute('aria-label', playing ? 'Play' : 'Pause'); pause.innerHTML = playing ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l11 7-11 7z"/></svg>' : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>'; });
  },

  'Student-Diary'(root) {
    const d = db.get();
    const notes = $$('.note', root);
    const list = notes[0]?.parentElement;
    // tag every note with its course so the filter chips work
    let course = 'arabic';
    [...list.children].forEach(el => { if (el.matches('span.small')) course = /qur/i.test(txt(el)) ? "qur'an" : 'arabic'; else if (el.matches('.note')) el.dataset.course = course; });
    const tpl = notes[1] || notes[0];
    d.notes.forEach(n => {
      const el = tpl.cloneNode(true); el.classList.remove('sel'); el.dataset.course = 'arabic'; el.dataset.id = n.id;
      $('.jump', el).lastChild.textContent = n.time; $('b', el).textContent = n.text; $('.small', el).textContent = `Written ${n.written}`;
      $('.chip', el)?.remove();
      list.firstElementChild.after(el);
    });
    $$('.note', root).forEach(el => {
      const b = $('b', el); const orig = txt(b);
      if (!el.dataset.id) { if (d.hiddenSeed.includes(orig)) { el.remove(); return; } if (d.noteEdits[orig]) b.textContent = d.noteEdits[orig]; }
      on($('[aria-label="Delete note"]', el), () => {
        if (!confirm('Delete this note?')) return;
        db.update(x => { if (el.dataset.id) x.notes = x.notes.filter(n => String(n.id) !== el.dataset.id); else x.hiddenSeed.push(orig); });
        el.remove(); toast('Note deleted');
      });
      on($('[aria-label="Edit note"]', el), () => {
        b.contentEditable = 'true'; b.focus(); document.getSelection().selectAllChildren(b);
        b.addEventListener('blur', () => {
          b.contentEditable = 'false'; const t = txt(b); if (!t) return;
          db.update(x => { if (el.dataset.id) { const n = x.notes.find(n => String(n.id) === el.dataset.id); if (n) n.text = t; } else x.noteEdits[orig] = t; });
          toast('Note updated');
        }, { once: true });
      });
      $$('.jump', el).forEach(j => j.addEventListener('click', () => {}));
    });
  },

  'Student-Quiz'(root) {
    // a started quiz must be finished before leaving it
    root.addEventListener('click', (e) => {
      const link = e.target.closest('a[href]');
      if (!link || !root.querySelector('main[data-inprogress="true"]')) return;
      e.preventDefault(); e.stopPropagation();
      toast('Finish the quiz first · once started it must be completed', 'err');
    }, true);
    const submit = byText(root, 'Submit quiz')[0];
    submit?.addEventListener('click', () => setTimeout(() => {
      const m = txt(document.querySelector('#app')).match(/(\d) \/ 3/);
      if (m) { db.update(x => { x.quizResult = { score: +m[1], total: 3 }; }); db.notify('teacher', 'Quiz submitted: Letters that join', `Aisha Rahman · ${m[1]}/3 · 1 written answer to mark`); toast('Quiz submitted · saved to your progress'); }
    }, 60));
  },

  'Student-Chat'(root) { chat(root, 'student'); },
  'Teacher-Chat'(root) { chat(root, 'teacher'); },

  'Student-Calendar'(root) {
    calendarClasses(root, 'student');
    let week = 0;
    const sub = byText(root, 'Week of', 'span')[0];
    const days = $$('.day', root);
    const base = new Date(2026, 10, 24);
    const draw = () => {
      days.forEach((dEl, i) => { const dt = new Date(base); dt.setDate(base.getDate() + week * 7 + i); $('.dh b', dEl).textContent = dt.getDate(); dEl.classList.toggle('today', week === 0 && i === 0); $$('.hw', dEl).forEach(h => { h.style.display = week === 0 ? '' : 'none'; }); });
      const a = new Date(base); a.setDate(base.getDate() + week * 7); const b = new Date(a); b.setDate(a.getDate() + 6);
      const f = (x) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
      if (sub) sub.textContent = `Week of ${f(a)} – ${f(b)} · your classes, homework due dates and events`;
    };
    on($('[aria-label="Previous week"]', root), () => { week--; draw(); });
    on($('[aria-label="Next week"]', root), () => { week++; draw(); });
    on(byText(root, 'Today'), () => { week = 0; draw(); });
    on(byText(root, 'Join on Google Meet'), () => toast('The Join button opens Google Meet 10 minutes before class (today 6:00 PM)'));
    on(byText(root, 'Manage connection'), () => toast('Google Calendar is connected to aisha.r@example.com'));
    $$('.ev', root).forEach(ev => { ev.addEventListener('click', (e) => { if (ev.classList.contains('hw')) return; e.preventDefault(); toast(`${txt($('b', ev))} · ${txt(ev).replace(txt($('b', ev)), '').trim()}`); }); });
  },

  'Student-Library'(root, ctx) {
    const d = db.get();
    const sections = $$('h2.h2', root).map(h => h.parentElement);
    $$('[role="group"] button', root).forEach(c => { c.dataset.custom = '1'; c.addEventListener('click', () => {
      const t = txt(c).toLowerCase();
      sections.forEach(s => { const h = txt($('h2', s)).toLowerCase(); s.style.display = t.startsWith('everything') || (t.startsWith('books') && h.startsWith('books')) || (t.startsWith('videos') && h.startsWith('videos')) || (t.startsWith('crash') && h.startsWith('crash')) ? '' : 'none'; });
    }); });
    // items added by admins
    const books = $('.grid', sections.find(s => /^books/i.test(txt($('h2', s)))) || root);
    d.library.forEach(item => { const el = books?.firstElementChild?.cloneNode(true); if (!el) return; $('.cover', el).textContent = item.title.slice(0, 18); $('b', el).textContent = item.title; $('.small', el).textContent = `${item.kind} · added by SOU`; books.appendChild(el); });
    $$('.item', root).forEach(it => on(it, () => { const t = txt($('b', it)); if ($('.tag', it)) { download(`${t.replace(/\W+/g, '-').toLowerCase()}.txt`, `${t}\n\nSOU Library (demo copy)`); toast(`${t} downloaded`); } else { toast(`Playing: ${t}`); } }));
    const buy = (name, btn) => {
      if (d.purchases.includes(name)) { toast(`${name} is already in My courses`); return; }
      if (!confirm(`Buy the crash course "${name}" for £300?\n\n(Demo: no payment is taken.)`)) return;
      db.update(x => { x.purchases.push(name); }); db.notify('super', `Crash course bought: ${name}`, 'Aisha Rahman · £300');
      btn.textContent = 'In My courses'; toast(`${name} added to My courses`);
    };
    $$('.offer', root).forEach(o => { const name = txt($('b', o)); const b = byText(o, 'Buy now')[0]; if (d.purchases.includes(name) && b) b.textContent = 'In My courses'; on(b, () => buy(name, b)); });
    const banner = byText(root, 'Buy now')[0];
    on(banner, () => buy('Fiqh of prayer', banner));
    on(byText(root, 'See details'), () => toast('Fiqh of prayer · 15 live lessons with Ustadha Hafssa B · starts Monday 2 December'));
  },

  'Student-Reports'(root) {
    const d = db.get();
    const list = $('.rep', root)?.parentElement;
    const art = $('article', root);
    d.reports.forEach(r => { const el = $('.rep', root).cloneNode(true); el.classList.remove('sel'); $('.tag', el).textContent = r.kind; $('b', el).textContent = r.title; $('.small', el).textContent = `From SOU Support · ${r.sent}`; el.dataset.msg = r.msg || ''; list.insertBefore(el, list.firstElementChild); });
    $$('.rep', root).forEach(el => on(el, () => {
      $$('.rep', root).forEach(x => x.classList.toggle('sel', x === el));
      const h = $('h2', art); h.textContent = `Aisha Rahman · ${txt($('b', el))}`;
      const kind = $('span.small', art); if (kind) kind.textContent = txt($('.tag', el)).toUpperCase();
      if (el.dataset.msg) toast(el.dataset.msg);
    }));
    on(byText(root, 'Download PDF'), () => window.print());
  },

  'Notifications'(root, ctx) {
    renderNotifications(root, ctx.who()?.role || 'student');
  },

  /* ---------- teacher ---------- */
  'Teacher-Dashboard'(root) {
    const d = db.get();
    on(byText(root, 'Start on Google Meet'), (e, b) => {
      db.update(x => { x.teacherStarted = true; });
      const what = txt($('b', b.closest('.row')) || b).split('·').slice(1).join('·').trim();
      toast(`Starting ${what || 'your class'} on Google Meet · your attendance is recorded`);
    });
    const p = d.pending.filter(x => !d.reviewed[x.title]).length;
    if (p) { const c = byText(root, 'Arabic for travellers', 'b')[0]?.parentElement; c?.insertAdjacentHTML('afterend', `<div style="display:flex;justify-content:space-between;gap:10px;font-size:14px"><b>${p} item(s) you sent</b><span style="display:inline-flex;padding:3px 9px;border-radius:999px;background:#F7E7CE;color:#6E583C;font:700 12px/1.2 Nunito,sans-serif">Waiting for approval</span></div>`); }
    Object.entries(d.reviewed).forEach(([t, s]) => { const tag = byText(root, t, 'b')[0]?.nextElementSibling; if (tag) tag.textContent = s === 'approved' ? 'Live' : 'Changes requested'; });
  },

  'Teacher-Student-Profile'(root) {
    const d = db.get();
    const marks = $$('button', byText(root, 'Mark this answer', 'span')[0]?.closest('form') || root).filter(b => /^(Correct|Partly|Incorrect)/.test(txt(b)));
    const setMark = (m) => { marks.forEach(b => b.classList.toggle('p', txt(b).startsWith(m))); const tag = byText(root, 'Written answer to mark', '.tag')[0] || byText(root, 'Marked', '.tag')[0]; if (tag) { tag.textContent = `Marked · ${m}`; tag.className = 'tag ok'; } };
    if (d.marks.q4) setMark(d.marks.q4);
    marks.forEach(b => on(b, () => { const m = txt(b).split(' ')[0]; db.update(x => { x.marks.q4 = m; }); setMark(m); toast(`Q4 marked ${m.toLowerCase()} · Aisha's score is updated`); }));
    const tpl = $('.note', root); const list = tpl?.parentElement;
    d.notes.forEach(n => { const el = tpl.cloneNode(true); $('.time', el).textContent = `${n.lesson} · ${n.time}`; $('span', el).textContent = n.text; $$('button, .chip', el).forEach(x => x.remove()); el.insertAdjacentHTML('beforeend', '<span style="font:700 12px/1.2 Nunito,sans-serif;color:#2F6B3D">New</span>'); list.insertBefore(el, tpl); });
    d.diaryComments.forEach(c => { const n = byText(root, c.note, '.note span')[0]?.closest('.note'); n?.insertAdjacentHTML('beforeend', `<span class="chip" style="align-self:flex-start;background:#EEF5EF;color:#2F6B3D">You replied: "${esc(c.text)}"</span>`); });
    $$('.note', root).forEach(n => { const b = byText(n, 'Add a comment', 'button')[0]; on(b, () => { const t = prompt('Your comment for Aisha:'); if (!t) return; const note = txt($('span', n)); db.update(x => x.diaryComments.push({ note, text: t })); b.insertAdjacentHTML('afterend', `<span class="chip" style="align-self:flex-start;background:#EEF5EF;color:#2F6B3D">You replied: "${esc(t)}"</span>`); b.remove(); toast('Comment added to Aisha\'s diary'); }); });
    const cm = $('#cm', root); cm?.addEventListener('change', () => toast('Comment saved'));
  },

  'Teacher-Calendar'(root) {
    calendarClasses(root, 'teacher');
    // every class in the calendar opens straight into Google Meet
    $$('.week .ev', root).forEach(ev => {
      ev.tabIndex = 0; ev.setAttribute('role', 'button'); ev.title = 'Start on Google Meet'; ev.style.cursor = 'pointer';
      const go = () => { db.update(x => { x.teacherStarted = true; }); toast(`Starting ${txt($('b', ev))} at ${txt($('.et', ev))} on Google Meet`); };
      ev.addEventListener('click', go); ev.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    const d = db.get();
    $$('.seg', root).forEach(seg => {
      const name = seg.getAttribute('aria-label');
      const btns = $$('button', seg); const cls = ['p', 'l', 'a'];
      const set = (i) => btns.forEach((b, j) => { b.classList.remove('p', 'l', 'a'); if (j === i) b.classList.add(cls[j]); b.setAttribute('aria-pressed', j === i); });
      if (d.attendance[name]) set(cls.indexOf(d.attendance[name]));
      btns.forEach((b, i) => on(b, () => set(i)));
    });
    on(byText(root, 'Save attendance'), () => {
      const a = {}; $$('.seg', root).forEach(seg => { const b = $('button.p, button.l, button.a', seg); a[seg.getAttribute('aria-label')] = b ? [...b.classList].find(c => ['p', 'l', 'a'].includes(c)) : 'p'; });
      db.update(x => { x.attendance = a; });
      const absent = Object.entries(a).filter(([, v]) => v === 'a').map(([k]) => k);
      absent.forEach(n => db.notify('support', `${n} was absent`, 'Arabic Beginners · today 4:00 PM'));
      toast('Attendance saved · Light admins can see it');
    });
    on(byText(root, 'Start on Google Meet'), () => { db.update(x => { x.teacherStarted = true; }); toast('Class started · your attendance is recorded. Google Meet opens in a new tab once Google Workspace is connected.'); });
  },

  'Teacher-Library'(root) { libraryManager(root); },
  'Admin-Library'(root) { libraryManager(root); },

  'Teacher-Quiz-Builder'(root, ctx) {
    formBuilder(root);
    const qWrap = null;
    const adders = [];
    adders.forEach(b => on(b, () => {
      const kind = txt(b).replace('+ ', '');
      const n = $$('.q', qWrap).length + 1;
      const q = document.createElement('div'); q.className = 'q';
      q.innerHTML = `<span class="chip" style="align-self:flex-start">${n} · ${esc(kind)}</span><label class="field">Question<input placeholder="Type the question" style="font:400 15px/1.4 Poppins,sans-serif;border:1px solid #CDB48D;border-radius:12px;padding:11px 14px;min-height:46px;box-sizing:border-box"></label>${kind === 'Multiple choice' ? '<span class="small">Add 4 options and tick the right one after saving.</span>' : ''}<button type="button" style="align-self:flex-start;border:0;background:none;color:#8E2F1F;font:700 13px/1 Nunito,sans-serif;cursor:pointer;min-height:36px">Remove question</button>`;
      b.parentElement.before(q); $('input', q).focus();
      on($('button', q), () => q.remove());
      const cnt = byText(root, '4 questions', 'span')[0] || $('.small', qWrap); if (cnt) cnt.textContent = `${$$('.q', qWrap).length} questions`;
    }));
    on(byText(root, 'Save draft'), () => toast('Draft saved'));
    const show = $('#qs', root);
    if (show) { show.checked = db.get().showAnswers !== false; show.addEventListener('change', () => { db.update(x => { x.showAnswers = show.checked; }); toast(show.checked ? 'Students will see the right answers after submitting' : 'Students will only see right / wrong, not the answers'); }); }
    on(byText(root, 'Preview as student'), () => ctx.go(ctx.linkTo('Student-Lesson-Quiz')));
    const drop = byText(root, 'Drop a video', 'b')[0]?.parentElement;
    if (drop) { drop.style.cursor = 'pointer'; drop.tabIndex = 0; drop.setAttribute('role', 'button'); on(drop, async () => { const f = await pickFile('video/*,.pdf'); if (!f) return; $('b', drop).textContent = `${f.name} · ready`; toast(`${f.name} uploaded to Lesson 4`); }); }
    const tag = byText(root, 'Lesson 4 · Draft', 'span')[0];
    const d = db.get();
    if (d.pending.some(p => p.title === 'Lesson 4: Letters that never join (new upload)') && tag) tag.textContent = 'Lesson 4 · Waiting for approval';
    on(byText(root, 'Submit for approval'), () => {
      const title = 'Lesson 4: Letters that never join (new upload)';
      db.update(x => { if (!x.pending.some(p => p.title === title)) x.pending.push({ title, kind: 'Lesson', by: 'Ustadha Hanan' }); });
      db.notify('support', 'Course waiting for approval', `${title} · Ustadha Hanan`);
      if (tag) tag.textContent = 'Lesson 4 · Waiting for approval';
      toast('Sent to SOU for approval · it goes live once a Light admin approves it');
    });
  },

  'Student-Courses'(root) {
    const tpl = $('#crash-tpl', root); if (!tpl) return;
    db.get().purchases.forEach(name => { const el = tpl.content.firstElementChild.cloneNode(true); $('[data-name]', el).textContent = name; $('a', el).setAttribute('href', '#/lesson'); tpl.before(el); });
  },

  'Support-Students'(root) {
    const body = $('#stu-rows', root); if (!body) return;
    db.get().users.filter(u => /student/i.test(u.role)).forEach(u => body.insertAdjacentHTML('afterbegin', `<tr><td><b>${esc(u.name)}</b><br><span class="small">${esc(u.email || '')}</span></td><td>Just added</td><td>To be assigned</td><td><span class="tag mid">Waiting</span></td><td><span class="tag info">New</span></td><td><a class="btn" href="#/support/view">Open</a></td></tr>`));
  },

  'Admin-Activity'(root) {
    const body = $('#log-rows', root);
    db.get().users.slice().reverse().forEach(u => body?.insertAdjacentHTML('afterbegin', `<tr data-date="2026-12-03"><td>Recently</td><td>${u.role === 'teacher' || u.role === 'support' ? 'Yasmine (Super admin)' : 'SOU Support'}</td><td>Created login for ${esc(u.name)} (${esc(u.role)})</td><td><span class="tag ok">Accounts</span></td></tr>`));
    (db.get().log || []).forEach(l => body?.insertAdjacentHTML('afterbegin', `<tr data-date="2026-12-03"><td>${esc(l.at)}</td><td>Yasmine (Super admin)</td><td>${esc(l.text)}</td><td><span class="tag ok">${esc(l.type)}</span></td></tr>`));
    // pick a day on the calendar; the type filters work within that day
    const day = $('#log-date', root); let type = 'All';
    const chips = $$('[role="group"][aria-label="Type"] button', root);
    const show = () => {
      const v = day.value; let n = 0;
      $$('#log-rows tr', root).forEach(tr => { const okDay = !v || tr.dataset.date === v; const okType = type === 'All' || txt($('.tag', tr) || tr).toLowerCase().includes(type.toLowerCase().replace(/s$/, '')); tr.style.display = okDay && okType ? '' : 'none'; if (okDay && okType) n++; });
      $('#ld-none', root).hidden = n > 0;
      const dt = v ? new Date(v + 'T12:00') : null;
      $('#ld-label', root).textContent = dt ? (v === '2026-12-03' ? 'Today · ' : v === '2026-12-02' ? 'Yesterday · ' : '') + dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'All days';
    };
    chips.forEach(c => { c.dataset.custom = '1'; c.addEventListener('click', () => { type = txt(c).split('·')[0].trim(); setTimeout(show); }); });
    const step = (k) => { const dt = new Date((day.value || '2026-12-03') + 'T12:00'); dt.setDate(dt.getDate() + k); const v = dt.toISOString().slice(0, 10); if (v > '2026-12-03') return; day.value = v; show(); };
    day?.addEventListener('change', show);
    on($('#ld-prev', root), () => step(-1)); on($('#ld-next', root), () => step(1)); on($('#ld-today', root), () => { day.value = '2026-12-03'; show(); });
    if (day) show();
    on($('#log-csv', root), () => {
      const rows = $$('tr', root).filter(r => r.style.display !== 'none').map(r => $$('th,td', r).map(c => `"${txt(c).replace(/"/g, '""')}"`).join(','));
      download(`sou-activity-log-${day?.value || 'all'}.csv`, rows.join('\n'), 'text/csv'); toast('Activity log exported');
    });
  },

  'Support-Chats'(root) {
    const q = $('#chat-find', root); if (!q) return;
    q.addEventListener('input', () => {
      const v = q.value.trim().toLowerCase(); let n = 0;
      $$('.convb', root).forEach(b => { const hit = !v || txt(b).toLowerCase().includes(v); b.style.display = hit ? '' : 'none'; if (hit) n++; });
      $('#chat-none', root).hidden = n > 0;
    });
  },

  'Admin-View-Portal'(root) {
    $$('a.btn', root).forEach(a => a.addEventListener('click', () => {
      // seeing the Light admin's portal shows their own menu, not the Super admin's
      if (/Light admin/i.test(txt(a))) { try { sessionStorage.setItem('sou-viewing-as', 'support'); } catch (e) { /* ignore */ } }
      const sel = $('select', a.closest('.card')); toast(`Viewing ${sel ? sel.value + "'s" : 'the Light admin'} portal · read-only · logged`);
    }));
  },

  'Admin-Payments'(root) {
    $$('[data-pay="remind"]', root).forEach(b => on(b, () => {
      const who = txt($('b', b.closest('.lrow'))).split('·')[0].trim();
      b.textContent = 'Reminder sent'; b.disabled = true;
      db.update(x => { (x.log = x.log || []).push({ text: `Payment reminder sent to ${who}`, type: "Payments", at: nowLabel() }); });
      toast(`Payment reminder emailed to ${who}`);
    }));
    on($('#pay-csv', root), () => {
      const rows = $$('tr', root).filter(r => r.style.display !== 'none').map(r => $$('th,td', r).map(c => `"${txt(c).replace(/"/g, '""')}"`).join(','));
      download('sou-payments-november.csv', rows.join('\n'), 'text/csv'); toast('Payments exported');
    });
  },

  'Admin-Settings'(root) {
    const saved = db.get().settings || {};
    $$('[data-sw]', root).forEach(sw => {
      const key = sw.dataset.sw;
      const set = (v) => { sw.classList.toggle('on', v); sw.setAttribute('aria-checked', v); };
      if (key in saved) set(!!saved[key]);
      on(sw, () => set(!sw.classList.contains('on')));
    });
    $$('.pk input', root).forEach((inp, i) => { const v = (saved.prices || {})[i]; if (v !== undefined) inp.value = v; });
    on($('#set-save', root), () => {
      const s = {}; $$('[data-sw]', root).forEach(sw => { s[sw.dataset.sw] = sw.classList.contains('on'); });
      s.prices = $$('.pk input', root).map(i => i.value);
      db.update(x => { x.settings = s; (x.log = x.log || []).push({ text: "School settings updated", type: "Accounts", at: nowLabel() }); });
      toast('Settings saved · the change is in the activity log');
    });
  },

  /* ---------- light admin ---------- */
  'Support-Dashboard'(root) {
    const d = db.get();
    const pend = d.pending.filter(x => !d.reviewed[x.title]).length;
    const stat = byText(root, 'Courses to approve', 'span')[0]?.nextElementSibling; if (stat && pend) stat.textContent = 2 + pend;
  },

  'Support-View-As'(root, ctx) {
    const edit = byText(root, 'Edit details')[0];
    on(edit, () => {
      const vals = $$('.kv b', root).slice(0, 2);
      const editing = edit.textContent.startsWith('Save');
      vals.forEach(v => { v.contentEditable = editing ? 'false' : 'true'; v.style.outline = editing ? '' : '2px dashed #CDB48D'; });
      edit.textContent = editing ? 'Edit details' : 'Save details';
      if (!editing) vals[0]?.focus(); else toast('Details saved');
    });
  },

  'Support-Calendar'(root) {
    const d = db.get();
    const ghost = $('.ev.new', root);
    const fill = (c) => { if (!ghost) return; ghost.classList.remove('new'); ghost.classList.add('h'); ghost.innerHTML = `<b>${esc(c.subject)} · ${esc(c.student.split(' (')[0])}</b><br>${esc(c.teacher.replace('Ustadha ', ''))} · ${esc(c.when)}`; };
    if (d.classes.length) fill(d.classes[d.classes.length - 1]);
    // date + time: the first class, how it repeats and (optionally) the last one
    const dateIn = $('#c4', root), timeIn = $('#c4t', root), rep = $('#c6', root), until = $('#c7', root), untilWrap = $('#c7wrap', root), sum = $('#c-sum', root);
    const parse = (v) => { const [y, m, dd] = (v || '').split('-').map(Number); return y ? new Date(y, m - 1, dd) : null; };
    const fmtDate = (dt) => dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const shortDate = (dt) => dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const fmtTime = (v) => { const [h, mi] = (v || '19:00').split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
    const read = () => {
      const first = parse(dateIn.value), last = parse(until.value), once = /once/i.test(selText(rep));
      return { first, last: once ? null : last, once, time: fmtTime(timeIn.value) };
    };
    // when each teacher is already teaching (weekday 0 = Monday, 24-hour start time)
    const BUSY = {
      'Ustadha Hanan': [[0, 16, 'Arabic Beginners group'], [2, 16, 'Arabic Beginners group'], [0, 18, 'Arabic 1-to-1 · Aisha R.'], [2, 18, 'Arabic 1-to-1 · Maryam K.'], [3, 18, 'Arabic 1-to-1 · Sumayyah H.'], [1, 19, 'Bundle · Fatima N.']],
      'Ustadha Hadjer': [[3, 16, "Qur'an group"], [1, 17, 'Tajweed · Hamza I.'], [2, 17, "Qur'an · Aisha R."]],
      'Ustadha Hafssa B': [[0, 17, 'Aqeedah · Layla S.'], [0, 19, 'Fiqh crash course'], [3, 19, 'Open day Q&A']],
      'Ustadha Safia': [[4, 17, 'Qaidah · Ali H.']],
    };
    const TEACHES = { 'Ustadha Hanan': ['Arabic'], 'Ustadha Hadjer': ["Qur'an", 'Tajweed', 'Qaidah'], 'Ustadha Hafssa B': ['Islamic Studies', 'Arabic'], 'Ustadha Safia': ['Qaidah', 'Arabic', "Qur'an"] };
    const dow = (dt) => (dt.getDay() + 6) % 7;
    const busyAt = (teacher, dt, timeV) => { const h = +(timeV || '19:00').split(':')[0]; return (BUSY[teacher] || []).find(([dd, hh]) => dd === dow(dt) && hh === h) || null; };
    const freeFor = (subject, dt, timeV, except) => Object.keys(BUSY).filter(t => t !== except && !busyAt(t, dt, timeV) && TEACHES[t].includes(subject));
    // one note per lesson: free, or busy with a suggestion
    const note = (el, teacherSel, subject, dt, timeV) => {
      const t = selText(teacherSel); const clash = dt && busyAt(t, dt, timeV);
      if (!clash) { el.className = 'av-note ok'; el.textContent = dt ? `${t} is free at that time.` : ''; return true; }
      const alts = freeFor(subject, dt, timeV, t);
      el.className = 'av-note busy';
      el.innerHTML = `<span><b>${esc(t)} is not available</b> · already teaching ${esc(clash[2])} at that time.${alts.length ? ` Free for ${esc(subject)}:` : ' No other teacher of this subject is free then; try another time.'}</span>${alts.map(a => `<button type="button" data-use="${esc(a)}" data-wired="1">Use ${esc(a)}</button>`).join('')}`;
      $$('[data-use]', el).forEach(b => b.addEventListener('click', () => { teacherSel.value = b.dataset.use; [...teacherSel.options].forEach(o => { if (o.textContent === b.dataset.use) o.selected = true; }); check(); }));
      return false;
    };
    const mainNote = document.createElement('div'); ($('#xrows', root) || sum.parentElement).before(mainNote);
    const extra = $('#xrows', root);
    const addRow = () => {
      const k = $$('.xrow', extra).length + 2;
      const row = document.createElement('div'); row.className = 'xrow';
      row.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font:800 14px/1.2 Nunito,sans-serif">Subject ${k}</b><button type="button" class="chip" data-wired="1" data-rm>Remove</button></div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><label class="field">Subject<select data-f="subject">${[...$('#c3', root).options].map(o => `<option>${esc(o.textContent)}</option>`).join('')}</select></label><label class="field">Teacher<select data-f="teacher">${[...$('#c2', root).options].map(o => `<option>${esc(o.textContent)}</option>`).join('')}</select></label></div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px"><label class="field">First class date<input data-f="date" type="date" min="2026-12-03" value="${dateIn.value}"></label><label class="field">Time<input data-f="time" type="time" step="900" value="18:00"></label></div>
        <div data-f="note"></div>`;
      const subj = $('[data-f="subject"]', row); subj.selectedIndex = 1; $('[data-f="teacher"]', row).selectedIndex = 1;
      $('[data-rm]', row).addEventListener('click', () => { row.remove(); $$('.xrow', extra).forEach((r, i) => { $('b', r).textContent = `Subject ${i + 2}`; }); check(); });
      $$('select, input', row).forEach(el => { el.addEventListener('change', check); el.addEventListener('input', check); });
      extra.appendChild(row); check();
    };
    on($('#c-more', root), addRow);
    const check = () => {
      const r = read(); untilWrap.style.display = r.once ? 'none' : '';
      sum.parentElement.style.background = '#EEF5EF'; sum.parentElement.style.color = '#1F4D2B';
      const bad = (msg) => { sum.textContent = msg; sum.parentElement.style.background = '#FBEAE6'; sum.parentElement.style.color = '#8E2F1F'; return null; };
      if (!r.first) return bad('Choose the date of the first class.');
      if (r.first < new Date(2026, 11, 3)) return bad('That date has already passed. Choose today or a later date.');
      if (r.last && r.last < r.first) return bad('The last class must be after the first one.');
      let free = note(mainNote, $('#c2', root), selText($('#c3', root)), r.first, timeIn.value);
      const rows = $$('.xrow', extra).map(row => { const v = (f) => $(`[data-f="${f}"]`, row); const dt = parse(v('date').value); const ok = note(v('note'), v('teacher'), selText(v('subject')), dt, v('time').value); if (!dt) ok === false; free = free && ok && !!dt; return { subject: selText(v('subject')), teacher: selText(v('teacher')), first: dt, dateV: v('date').value, time: fmtTime(v('time').value) }; });
      const repeatTxt = r.once ? 'One class only.' : `Then ${selText(rep).toLowerCase()}${r.last ? ` until ${fmtDate(r.last)}` : ', with no end date'}.`;
      const more = rows.length ? ` Also ${rows.map(x => `${x.subject} with ${x.teacher}${x.first ? ` from ${x.first.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} at ${x.time}` : ''}`).join('; ')}.` : '';
      if (!free) return bad(`Pick a free teacher or another time before adding.${more}`), null;
      sum.textContent = `First class: ${fmtDate(r.first)} at ${r.time}. ${repeatTxt}${more} A Google Meet link is made automatically.`;
      return { ...r, rows };
    };
    [dateIn, timeIn, rep, until, $('#c1', root), $('#c2', root), $('#c3', root)].forEach(el => { el?.addEventListener('input', check); el?.addEventListener('change', check); });
    check();
    const go = byText(root, 'Add to calendar')[0];
    on(go, () => {
      const r = check(); if (!r) { toast(sum.textContent, 'err'); return; }
      const student = selText($('#c1', root));
      const lessons = [{ subject: selText($('#c3', root)), teacher: selText($('#c2', root)), first: r.first, dateV: dateIn.value, time: r.time }, ...r.rows];
      lessons.forEach(l => {
        const day = l.first.toLocaleDateString('en-GB', { weekday: 'short' });
        const c = { student, teacher: l.teacher, subject: l.subject, when: `${day} ${l.time}`, date: l.dateV, until: r.last ? until.value : '', len: selText($('#c5', root)), repeat: selText(rep) };
        const dates = `from ${shortDate(l.first)}${r.last ? ` to ${shortDate(r.last)}` : ''}`;
        db.update(x => x.classes.push(c));
        db.notify('student', 'New class added to your calendar', `${c.subject} with ${c.teacher} · ${c.when} · ${r.once ? shortDate(l.first) : c.repeat.toLowerCase() + ' ' + dates} · Google Meet`);
        db.notify('teacher', 'New class assigned to you', `${student.split(' (')[0]} · ${c.subject} · ${c.when} · ${r.once ? shortDate(l.first) : c.repeat.toLowerCase() + ' ' + dates}`);
        fill(c);
      });
      toast(`${lessons.length} class${lessons.length === 1 ? '' : 'es'} added for ${student.split(' (')[0]} · teachers and student notified`);
      extra.innerHTML = ''; check();
    });

    // the week shown: pick any date, or step a week at a time
    const wk = $('#wk-date', root), heads = $$('.grid .th', root).slice(1);
    const showWeek = () => {
      const dt = parse(wk.value) || new Date(2026, 11, 3); const mon = new Date(dt); mon.setDate(dt.getDate() - dow(dt));
      heads.forEach((h, i) => { const x = new Date(mon); x.setDate(mon.getDate() + i); h.textContent = x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }); h.style.background = x.toDateString() === dt.toDateString() ? '#F7E7CE' : ''; });
      const fri = new Date(mon); fri.setDate(mon.getDate() + 4);
      $('#wk-label', root).textContent = `Week of ${mon.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${fri.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    };
    const step = (n) => { const dt = parse(wk.value) || new Date(2026, 11, 3); dt.setDate(dt.getDate() + n); wk.value = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; showWeek(); };
    wk?.addEventListener('change', showWeek);
    on($('#wk-prev', root), () => step(-7)); on($('#wk-next', root), () => step(7)); on($('#wk-today', root), () => { wk.value = '2026-12-03'; showWeek(); });
    if (wk) showWeek();

    // events (open days, exams, holidays) for everyone, students or teachers
    const evList = $('#ev-list', root);
    const SEED_EV = [{ title: 'Open day Q&A', date: '2026-12-10', time: '7:00 PM', who: 'Everyone', meet: true }, { title: 'End-of-term Arabic exam', date: '2026-12-17', time: '5:00 PM', who: 'Arabic students', meet: true }, { title: 'Winter break begins', date: '2026-12-21', time: 'All day', who: 'Everyone', meet: false }];
    const drawEv = () => {
      const evs = [...(db.get().events || []), ...SEED_EV].sort((a, b) => a.date.localeCompare(b.date));
      evList.innerHTML = evs.map(e => { const dt = parse(e.date); return `<div class="evi"><span class="evd">${dt.toLocaleDateString('en-GB', { month: 'short' })}<b>${dt.getDate()}</b></span><span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">${esc(e.title)}</b><span class="small">${dt.toLocaleDateString('en-GB', { weekday: 'long' })} · ${esc(e.time)} · ${esc(e.who)}${e.meet ? ' · Google Meet' : ''}</span></span></div>`; }).join('');
    };
    if (evList) {
      drawEv();
      $('#ev-form', root).addEventListener('submit', (e) => {
        e.preventDefault();
        const title = $('#e1', root).value.trim(); const dt = parse($('#e2', root).value);
        if (!title) { toast('Give the event a title', 'err'); $('#e1', root).focus(); return; }
        if (!dt) { toast('Choose the date of the event', 'err'); return; }
        const ev = { title, date: $('#e2', root).value, time: fmtTime($('#e3', root).value), who: selText($('#e4', root)), meet: $('#e5', root).checked };
        db.update(x => { (x.events = x.events || []).push(ev); });
        const when = `${dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${ev.time}${ev.meet ? ' · Google Meet' : ''}`;
        if (ev.who !== 'All teachers') db.notify('student', `New event: ${title}`, when);
        if (ev.who === 'Everyone' || ev.who === 'All teachers') db.notify('teacher', `New event: ${title}`, when);
        $('#e1', root).value = ''; drawEv(); toast(`"${title}" added to the calendar · ${ev.who.toLowerCase()} notified`);
      });
    }
  },

  'Support-Course-Approvals'(root) {
    const d = db.get();
    const list = $('.req', root)?.parentElement;
    d.pending.forEach(p => { const el = $('.req:not(.sel)', root).cloneNode(true); $('b', el).textContent = p.title; $('.small', el).textContent = `${p.kind} · ${p.by}`; $('.tag', el).textContent = p.kind; list.appendChild(el); });
    const detailTitle = $('h2.h2', byText(root, 'Approve & publish')[0]?.closest('.card') || root);
    const chip = byText(root, 'Waiting for approval')[0];
    const refresh = () => { const n = $$('.req', root).length; if (chip) chip.textContent = `Waiting for approval · ${n}`; if (!n) { detailTitle.closest('.card').innerHTML = '<h2 class="h2">All caught up</h2><p class="small">Nothing is waiting for approval.</p>'; } };
    $$('.req', root).forEach(el => { if (d.reviewed[txt($('b', el))]) el.remove(); });
    let current = $('.req.sel', root) || $('.req', root);
    const select = (el) => { current = el; $$('.req', root).forEach(x => x.classList.toggle('sel', x === el)); detailTitle.textContent = txt($('b', el)); const sub = detailTitle.nextElementSibling; if (sub) sub.textContent = txt($('.small', el)); };
    $$('.req', root).forEach(el => on(el, () => select(el)));
    if (current) select(current);
    const decide = (status) => {
      if (!current) return;
      const title = txt($('b', current)); const kind = txt($('.tag', current)); const by = txt($('.small', current)).split('·').pop().trim();
      db.update(x => { x.reviewed[title] = status; if (status === 'approved' && /book|video/i.test(kind)) x.library.push({ title, kind }); });
      if (status === 'approved') {
        if (/crash/i.test(kind)) db.notify('all', `New crash course: ${title}`, '15 lessons · £300 · see it in the Library');
        db.notify('teacher', `Approved: ${title}`, 'It is now live for students');
        toast(/crash/i.test(kind) ? `${title} published · everyone has been notified` : `${title} approved and published`);
      } else { db.notify('teacher', `Changes requested: ${title}`, txt($('#fb', root)) || 'See the note from SOU'); toast(`Sent back to ${by} with your note`); }
      const next = current.nextElementSibling || current.previousElementSibling;
      current.remove(); refresh(); if (next?.classList.contains('req')) select(next);
    };
    on(byText(root, 'Approve & publish'), () => decide('approved'));
    on(byText(root, 'Ask for changes'), () => decide('changes'));
    const addLib = byText(root, '+ Add to library')[0]; if (addLib) { addLib.dataset.custom = '1'; addLib.dataset.wired = '1'; }
    addLib?.addEventListener('click', async () => { const f = await pickFile('.pdf,video/*'); if (!f) return; const kind = /pdf$/i.test(f.name) ? 'Book (PDF)' : 'Video'; db.update(x => x.library.push({ title: f.name.replace(/\.[^.]+$/, ''), kind })); db.notify('student', 'New in the Library', f.name); toast(`${f.name} added to the Library`); });
  },

  'Support-Attendance'(root) {
    // period: this week, the month, or a whole year (how many classes each student attended that year)
    const P = {
      'Zainab Khan': { week: [1, 2, 1], month: [4, 8, 4], 2026: [61, 88, 27], 2025: [70, 80, 10] },
      'Ali Hassan': { week: [2, 2, 0], month: [5, 8, 3], 2026: [72, 88, 16], 2025: [40, 44, 4] },
      'Omar Bello': { week: [2, 2, 0], month: [6, 8, 2], 2026: [80, 88, 8], 2025: [0, 0, 0] },
      'Aisha Rahman': { week: [2, 2, 0], month: [7, 8, 1], 2026: [84, 88, 4], 2025: [36, 40, 4] },
    };
    const T = { 'Ustadha Hanan': { week: [8, 8, 0], month: [32, 32, 0], 2026: [352, 355, 3], 2025: [300, 304, 4] }, 'Ustadha Hadjer': { week: [9, 9, 0], month: [36, 35, 1], 2026: [390, 384, 6], 2025: [350, 347, 3] }, 'Ustadha Hafssa B': { week: [7, 7, 0], month: [28, 28, 0], 2026: [300, 299, 1], 2025: [120, 120, 0] }, 'Ustadha Safia': { week: [5, 5, 0], month: [20, 19, 1], 2026: [210, 205, 5], 2025: [0, 0, 0] } };
    const per = $('#per', root);
    const label = { week: 'this week', month: 'November', 2026: 'in 2026', 2025: 'in 2025' };
    const paint = () => {
      const k = per.value;
      const h = $('#att-h', root); if (h) h.textContent = `Attended · ${label[k]}`;
      $$('tbody tr', root).forEach(tr => {
        const name = txt($('b', tr));
        if (P[name]) { const [a, t, m] = P[name][k]; const pct = t ? Math.round(a / t * 100) : 0; tr.children[2].innerHTML = t ? `<span class="bar"><i style="width:${pct}%"></i></span>${a} / ${t}` : '<span class="small">Not enrolled</span>'; const tg = $('.tag', tr.children[3]); if (tg) { tg.textContent = m; tg.className = 'tag ' + (m >= 3 ? 'warn' : m ? 'mid' : 'ok'); } }
        if (T[name]) { const [s, t, m] = T[name][k]; tr.children[1].textContent = s; tr.children[2].textContent = t; const tg = $('.tag', tr.children[3]); if (tg) { tg.textContent = m; tg.className = 'tag ' + (m ? 'warn' : 'ok'); } }
      });
      const tm = Object.values(T).reduce((n, x) => n + x[k][2], 0);
      const tmEl = $('#t-missed', root); if (tmEl) tmEl.textContent = tm ? `${tm} class${tm === 1 ? '' : 'es'} missed ${label[k]} · follow up with the teacher` : `No classes missed ${label[k]}`;
    };
    per?.addEventListener('change', paint); if (per) paint();
    const d = db.get();
    const names = Object.keys(d.attendance);
    if (names.length) {
      const c = Object.values(d.attendance); const p = c.filter(v => v === 'p').length, l = c.filter(v => v === 'l').length, a = c.filter(v => v === 'a').length;
      const card = $('.card', root);
      card?.insertAdjacentHTML('afterend', `<div class="card" style="display:flex;flex-direction:column;gap:6px;border:2px solid #8A6F4D"><b>Latest class · Arabic Beginners with Ustadha Hanan</b><span class="small">${p} present · ${l} late · ${a} absent${a ? ' (' + esc(names.filter(n => d.attendance[n] === 'a').join(', ')) + ')' : ''}${d.teacherStarted ? ' · teacher started on time' : ''}</span></div>`);
    }
    on(byText(root, 'Export CSV'), () => {
      const rows = $$('table', root).flatMap(t => $$('tr', t).map(r => $$('th,td', r).map(c => `"${txt(c).replace(/"/g, '""')}"`).join(',')));
      download('sou-attendance-november.csv', rows.join('\n'), 'text/csv'); toast('Attendance exported');
    });
  },

  'Support-Reports'(root) {
    const list = $('.sent', root)?.parentElement;
    const add = (r, status) => { const el = $('.sent', root).cloneNode(true); el.querySelector('b').textContent = r.title; el.querySelector('.small').textContent = `${r.to} · ${r.sent}`; const t = $('.tag', el); t.textContent = status; t.style.cssText = status === 'Sent' ? 'background:#EEF5EF;color:#2F6B3D' : ''; list.querySelector('h2').after(el); };
    db.get().reports.forEach(r => add(r, 'Sent'));
    // messages and announcements are written like an email: title, message, images and links
    const imgs = []; const links = [];
    const isReport = () => txt($('[role="radiogroup"] .on', root)).startsWith('Progress');
    const sendBtn = byText(root, 'Send report')[0] || byText(root, 'Send message')[0];
    const preview = () => {
      const pv = $('#m-prev', root); if (!pv) return;
      const title = $('#m-title', root).value.trim() || 'Your title'; const body = $('#r3', root).value.trim() || 'Your message';
      pv.innerHTML = `<div style="padding:12px 16px;background:#FBF1E2;font-size:13px;color:#5C554D"><b style="color:#2B2B2B">SOU Support</b> &lt;support@studentsoftheummah.com&gt; · to ${esc(selText($('#r1', root)).replace(/^One student: /, ''))}</div><div style="padding:16px;display:flex;flex-direction:column;gap:10px"><b style="font:800 20px/1.2 'Baloo Chettan 2',sans-serif">${esc(title)}</b><div style="font-size:14px;line-height:1.6;white-space:pre-line">${esc(body)}</div>${imgs.length ? `<div style="display:flex;flex-wrap:wrap;gap:8px">${imgs.map(i => `<img src="${i.url}" alt="${esc(i.name)}" style="max-width:200px;max-height:140px;border-radius:10px;border:1px solid #E4CFAE">`).join('')}</div>` : ''}${links.length ? `<div style="display:flex;flex-direction:column;gap:4px">${links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="font-weight:700">${esc(l.text)} →</a>`).join('')}</div>` : ''}</div>`;
    };
    const drawImgs = () => { $('#m-imgs', root).innerHTML = imgs.map((i, k) => `<span class="mimg"><img src="${i.url}" alt="${esc(i.name)}"><button type="button" data-k="${k}" data-wired="1" aria-label="Remove ${esc(i.name)}">×</button></span>`).join(''); $$('#m-imgs button', root).forEach(b => b.addEventListener('click', () => { imgs.splice(+b.dataset.k, 1); drawImgs(); preview(); })); };
    const drawLinks = () => { $('#m-links', root).innerHTML = links.map((l, k) => `<span class="mlink"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.text)}</a><button type="button" data-k="${k}" data-wired="1">Remove</button></span>`).join(''); $$('#m-links button', root).forEach(b => b.addEventListener('click', () => { links.splice(+b.dataset.k, 1); drawLinks(); preview(); })); };
    const mode = () => {
      const r = isReport();
      $('#rep-part', root).hidden = !r; $('#m-head', root).hidden = r; $('#m-extra', root).hidden = r;
      $('#r2', root).closest('label').hidden = !r;
      const lab = $('label[for="r3"]', root); if (lab?.firstChild) lab.firstChild.textContent = r ? 'Message from SOU (optional)' : 'Message';
      if (sendBtn) sendBtn.textContent = r ? 'Send report' : 'Send message';
      preview();
    };
    $$('[role="radiogroup"] button', root).forEach(b => { b.dataset.custom = '1'; b.addEventListener('click', () => setTimeout(mode)); });
    ['#m-title', '#r3', '#r1'].forEach(id => $(id, root)?.addEventListener('input', preview));
    on($('#m-addimg', root), async () => { const f = await pickFile('image/*'); if (!f) return; if (f.size > 10 * 1024 * 1024) { toast('Images must be under 10 MB', 'err'); return; } imgs.push({ name: f.name, url: URL.createObjectURL(f) }); drawImgs(); preview(); });
    on($('#m-addlink', root), () => {
      const text = $('#m-ltext', root).value.trim(); let url = $('#m-lurl', root).value.trim();
      if (!url) { toast('Add the link address', 'err'); $('#m-lurl', root).focus(); return; }
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      links.push({ text: text || url, url }); $('#m-ltext', root).value = ''; $('#m-lurl', root).value = ''; drawLinks(); preview();
    });
    const build = () => {
      const report = isReport();
      const to = selText($('#r1', root)); const period = selText($('#r2', root));
      return { kind: report ? 'Progress report' : 'Message', title: report ? period : ($('#m-title', root).value.trim() || 'Message from SOU'), to: to.replace(/^One student: /, ''), msg: $('#r3', root).value.trim(), images: report ? [] : imgs.map(i => i.name), links: report ? [] : links.slice(), sent: nowLabel() };
    };
    if (sendBtn) { sendBtn.dataset.wired = '1'; sendBtn.addEventListener('click', () => {
      const r = build();
      if (r.kind === 'Message' && (!$('#m-title', root).value.trim() || !r.msg)) { toast('A message needs a title and some text', 'err'); ($('#m-title', root).value.trim() ? $('#r3', root) : $('#m-title', root)).focus(); return; }
      db.update(x => x.reports.unshift(r)); db.notify('student', r.kind === 'Message' ? r.title : `Your ${r.title} report is ready`, r.kind === 'Message' ? 'New message from SOU Support' : 'Sent by SOU Support'); add(r, 'Sent');
      toast(`${r.kind === 'Message' ? `"${r.title}"` : 'Report'} sent to ${r.to}`);
    }); }
    mode();
    on(byText(root, 'Schedule for'), () => { const r = build(); add({ ...r, sent: 'scheduled 1 Dec' }, 'Scheduled'); toast('Scheduled for 1 December'); });
  },

  'Support-Create-Login'(root) {
    const roles = $$('.role', root);
    roles.forEach(r => on(r, () => roles.forEach(x => { x.classList.toggle('on', x === r); x.setAttribute('aria-checked', x === r); })));
    $$('input', root).forEach(i => { if (i.id && /^a[1-3]$/.test(i.id)) i.value = ''; });
    on(byText(root, 'Create & send invite'), () => {
      const name = $('#a1', root).value.trim(), email = $('#a2', root).value.trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) { toast('Enter a full name and a valid email', 'err'); (!name ? $('#a1', root) : $('#a2', root)).focus(); return; }
      const role = txt($('.role.on b', root)) || 'Student';
      db.update(x => x.users.push({ name, email, role, status: 'Invited', by: 'Light admin' }));
      db.notify('super', `New ${role.toLowerCase()} login created`, `${name} · by Maryam (Support)`);
      toast(`Invite sent to ${email} · link valid for 72 hours`);
      $('#a1', root).value = ''; $('#a2', root).value = ''; $('#a3', root).value = '';
    });
  },

  /* ---------- super admin ---------- */
  'Admin-Dashboard'(root) {
    byText(root, 'Resend invite').forEach(b => on(b, () => { const n = txt($('b', b.closest('.row'))); b.textContent = 'Sent'; b.disabled = true; toast(`New 72-hour invite sent to ${n}`); }));
  },

  'Admin-Approvals'(root) {
    const d = db.get();
    $$('.req', root).forEach(el => {
      const n = txt($('b', el)); if (d.approvals[n] === 'declined') { const t = $('.tag', el); t.textContent = 'Declined'; t.className = 'tag warn'; }
      on(el, () => { $$('.req', root).forEach(x => x.classList.toggle('sel', x === el)); if (n !== 'Fatima Noor') toast(`${n}'s request opens here once real data is connected`); });
    });
    on(byText(root, 'Ask for more info'), () => { db.update(x => { x.approvals['Fatima Noor'] = 'info'; }); toast('Email sent to Fatima Noor asking for more information'); });
    on(byText(root, 'Decline'), () => { if (!confirm('Decline Fatima Noor\'s enrolment? She will be emailed.')) return; db.update(x => { x.approvals['Fatima Noor'] = 'declined'; }); const t = $('.req.sel .tag', root); if (t) { t.textContent = 'Declined'; t.className = 'tag warn'; } toast('Enrolment declined · Fatima has been emailed'); });
    const approve = byText(root, 'Approve & send invite')[0];
    approve?.addEventListener('click', () => { db.update(x => { if (!x.users.some(u => u.name === 'Fatima Noor')) x.users.push({ name: 'Fatima Noor', email: 'fatima.n@example.com', role: 'Student', status: 'Invited', by: 'Super admin' }); }); });
  },

  'Admin-Users'(root, ctx) {
    const d = db.get();
    const body = $('tbody', root);
    const tpl = $('tr', body);
    d.users.forEach(u => { const tr = tpl.cloneNode(true); const c = $$('td', tr); c[0].innerHTML = `<b>${esc(u.name)}</b><br><span class="small">${esc(u.email)}</span>`; c[1].textContent = u.role; c[2].innerHTML = `<span class="tag mid">${esc(u.status)}</span>`; c[3].textContent = `Created by ${u.by}`; c[4].textContent = 'Never'; c[5].innerHTML = '<button class="act" type="button">Resend invite</button><button class="act" type="button">More</button>'; body.insertBefore(tr, tpl); });
    // apply saved changes
    $$('tr', body).forEach(tr => { const name = txt($('b', tr)); const ch = d.userChanges[name]; if (!ch) return; if (ch.deleted) tr.remove(); if (ch.status) { const t = $('.tag', tr.children[2]); t.textContent = ch.status; t.className = 'tag ' + (ch.status === 'Suspended' ? 'warn' : 'ok'); } });
    const save = (name, patch) => db.update(x => { x.userChanges[name] = { ...(x.userChanges[name] || {}), ...patch }; });
    const menu = $('[role="menu"]', root);
    let row = null;
    if (menu) {
      menu.hidden = true; menu.style.position = 'fixed'; menu.style.zIndex = '60';
      const susp = document.createElement('button'); susp.type = 'button'; susp.setAttribute('role', 'menuitem'); menu.insertBefore(susp, menu.lastElementChild);
      menu.dataset.wired = '1';
      document.addEventListener('click', (e) => { if (!menu.contains(e.target) && !e.target.closest('.act')) menu.hidden = true; });
      $$('button', menu).forEach(b => b.dataset.wired = '1');
      menu.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || !row) return; const name = txt($('b', row)); const label = txt(b); menu.hidden = true;
        if (label.startsWith('Edit')) editRow(row);
        else if (label.startsWith('Change role')) { const r = prompt(`New role for ${name} (Student, Teacher, Light admin, Super admin):`, txt(row.children[1])); if (r) { row.children[1].textContent = r; save(name, { role: r }); toast(`${name} is now ${r}`); } }
        else if (label.startsWith('Move')) { const t = prompt(`Move ${name} to which teacher?`, 'Ustadha Safia'); if (t) { row.children[3].textContent = `${t} · moved`; toast(`${name} moved to ${t} · both have been notified`); } }
        else if (label.startsWith('Reset')) toast(`Password reset link emailed to ${txt($('.small', row))}`);
        else if (label.startsWith('Open')) ctx.go(ctx.linkTo('Support-View-As'));
        else if (label.startsWith('Suspend') || label.startsWith('Reactivate')) toggleStatus(row);
        else if (label.startsWith('Delete')) { const typed = prompt(`This permanently deletes ${name}'s account and data.\nType their name to confirm:`); if (typed === name) { save(name, { deleted: true }); row.remove(); toast(`${name} deleted`); } else if (typed !== null) toast('The name did not match · nothing was deleted', 'err'); }
      });
    }
    const toggleStatus = (tr) => { const name = txt($('b', tr)); const t = $('.tag', tr.children[2]); const suspended = /suspended/i.test(txt(t)); const s = suspended ? 'Active' : 'Suspended'; t.textContent = s; t.className = 'tag ' + (suspended ? 'ok' : 'warn'); save(name, { status: s }); toast(suspended ? `${name} reactivated` : `${name} suspended · data kept`); wireRow(tr); };
    const editRow = (tr) => { const name = txt($('b', tr)); const n = prompt('Full name:', name); if (n && n !== name) { $('b', tr).textContent = n; save(name, { name: n }); toast('Details saved'); } };
    const wireRow = (tr) => {
      $$('.act', tr).forEach(b => {
        const nb = b.cloneNode(true); b.replaceWith(nb); nb.dataset.wired = '1';
        const l = txt(nb);
        if (/suspended/i.test(txt(tr.children[2])) && l === 'Reactivate') nb.textContent = 'Reactivate';
        else if (l === 'Reactivate') nb.textContent = 'Edit';
        nb.addEventListener('click', (e) => {
          const lab = txt(nb);
          if (lab === 'More') { row = tr; const susp = menu.children[menu.children.length - 2]; susp.textContent = /suspended/i.test(txt(tr.children[2])) ? 'Reactivate account' : 'Suspend account'; const r = nb.getBoundingClientRect(); menu.style.top = Math.min(r.bottom + 6, innerHeight - 330) + 'px'; menu.style.left = Math.max(8, Math.min(r.right - 240, innerWidth - 248)) + 'px'; menu.style.right = 'auto'; menu.hidden = false; }
          else if (lab === 'Edit') editRow(tr);
          else if (lab === 'Reactivate') toggleStatus(tr);
          else if (lab === 'Resend invite') { nb.textContent = 'Sent'; toast(`New invite sent to ${txt($('.small', tr))}`); }
        });
      });
    };
    $$('tr', body).forEach(wireRow);
  },

  'Admin-Website'(root) { websiteEditor(root); },

  'Admin-Add-Student'(root) {
    const rows = $$('.srow', root);
    const sync = () => rows.forEach(r => { const on = $('input', r).checked; $$('select', r).forEach(s => { s.disabled = !on; }); });
    rows.forEach(r => $('input', r).addEventListener('change', sync)); sync();
    $('#as-form', root).addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#as-name', root).value.trim(), email = $('#as-email', root).value.trim();
      if (!name) { toast('Enter the student\'s full name', 'err'); $('#as-name', root).focus(); return; }
      if (!/^\S+@\S+\.\S+$/.test(email)) { toast('Enter a valid email', 'err'); $('#as-email', root).focus(); return; }
      const lessons = rows.filter(r => $('input', r).checked).map(r => { const [lv, t] = $$('select', r); return { subject: $('input', r).value, level: lv.value, teacher: t.value }; });
      if (!lessons.length) { toast('Tick at least one lesson', 'err'); return; }
      const paid = !/not paid/i.test(selText($('#as-pay', root)));
      db.update(x => { x.users.push({ name, email, role: 'Student', package: selText($('#as-pack', root)), lessons, status: paid ? 'Invited' : 'Waiting for payment', by: 'Super admin' }); (x.log = x.log || []).push({ text: `Student added: ${name} (${lessons.map(l => `${l.subject} ${l.level}`).join(', ')})`, type: 'Accounts', at: nowLabel() }); });
      db.notify('support', 'New student needs class times', `${name} · ${lessons.map(l => `${l.subject} with ${l.teacher}`).join(', ')}`);
      lessons.forEach(l => db.notify('teacher', `New ${l.level.toLowerCase()} student`, `${name} · ${l.subject}`));
      const done = $('#as-done', root); done.hidden = false;
      done.innerHTML = `<b>${esc(name)} has been added.</b><br>${paid ? `An invite was sent to ${esc(email)}.` : 'They wait in Approvals until the payment is confirmed.'} Lessons: ${lessons.map(l => `${esc(l.subject)} (${esc(l.level)}, ${esc(l.teacher)})`).join(', ')}. SOU Support has been asked to set the class times.`;
      toast(`${name} added`); $('#as-name', root).value = ''; $('#as-email', root).value = '';
    });
  },

  'Admin-Create-Staff'(root) {
    const send = byText(root, 'Create & send invite')[0];
    send?.addEventListener('click', (e) => {
      const name = $('#sn', root).value.trim(), email = $('#sm', root).value.trim();
      if (!name || !/^\S+@\S+\.\S+$/.test(email)) { e.stopImmediatePropagation(); toast('Enter a full name and a valid work email', 'err'); return; }
      const role = txt($('[role="radio"][aria-checked="true"] b', root)) || 'Teacher';
      const subjects = $$('#sj input:checked', root).map(i => i.value);
      if ($('#sj', root) && !subjects.length) { e.stopImmediatePropagation(); toast('Choose at least one lesson this teacher will teach', 'err'); return; }
      db.update(x => x.users.push({ name, email, role, subjects, status: 'Invited', by: 'Super admin' }));
      if (subjects.length) setTimeout(() => toast(`Invite sent · ${name} will teach ${subjects.join(', ')}`), 50);
    }, true);
  },
};

/* ---------- shared pieces ---------- */
function chat(root, me) {
  const d = db.get();
  const first = $('.msg', root); if (!first) return;
  const box = first.parentElement;
  const input = $('#mm, #tm', root);
  const add = (m) => {
    const mine = m.from === me;
    const el = document.createElement('div'); el.className = 'msg ' + (mine ? 'me' : 'them');
    el.innerHTML = m.file ? `<b>File:</b> ${esc(m.file)}` : esc(m.text);
    const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = m.time + (mine ? ' · Sent' : ''); if (mine) meta.style.alignSelf = 'flex-end';
    box.append(el, meta); el.scrollIntoView({ block: 'nearest' });
  };
  d.messages.forEach(add);
  const send = (m) => { db.update(x => x.messages.push(m)); add(m); db.notify(me === 'student' ? 'teacher' : 'student', me === 'student' ? 'New message from Aisha Rahman' : 'New message from Ustadha Hanan', m.text || m.file); };
  const sendBtn = byText(root, 'Send', 'button')[0];
  const go = () => { const t = input.value.trim(); if (!t) { input.focus(); return; } send({ from: me, text: t, time: nowLabel() }); input.value = ''; input.focus(); };
  on(sendBtn, go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  on($('[aria-label^="Attach"]', root), async () => { const f = await pickFile('image/*,.pdf'); if (f) { send({ from: me, file: `${f.name} · ${Math.max(1, Math.round(f.size / 1024))} KB`, time: nowLabel() }); toast(`${f.name} sent`); } });
}

/* ======================= Super admin: edit the public website ======================= */
const SITE_KEY = 'sou-site-content';
const SITE_DEFAULT = {
  slides: [
    { title: 'Everything You Need to Learn,', hl: 'All in One Place.', body: 'From interactive student dashboards and video lessons to direct access to teachers, quizzes and exams — experience Islamic learning in one structured environment.', img: 'banner-platform.jpg' },
    { title: 'Learn With Confidence,', hl: 'Every Step of the Way.', body: 'With experienced and supportive teachers by your side, feel empowered to progress in your Islamic studies at your own pace.', img: 'banner-teacher.jpg' },
    { title: 'Study Islam From the Comfort of', hl: 'Your Home.', body: 'Flexible online learning designed to fit around your life, at a pace that works for you.', img: 'banner-study-home.jpg' },
    { title: 'Discover the beauty of', hl: 'the Arabic language.', body: 'Build your Arabic skills through structured lessons designed to develop your understanding, confidence and fluency.', img: 'lesson-arabic.jpg' },
  ],
  posts: [
    { cat: 'flyer', tag: 'Flyer', date: '10 Nov 2026', title: 'Winter term timetable is now live', img: 'post-flyer.jpg', alt: 'Ornate study hall with bookshelves' },
    { cat: 'class', tag: 'New class', date: '08 Nov 2026', title: 'Tajweed for Beginners: new evening cohort', img: 'post-class.jpg', alt: 'Open Qur’an with prayer beads' },
    { cat: 'blog', tag: 'Blog', date: '02 Nov 2026', title: '5 habits that help adult learners stay consistent', img: 'post-blog.jpg', alt: 'Laptop, notebook and pens' },
    { cat: 'blog', tag: 'Blog', date: '28 Oct 2026', title: 'Making the most of online Qur’an lessons', img: 'about-online.jpg', alt: 'Laptop ready for an online lesson' },
    { cat: 'class', tag: 'New class', date: '20 Oct 2026', title: 'Weekend Hifz circle for students', img: 'hero2.jpg', alt: 'Qur’an on a stand over a prayer rug' },
    { cat: 'flyer', tag: 'Offer', date: '14 Oct 2026', title: 'Bundle offer: 2 bonus lessons this term', img: 'hero1.jpg', alt: 'Bundle offer' },
  ],
  courses: [
    { subject: 'Arabic Language', t: 'Discover the beauty of the Arabic language', d: 'Build your Arabic skills through structured lessons designed to develop your understanding, confidence and fluency.', img: 'lesson-arabic.jpg' },
    { subject: 'Islamic Studies', t: 'Grow in knowledge, strengthen your Deen', d: 'Embark on a journey of learning that deepens your understanding of Islam, strengthens your faith and inspires you to become a better Muslim.', img: 'lesson-islamic.jpg' },
    { subject: 'Qur’an Reading & Tajweed', t: 'Build a lasting connection with the Qur’an', d: 'Strengthen your recitation, discover the beauty of its teachings and make the words of Allah a guiding light in your everyday life.', img: 'lesson-quran.jpg' },
    { subject: 'Islamic Crash Courses', t: 'Fastest way to gain knowledge in a short time', d: 'Choose what you want to perfect from our short courses.', img: 'lesson-crash.jpg' },
  ],
};
const CATS = [['blog', 'Blog'], ['class', 'New class'], ['flyer', 'Flyer'], ['flyer', 'Offer'], ['class', 'Event'], ['blog', 'News']];
// shrink a photo so it fits in the browser's storage (about 1400 px wide, JPEG)
const shrink = (file, max = 1400) => new Promise((res, rej) => {
  const img = new Image(); const url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, max / img.width); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.78)); };
  img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not an image')); };
  img.src = url;
});
function websiteEditor(root) {
  const box = $('#web', root); if (!box) return;
  const load = () => { try { const s = JSON.parse(localStorage.getItem(SITE_KEY) || 'null'); return s ? { ...JSON.parse(JSON.stringify(SITE_DEFAULT)), ...s } : JSON.parse(JSON.stringify(SITE_DEFAULT)); } catch (e) { return JSON.parse(JSON.stringify(SITE_DEFAULT)); } };
  let data = load(); let tab = 'slides'; let editing = null; let dirty = false;
  const src = (v) => (/^(data:|https?:|\/)/.test(v || '') ? v : '/assets/' + v);
  const mark = () => { dirty = true; const st = $('#web-state', box); if (st) st.textContent = 'Unpublished changes'; };
  const pickImg = async (cb) => { const f = await pickFile('image/*'); if (!f) return; if (f.size > 15 * 1024 * 1024) { toast('Choose a picture under 15 MB', 'err'); return; } try { cb(await shrink(f)); mark(); draw(); } catch (e) { toast('That file is not a picture', 'err'); } };
  const draw = () => {
    box.innerHTML = `
      <div class="wtabs" role="group" aria-label="Section"><button type="button" data-tab="slides" aria-pressed="${tab === 'slides'}">Home page slides</button><button type="button" data-tab="posts" aria-pressed="${tab === 'posts'}">Blog &amp; news</button><button type="button" data-tab="courses" aria-pressed="${tab === 'courses'}">Lesson pictures</button></div>
      <div id="web-body" style="display:flex;flex-direction:column;gap:16px"></div>
      <div class="wbar"><span id="web-state" style="font:700 14px/1.3 Nunito,sans-serif">${dirty ? 'Unpublished changes' : 'Everything is published'}</span><span style="display:flex;flex-wrap:wrap;gap:8px"><a class="btn" href="/" target="_blank" rel="noopener" data-wired="1">View website</a><button class="btn" type="button" id="web-reset" data-wired="1">Undo all changes</button><button class="btn p" type="button" id="web-pub" data-wired="1">Publish</button></span></div>`;
    $$('.wtabs button', box).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => { tab = b.dataset.tab; editing = null; draw(); }); });
    const body = $('#web-body', box);
    if (tab === 'slides' || tab === 'courses') {
      const list = data[tab];
      body.innerHTML = `<div class="wgrid">${list.map((x, i) => `<div class="wcard"><div class="pic"><img src="${esc(src(x.img))}" alt=""><button class="btn sm" type="button" data-pic="${i}" data-wired="1">Change picture</button></div><div class="bd">${tab === 'slides'
        ? `<b style="font:800 12px/1.2 Nunito,sans-serif;color:#6E583C;letter-spacing:.08em;text-transform:uppercase">Slide ${i + 1}</b><label class="fld">Title<input data-k="title" data-i="${i}" value="${esc(x.title)}"></label><label class="fld">Highlighted words (gold)<input data-k="hl" data-i="${i}" value="${esc(x.hl)}"></label><label class="fld">Text<textarea rows="3" data-k="body" data-i="${i}">${esc(x.body)}</textarea></label>`
        : `<b style="font:800 12px/1.2 Nunito,sans-serif;color:#6E583C;letter-spacing:.08em;text-transform:uppercase">${esc(x.subject)}</b><label class="fld">Title<input data-k="t" data-i="${i}" value="${esc(x.t)}"></label><label class="fld">Text<textarea rows="3" data-k="d" data-i="${i}">${esc(x.d)}</textarea></label>`}</div></div>`).join('')}</div>`;
      $$('[data-pic]', body).forEach(b => b.addEventListener('click', () => pickImg((url) => { list[+b.dataset.pic].img = url; })));
      $$('[data-k]', body).forEach(inp => inp.addEventListener('input', () => { list[+inp.dataset.i][inp.dataset.k] = inp.value; mark(); }));
    } else {
      const ed = editing === 'new' ? { cat: 'blog', tag: 'Blog', date: new Date(2026, 11, 3).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), title: '', img: 'post-blog.jpg', body: '', author: 'SOU Team', link: '' } : editing !== null ? { ...data.posts[editing] } : null;
      body.innerHTML = ed ? `
        <form class="card" id="post-form" style="display:flex;flex-direction:column;gap:12px">
          <h2 class="h2">${editing === 'new' ? 'New post' : 'Edit post'}</h2>
          <div class="wcard" style="max-width:420px"><div class="pic"><img id="pf-img" src="${esc(src(ed.img))}" alt=""><button class="btn sm" type="button" id="pf-pic" data-wired="1">Change picture</button></div></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
            <label class="fld">Type<select id="pf-tag">${CATS.map(([, t]) => `<option${t === ed.tag ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="fld">Date<input id="pf-date" value="${esc(ed.date)}"></label>
            <label class="fld">Written by<input id="pf-by" value="${esc(ed.author || 'SOU Team')}"></label>
          </div>
          <label class="fld">Title<input id="pf-title" value="${esc(ed.title)}" placeholder="e.g. Ramadan timetable is ready"></label>
          <label class="fld">Post <span class="small" style="font-weight:400">· leave an empty line between paragraphs</span><textarea id="pf-body" rows="8" placeholder="Write the post here…">${esc(ed.body || '')}</textarea></label>
          <label class="fld">Link (optional)<input id="pf-link" type="url" value="${esc(ed.link || '')}" placeholder="https://"></label>
          <div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn p" type="submit">${editing === 'new' ? 'Add post' : 'Save post'}</button><button class="btn" type="button" id="pf-cancel" data-wired="1">Cancel</button></div>
        </form>` : `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span class="small">${data.posts.length} posts · newest first on the website</span><button class="btn p" type="button" id="post-new" data-wired="1">+ New post</button></div>
        <div style="display:flex;flex-direction:column;gap:8px">${data.posts.map((x, i) => `<div class="wpost"><img src="${esc(src(x.img))}" alt=""><span class="tx"><b style="font-size:15px">${esc(x.title)}</b><span class="small">${esc(x.tag)} · ${esc(x.date)}</span></span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" type="button" data-up="${i}" data-wired="1" aria-label="Move up"${i ? '' : ' disabled'}>↑</button><button class="btn sm" type="button" data-edit="${i}" data-wired="1">Edit</button><button class="btn sm" type="button" data-del="${i}" data-wired="1">Delete</button></span></div>`).join('')}</div>`;
      if (ed) {
        let pic = ed.img;
        const keep = () => ({ ...ed, img: pic, tag: $('#pf-tag', body).value, cat: (CATS.find(c => c[1] === $('#pf-tag', body).value) || CATS[0])[0], date: $('#pf-date', body).value.trim(), author: $('#pf-by', body).value.trim(), title: $('#pf-title', body).value.trim(), body: $('#pf-body', body).value.trim(), link: $('#pf-link', body).value.trim() });
        $('#pf-pic', body).onclick = async () => { const f = await pickFile('image/*'); if (!f) return; try { pic = await shrink(f); $('#pf-img', body).src = pic; } catch (err) { toast('That file is not a picture', 'err'); } };
        on($('#pf-cancel', body), () => { editing = null; draw(); });
        $('#post-form', body).addEventListener('submit', (e) => {
          e.preventDefault(); const p = keep();
          if (!p.title) { toast('Give the post a title', 'err'); $('#pf-title', body).focus(); return; }
          if (p.link && !/^https?:\/\//i.test(p.link)) p.link = 'https://' + p.link;
          p.alt = p.title;
          if (editing === 'new') data.posts.unshift(p); else data.posts[editing] = p;
          editing = null; mark(); draw(); toast('Post saved · press Publish to put it on the website');
        });
      } else {
        on($('#post-new', body), () => { editing = 'new'; draw(); });
        $$('[data-edit]', body).forEach(b => b.addEventListener('click', () => { editing = +b.dataset.edit; draw(); }));
        $$('[data-up]', body).forEach(b => b.addEventListener('click', () => { const i = +b.dataset.up; [data.posts[i - 1], data.posts[i]] = [data.posts[i], data.posts[i - 1]]; mark(); draw(); }));
        $$('[data-del]', body).forEach(b => b.addEventListener('click', () => { const i = +b.dataset.del; if (!confirm(`Delete "${data.posts[i].title}"?`)) return; data.posts.splice(i, 1); mark(); draw(); }));
      }
    }
    on($('#web-pub', box), () => {
      try { localStorage.setItem(SITE_KEY, JSON.stringify(data)); } catch (e) { toast('Too many large pictures for this demo browser. Use smaller pictures.', 'err'); return; }
      dirty = false; $('#web-state', box).textContent = 'Everything is published';
      db.update(x => { (x.log = x.log || []).push({ text: 'Website content published', type: 'Courses', at: nowLabel() }); });
      toast('Published · open the website to see the changes');
    });
    on($('#web-reset', box), () => { if (!confirm('Put the website back to its original pictures and words?')) return; try { localStorage.removeItem(SITE_KEY); } catch (e) { /* ignore */ } data = load(); dirty = false; draw(); toast('The website is back to its original content'); });
  };
  draw();
}

/* ======================= library: lessons with three sections, and crash courses ======================= */
const SECTIONS = ['Beginner', 'Intermediate', 'Advanced'];
const LIB_SEED = [
  { kind: 'lesson', subject: 'Arabic', lesson: 'Module 2 · Lesson 3 · Joining the letters', section: 'Beginner', type: 'PDF', title: 'Joining letters worksheet', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'lesson', subject: 'Arabic', lesson: 'Module 2 · Lesson 3 · Joining the letters', section: 'Beginner', type: 'Video', title: 'Joining ب ت ث slowly', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'lesson', subject: 'Arabic', lesson: 'Module 2 · Lesson 3 · Joining the letters', section: 'Intermediate', type: 'PDF', title: 'Joining practice: short words', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'lesson', subject: 'Arabic', lesson: 'Module 2 · Lesson 3 · Joining the letters', section: 'Advanced', type: 'Video', title: 'Reading joined words fast', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'lesson', subject: 'Arabic', lesson: 'Module 2 · Lesson 4 · Letters that never join forward', section: 'Beginner', type: 'PDF', title: 'The six letters chart', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'lesson', subject: "Qur'an", lesson: 'Tajweed · Lesson 11 · Noon Sakinah', section: 'Beginner', type: 'PDF', title: 'Noon Sakinah worksheet', by: 'Ustadha Hadjer', status: 'Live' },
  { kind: 'lesson', subject: "Qur'an", lesson: 'Tajweed · Lesson 11 · Noon Sakinah', section: 'Intermediate', type: 'Video', title: 'Ikhfa examples', by: 'Ustadha Hadjer', status: 'Live' },
  { kind: 'lesson', subject: "Qur'an", lesson: 'Tajweed · Lesson 11 · Noon Sakinah', section: 'Advanced', type: 'Video', title: 'Surah al-Mulk practice', by: 'Ustadha Hadjer', status: 'Live' },
  { kind: 'crash', title: 'Fiqh of prayer', lessons: 15, price: '£300', by: 'Ustadha Hafssa B', status: 'Live' },
  { kind: 'crash', title: 'Arabic reading & writing', lessons: 15, price: '£300', by: 'Ustadha Hanan', status: 'Live' },
  { kind: 'crash', title: "Juz 'Amma course", lessons: 15, price: '£300', by: 'Ustadha Hadjer', status: 'Live' },
];
const LESSONS_BY_SUBJECT = {
  Arabic: ['Module 2 · Lesson 3 · Joining the letters', 'Module 2 · Lesson 4 · Letters that never join forward', 'Module 3 · Lesson 1 · Short vowels'],
  "Qur'an": ['Tajweed · Lesson 11 · Noon Sakinah', 'Tajweed · Lesson 12 · Meem Sakinah'],
  'Islamic Studies': ['Aqeedah · Lesson 1 · Tawheed', 'Fiqh · Lesson 1 · Wudu'],
};
function libraryManager(root) {
  const box = $('#libm', root); if (!box) return;
  const mode = box.dataset.mode; const me = 'Ustadha Hanan';
  const ICON = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const EDIT = ICON('M4 20h4L19 9l-4-4L4 16zM14 6l4 4'), DEL = ICON('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3');
  const items = () => { const d = db.get(); if (!d.libItems) { d.libItems = LIB_SEED.map((x, i) => ({ id: i + 1, ...x })); db.save(); } return d.libItems.map(it => ({ ...it, status: it.status === 'Live' ? 'Live' : d.reviewed[it.title] === 'approved' ? 'Live' : d.reviewed[it.title] === 'changes' ? 'Changes asked' : it.status })); };
  const mine = (it) => mode === 'super' || it.by === me;
  let tab = 'lessons'; let subject = mode === 'teacher' ? 'Arabic' : 'All'; let editing = null;
  const tag = (st) => `<span class="tg ${st === 'Live' ? 'live' : st === 'Changes asked' ? 'ch' : 'wait'}">${esc(st)}</span>`;
  const draw = () => {
    const all = items();
    const subjects = mode === 'teacher' ? ['Arabic'] : ['All', ...Object.keys(LESSONS_BY_SUBJECT)];
    const ed = editing ? all.find(x => x.id === editing) : null;
    const isCrash = ed ? ed.kind === 'crash' : tab === 'crash';
    box.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center">
        <div class="lm-tabs" role="group" aria-label="Show"><button type="button" data-tab="lessons" aria-pressed="${tab === 'lessons'}">Lessons</button><button type="button" data-tab="crash" aria-pressed="${tab === 'crash'}">Crash courses</button></div>
        ${tab === 'lessons' && subjects.length > 1 ? `<label class="lm-f" style="flex-direction:row;align-items:center;gap:8px">Subject<select id="lm-subj" style="min-width:180px">${subjects.map(s => `<option${s === subject ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}
      </div>
      <form class="card" id="lm-form" style="display:flex;flex-direction:column;gap:12px">
        <h2 class="h2" style="font-size:18px">${ed ? 'Edit item' : isCrash ? 'Add a crash course' : 'Add to a lesson'}</h2>
        <div class="lm-form">
          ${isCrash ? `
            <label class="lm-f wide">Title<input id="lm-title" required value="${esc(ed?.title || '')}" placeholder="e.g. Seerah in 10 lessons"></label>
            <label class="lm-f">Teacher<input id="lm-by" value="${esc(ed?.by || me)}"${mode === 'teacher' ? ' readonly' : ''}></label>
            <label class="lm-f">Lessons<input id="lm-lessons" type="number" min="1" value="${esc(ed?.lessons || 10)}"></label>
            <label class="lm-f">Price<input id="lm-price" value="${esc(ed?.price || '£300')}"></label>
            <span class="small" style="align-self:center">Crash courses have no sections.</span>` : `
            <label class="lm-f">Subject<select id="lm-subject">${Object.keys(LESSONS_BY_SUBJECT).filter(s => mode === 'super' || s === 'Arabic').map(s => `<option${s === (ed?.subject || (subject !== 'All' ? subject : 'Arabic')) ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
            <label class="lm-f wide">Lesson<select id="lm-lesson"></select></label>
            <label class="lm-f">Section<select id="lm-section">${SECTIONS.map(s => `<option${s === ed?.section ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
            <label class="lm-f">Type<select id="lm-type">${['PDF', 'Video', 'Worksheet', 'Audio'].map(s => `<option${s === ed?.type ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
            <label class="lm-f">Title<input id="lm-title" required value="${esc(ed?.title || '')}" placeholder="e.g. Joining practice sheet"></label>`}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
          ${ed ? '' : '<button class="btn" type="button" id="lm-file">Choose file</button><span class="small" id="lm-fname">No file chosen</span>'}
          <span style="flex:1"></span>
          ${ed ? '<button class="btn" type="button" id="lm-cancel">Cancel</button>' : ''}
          <button class="btn p" type="submit">${ed ? 'Save changes' : mode === 'teacher' ? 'Send for approval' : 'Add to library'}</button>
        </div>
      </form>
      <div id="lm-list" style="display:flex;flex-direction:column;gap:14px"></div>`;
    // lesson choices follow the subject
    const subjSel = $('#lm-subject', box), lesSel = $('#lm-lesson', box);
    const fillLessons = () => { if (!lesSel) return; lesSel.innerHTML = LESSONS_BY_SUBJECT[subjSel.value].map(l => `<option${l === ed?.lesson ? ' selected' : ''}>${esc(l)}</option>`).join(''); };
    subjSel?.addEventListener('change', fillLessons); fillLessons();
    $$('.lm-tabs button', box).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => { tab = b.dataset.tab; editing = null; draw(); }); });
    $('#lm-subj', box)?.addEventListener('change', (e) => { subject = e.target.value; draw(); });
    let file = null;
    const fileBtn = $('#lm-file', box); if (fileBtn) { fileBtn.dataset.wired = '1'; fileBtn.addEventListener('click', async () => { const f = await pickFile(isCrash ? 'image/*,.pdf' : '.pdf,video/*,audio/*'); if (f) { file = f; $('#lm-fname', box).textContent = f.name; } }); }
    const cancel = $('#lm-cancel', box); if (cancel) { cancel.dataset.wired = '1'; cancel.addEventListener('click', () => { editing = null; draw(); }); }
    $('#lm-form', box).addEventListener('submit', (e) => {
      e.preventDefault();
      const title = $('#lm-title', box).value.trim(); if (!title) { toast('Give the item a title', 'err'); $('#lm-title', box).focus(); return; }
      const data = isCrash
        ? { kind: 'crash', title, by: $('#lm-by', box).value.trim() || me, lessons: +$('#lm-lessons', box).value || 10, price: $('#lm-price', box).value.trim() || '£300' }
        : { kind: 'lesson', subject: subjSel.value, lesson: lesSel.value, section: $('#lm-section', box).value, type: $('#lm-type', box).value, title };
      if (ed) {
        db.update(x => { const it = x.libItems.find(i => i.id === ed.id); Object.assign(it, data); (x.log = x.log || []).push({ text: `Library item edited: ${title}`, type: 'Courses', at: nowLabel() }); });
        editing = null; toast('Changes saved'); draw(); return;
      }
      const status = mode === 'teacher' ? 'Waiting for approval' : 'Live';
      db.update(x => {
        const id = Math.max(0, ...x.libItems.map(i => i.id)) + 1;
        x.libItems.push({ id, by: me, ...data, file: file?.name || '', status });
        if (mode === 'teacher') { x.pending.push({ title, kind: isCrash ? 'Crash course' : `Library ${data.type}`, by: me }); }
        else (x.log = x.log || []).push({ text: `Added to the library: ${title}`, type: 'Courses', at: nowLabel() });
      });
      if (mode === 'teacher') { db.notify('support', isCrash ? 'Crash course waiting for approval' : 'Library item waiting for approval', `${title} · ${me}`); toast('Sent to SOU · it goes live once a Light admin approves it'); }
      else toast(`${title} added to the library`);
      tab = isCrash ? 'crash' : 'lessons'; draw();
    });
    // list
    const list = $('#lm-list', box);
    const acts = (it) => (mine(it) ? `<span class="lm-acts"><button type="button" data-edit="${it.id}" aria-label="Edit ${esc(it.title)}" title="Edit">${EDIT}</button><button type="button" data-del="${it.id}" aria-label="Delete ${esc(it.title)}" title="Delete">${DEL}</button></span>` : '');
    if (tab === 'crash') {
      const cc = all.filter(x => x.kind === 'crash');
      list.innerHTML = `<div class="lm-crash">${cc.map(it => `<div class="lm-cc"><div style="display:flex;justify-content:space-between;gap:8px">${tag(it.status)}${acts(it)}</div><b style="font-size:16px">${esc(it.title)}</b><span class="small">${esc(it.lessons)} lessons · ${esc(it.by)}</span><b style="font:800 20px/1 'Baloo Chettan 2',sans-serif">${esc(it.price)}</b></div>`).join('') || '<span class="lm-empty">No crash courses yet.</span>'}</div>`;
    } else {
      const subs = mode === 'teacher' ? ['Arabic'] : subject === 'All' ? Object.keys(LESSONS_BY_SUBJECT) : [subject];
      list.innerHTML = subs.map(sub => {
        const lessons = LESSONS_BY_SUBJECT[sub];
        return `<h3 style="margin:4px 0 -4px;font:800 16px/1.2 'Baloo Chettan 2',sans-serif">${esc(sub)}</h3>` + lessons.map(les => {
          const inLes = all.filter(x => x.kind === 'lesson' && x.subject === sub && x.lesson === les);
          return `<section class="lm-lesson"><header><b style="font-size:15px">${esc(les)}</b><span class="small">${inLes.length} item${inLes.length === 1 ? '' : 's'}</span></header><div class="lm-secs">${SECTIONS.map(sec => {
            const its = inLes.filter(x => x.section === sec);
            return `<div class="lm-sec"><h4>${sec}</h4>${its.map(it => `<div class="lm-item"><span class="tx"><b>${esc(it.title)}</b><span class="small">${esc(it.type)} · ${esc(it.by)}</span> ${it.status === 'Live' ? '' : tag(it.status)}</span>${acts(it)}</div>`).join('') || '<span class="lm-empty">Nothing yet</span>'}</div>`;
          }).join('')}</div></section>`;
        }).join('');
      }).join('');
    }
    $$('[data-edit]', list).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => { editing = +b.dataset.edit; draw(); $('#lm-title', box)?.focus(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
    $$('[data-del]', list).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => {
      const it = all.find(x => x.id === +b.dataset.del); if (!it || !confirm(`Delete "${it.title}" from the library?`)) return;
      db.update(x => { x.libItems = x.libItems.filter(i => i.id !== it.id); (x.log = x.log || []).push({ text: `Library item deleted: ${it.title}`, type: 'Courses', at: nowLabel() }); });
      toast(`"${it.title}" deleted`); draw();
    }); });
  };
  draw();
}

/* ======================= teacher: Google-Forms-style builder ======================= */
const LEVELS = {
  Beginner: [['Aisha Rahman', 'done', '3/4', '14 min', 'Today'], ['Zainab Khan', 'none', '–', '–', '9 days ago'], ['Ibrahim Musa', 'open', '–', '6 min', 'Yesterday'], ['Omar Bello', 'done', '4/4', '11 min', 'Today']],
  Intermediate: [['Yusuf Ali', 'done', '2/4', '18 min', 'Yesterday'], ['Layla Said', 'open', '–', '4 min', 'Today'], ['Hamza Idris', 'none', '–', '–', '3 days ago']],
  Advanced: [['Maryam Kareem', 'done', '4/4', '9 min', 'Today'], ['Sumayyah Hussain', 'done', '4/4', '12 min', 'Yesterday']],
};
const QTYPES = [
  ['short', 'Short answer'], ['paragraph', 'Paragraph'], ['mc', 'Multiple choice'], ['checkbox', 'Checkboxes'],
  ['dropdown', 'Dropdown'], ['grid', 'Checkbox grid'], ['upload', 'File upload'], ['arabic', 'Arabic writing · photo upload'],
];
const SEED_QUESTIONS = [
  { type: 'mc', title: 'Which letter never joins to the letter after it?', options: ['ب', 'د', 'ت', 'ن'], correct: [1], required: true },
  { type: 'checkbox', title: 'Which of these letters have dots?', options: ['ب', 'ح', 'ث', 'ر'], correct: [0, 2], required: true },
  { type: 'grid', title: 'Tick the shape each letter takes at the start of a word', rows: ['ب', 'ت'], cols: ['Joins', 'Does not join'], required: false },
  { type: 'arabic', title: 'Write the word Allah.', hint: 'Write it on paper, take a picture of the word you have written and upload it.', required: true },
];
function formBuilder(root) {
  const fb = $('#fb', root); if (!fb) return;
  const ICON = (d, w = 20) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = { copy: ICON('M9 9h11v11H9zM5 15H4V4h11v1'), del: ICON('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'), x: ICON('M6 6l12 12M18 6L6 18', 18), ok: ICON('M5 12l5 5 9-10', 18), up: ICON('M12 16V4M7 9l5-5 5 5M5 20h14', 18) };
  let qs = (db.get().builder || SEED_QUESTIONS).map(q => JSON.parse(JSON.stringify(q)));
  let active = 0; let size = 'large';
  const save = () => { db.update(x => { x.builder = qs; }); };
  const typeName = (t) => (QTYPES.find(q => q[0] === t) || [, t])[1];
  const count = () => { const c = $('#fb-count', root); const auto = qs.filter(q => ['mc', 'checkbox', 'dropdown'].includes(q.type)).length; if (c) c.textContent = `${qs.length} question${qs.length === 1 ? '' : 's'} · ${auto} marked automatically`; };
  const draw = () => {
    fb.className = 'fb size-' + size; fb.innerHTML = '';
    qs.forEach((q, i) => fb.appendChild(size === 'large' || size === 'medium' ? card(q, i) : summary(q, i)));
    count();
  };
  const summary = (q, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fsum'; b.dataset.wired = '1';
    b.innerHTML = `<span class="n">${i + 1}</span><span class="t">${esc(q.title || 'Untitled question')}</span><span class="k">${esc(typeName(q.type))}${q.required ? ' · required' : ''}</span>`;
    b.addEventListener('click', () => { active = i; setSize('large'); });
    return b;
  };
  const card = (q, i) => {
    const el = document.createElement('div'); el.className = 'fq' + (i === active ? ' on' : '');
    el.addEventListener('focusin', () => { if (active !== i) { active = i; $$('.fq', fb).forEach((c, k) => c.classList.toggle('on', k === i)); } });
    const top = document.createElement('div'); top.className = 'fq-top';
    top.innerHTML = `<input class="fq-title" aria-label="Question ${i + 1}" placeholder="Question" value="${esc(q.title || '')}"><select class="fq-type" aria-label="Question type">${QTYPES.map(([v, l]) => `<option value="${v}"${v === q.type ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    $('.fq-title', top).addEventListener('input', (e) => { q.title = e.target.value; save(); });
    $('.fq-type', top).addEventListener('change', (e) => {
      q.type = e.target.value;
      if (['mc', 'checkbox', 'dropdown'].includes(q.type) && !q.options) { q.options = ['Option 1']; q.correct = []; }
      if (q.type === 'grid' && !q.rows) { q.rows = ['Row 1']; q.cols = ['Column 1', 'Column 2']; }
      if (q.type === 'arabic' && !q.hint) q.hint = 'Write it on paper, take a picture of what you wrote and upload it.';
      save(); draw();
    });
    el.appendChild(top);
    el.appendChild(body(q));
    const foot = document.createElement('div'); foot.className = 'fq-foot';
    foot.innerHTML = `<button type="button" class="ic-btn" data-a="copy" aria-label="Duplicate question" title="Duplicate">${I.copy}</button><button type="button" class="ic-btn" data-a="del" aria-label="Delete question" title="Delete">${I.del}</button><span class="fq-req">Required <button type="button" class="sw${q.required ? ' on' : ''}" role="switch" aria-checked="${!!q.required}" aria-label="Required"><i></i></button></span>`;
    $$('button', foot).forEach(b => { b.dataset.wired = '1'; });
    $('[data-a="copy"]', foot).addEventListener('click', () => { qs.splice(i + 1, 0, JSON.parse(JSON.stringify(q))); active = i + 1; save(); draw(); toast('Question duplicated'); });
    $('[data-a="del"]', foot).addEventListener('click', () => { if (qs.length === 1) { toast('Keep at least one question', 'err'); return; } qs.splice(i, 1); active = Math.max(0, i - 1); save(); draw(); toast('Question deleted'); });
    $('.sw', foot).addEventListener('click', (e) => { q.required = !q.required; e.currentTarget.classList.toggle('on', q.required); e.currentTarget.setAttribute('aria-checked', q.required); save(); count(); });
    el.appendChild(foot);
    return el;
  };
  const body = (q) => {
    const b = document.createElement('div'); b.style.cssText = 'display:flex;flex-direction:column;gap:4px';
    if (q.type === 'short') b.innerHTML = '<div class="fq-hint" style="border-bottom:1px dotted #CDB48D;padding:8px 0;width:50%">Short answer text</div>';
    if (q.type === 'paragraph') b.innerHTML = '<div class="fq-hint" style="border-bottom:1px dotted #CDB48D;padding:8px 0">Long answer text</div>';
    if (q.type === 'upload' || q.type === 'arabic') {
      b.innerHTML = `${q.type === 'arabic' ? `<label class="fq-hint" style="display:flex;flex-direction:column;gap:4px">Instructions for students<input class="fq-inst" value="${esc(q.hint || '')}"></label>` : ''}<div class="fq-upload">${I.up}<span><b>Add file</b> · students upload 1 ${q.type === 'arabic' ? 'photo' : 'file'} · max 10 MB${q.type === 'arabic' ? ' · no typing, so the keyboard cannot write the answer for them' : ''}</span></div>`;
      const hi = $('input', b); if (hi) hi.addEventListener('input', (e) => { q.hint = e.target.value; save(); });
    }
    if (['mc', 'checkbox', 'dropdown'].includes(q.type)) {
      q.options = q.options || ['Option 1']; q.correct = q.correct || [];
      q.options.forEach((o, k) => {
        const right = q.correct.includes(k);
        const row = document.createElement('div'); row.className = 'fq-opt' + (right ? ' right' : '');
        const mark = q.type === 'dropdown' ? `<span class="num">${k + 1}.</span>` : `<span class="mk ${q.type === 'mc' ? 'r' : 'c'}"></span>`;
        row.innerHTML = `${mark}<input type="text" aria-label="Option ${k + 1}" value="${esc(o)}"${/[؀-ۿ]/.test(o) ? ' lang="ar" style="font:400 22px/1.3 Amiri,serif;text-align:left"' : ''}><button type="button" class="ic-btn${right ? ' ok' : ''}" data-wired="1" aria-label="${right ? 'Correct answer' : 'Mark as correct'}" title="${right ? 'Correct answer' : 'Mark as correct'}">${I.ok}</button><button type="button" class="ic-btn" data-wired="1" aria-label="Remove option" title="Remove">${I.x}</button>`;
        $('input', row).addEventListener('input', (e) => { q.options[k] = e.target.value; save(); });
        const [okB, xB] = $$('button', row);
        okB.addEventListener('click', () => { q.correct = q.type === 'checkbox' ? (right ? q.correct.filter(c => c !== k) : [...q.correct, k]) : [k]; save(); draw(); });
        xB.addEventListener('click', () => { if (q.options.length === 1) return; q.options.splice(k, 1); q.correct = q.correct.filter(c => c !== k).map(c => (c > k ? c - 1 : c)); save(); draw(); });
        b.appendChild(row);
      });
      const add = document.createElement('button'); add.type = 'button'; add.className = 'fq-addopt'; add.dataset.wired = '1'; add.textContent = 'Add option';
      add.addEventListener('click', () => { q.options.push(`Option ${q.options.length + 1}`); save(); draw(); });
      b.appendChild(add);
      const tip = document.createElement('span'); tip.className = 'fq-hint'; tip.style.paddingLeft = '28px';
      tip.textContent = q.correct.length ? 'Marked automatically · tick shows the right answer' : 'Tick the right answer so it is marked automatically';
      b.appendChild(tip);
    }
    if (q.type === 'grid') {
      q.rows = q.rows || ['Row 1']; q.cols = q.cols || ['Column 1', 'Column 2'];
      const g = document.createElement('div'); g.className = 'fq-grid';
      ['rows', 'cols'].forEach(key => {
        const col = document.createElement('div'); col.innerHTML = `<h4>${key === 'rows' ? 'Rows' : 'Columns'}</h4>`;
        q[key].forEach((v, k) => {
          const row = document.createElement('div'); row.className = 'fq-opt';
          row.innerHTML = `<span class="num">${k + 1}.</span><input type="text" aria-label="${key === 'rows' ? 'Row' : 'Column'} ${k + 1}" value="${esc(v)}"><button type="button" class="ic-btn" data-wired="1" aria-label="Remove" title="Remove">${I.x}</button>`;
          $('input', row).addEventListener('input', (e) => { q[key][k] = e.target.value; save(); });
          $('button', row).addEventListener('click', () => { if (q[key].length === 1) return; q[key].splice(k, 1); save(); draw(); });
          col.appendChild(row);
        });
        const add = document.createElement('button'); add.type = 'button'; add.className = 'fq-addopt'; add.style.paddingLeft = '32px'; add.dataset.wired = '1'; add.textContent = key === 'rows' ? 'Add row' : 'Add column';
        add.addEventListener('click', () => { q[key].push(`${key === 'rows' ? 'Row' : 'Column'} ${q[key].length + 1}`); save(); draw(); });
        col.appendChild(add); g.appendChild(col);
      });
      b.appendChild(g);
    }
    return b;
  };
  const setSize = (sz) => { size = sz; $$('.fb-sizes button', root).forEach(b => b.setAttribute('aria-pressed', b.dataset.size === sz)); draw(); };
  $$('.fb-sizes button', root).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => setSize(b.dataset.size)); });
  on($('#fb-add', root), () => { qs.push({ type: 'mc', title: '', options: ['Option 1'], correct: [], required: false }); active = qs.length - 1; save(); if (size !== 'large' && size !== 'medium') size = 'large'; setSize(size); const t = $$('.fq-title', fb).pop(); t?.focus(); });
  draw();

  /* who it is for: homework goes to chosen students in one level; quizzes, exams and assessments to the whole course */
  const kind = $('#qk', root), give = $('#giveto', root), publishBtn = byText(root, 'Publish to students')[0] || byText(root, 'Send for approval')[0];
  let level = 'Beginner'; const picked = new Set(['Aisha Rahman']);
  const drawGive = () => {
    const k = selText(kind);
    if (k === 'Homework') {
      give.innerHTML = `<label class="field" for="qlv">Level<select id="qlv">${Object.keys(LEVELS).map(l => `<option${l === level ? ' selected' : ''}>${l}</option>`).join('')}</select></label><span style="font:700 14px/1.3 Nunito,sans-serif">Students (${LEVELS[level].length} in this level)</span><div class="pick-st">${LEVELS[level].map(([n]) => `<label><input type="checkbox" value="${esc(n)}"${picked.has(n) ? ' checked' : ''}>${esc(n)}</label>`).join('')}</div><span class="small">Homework goes only to the students you tick.</span>`;
      $('#qlv', give).addEventListener('change', (e) => { level = e.target.value; picked.clear(); drawGive(); });
      $$('.pick-st input', give).forEach(i => i.addEventListener('change', () => { if (i.checked) picked.add(i.value); else picked.delete(i.value); }));
    } else {
      give.innerHTML = `<div class="note-box"><b style="color:#2B2B2B">For everyone in ${esc(selText($('#qc', root)))} (12 students).</b> Quizzes, exams and assessments are set for the whole course.${k === 'Exam' ? ' Exams are checked by a Light admin before students can see them.' : ''}</div>`;
    }
    if (publishBtn) publishBtn.textContent = k === 'Exam' ? 'Send for approval' : 'Publish to students';
  };
  kind?.addEventListener('change', drawGive); $('#qc', root)?.addEventListener('change', drawGive);
  drawGive();
  if (publishBtn) {
    publishBtn.dataset.wired = '1';
    publishBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const k = selText(kind), title = $('#qt', root).value.trim() || 'Untitled', course = selText($('#qc', root));
      const dueV = $('#qd', root).value; const due = dueV ? new Date(dueV + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : 'soon';
      if (qs.some(q => !String(q.title || '').trim())) { toast('Every question needs a title', 'err'); return; }
      if (k === 'Homework') {
        if (!picked.size) { toast('Tick at least one student for this homework', 'err'); return; }
        const names = [...picked];
        db.update(x => { x.homework.unshift({ title, course: course.split(' ')[0], due, kind: k, level, students: names }); });
        db.notify('student', `New homework: ${title}`, `${course} · ${level} · due ${due}`);
        toast(`Homework sent to ${names.length} ${level.toLowerCase()} student${names.length === 1 ? '' : 's'}`);
        const sub = $('#eng-sub', root); if (sub) sub.textContent = `Homework: ${title} · due ${due}`;
      } else if (k === 'Exam') {
        db.update(x => { if (!x.pending.some(p => p.title === title)) x.pending.push({ title, kind: 'Exam', by: 'Ustadha Hanan' }); });
        db.notify('support', 'Exam waiting for approval', `${title} · ${course} · Ustadha Hanan`);
        toast('Exam sent to SOU · students see it once a Light admin approves it');
      } else {
        db.update(x => { x.homework.unshift({ title, course: course.split(' ')[0], due, kind: k }); });
        db.notify('student', `New ${k.toLowerCase()}: ${title}`, `${course} · everyone · due ${due}`);
        toast(`${k} published to everyone in ${course}`);
      }
    });
  }

  /* engagement board, split by level */
  let lv = 'Beginner';
  const drawEng = () => {
    const rows = LEVELS[lv]; const done = rows.filter(r => r[1] === 'done'); const opened = rows.filter(r => r[1] !== 'none');
    const pct = (n) => Math.round(n / rows.length * 100);
    const scores = done.map(r => parseInt(r[2], 10) / 4 * 100); const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    $('#eng-stats', root).innerHTML = [['Opened', `${opened.length}/${rows.length}`, pct(opened.length)], ['Completed', `${done.length}/${rows.length}`, pct(done.length)], ['Average score', `${avg}%`, avg], ['Not started', `${rows.length - opened.length}`, pct(rows.length - opened.length)]]
      .map(([l, v, w]) => `<div><span class="small">${l}</span><b>${v}</b><i><s style="width:${w}%"></s></i></div>`).join('');
    $('#eng-rows', root).innerHTML = rows.map(([n, st, sc, t, seen]) => `<tr><td><b>${esc(n)}</b></td><td><span class="st ${st}">${st === 'done' ? 'Completed' : st === 'open' ? 'Opened' : 'Not opened'}</span></td><td>${sc}</td><td>${t}</td><td>${seen}</td></tr>`).join('');
  };
  $$('.eng-tabs button', root).forEach(b => { b.dataset.wired = '1'; b.addEventListener('click', () => { lv = b.dataset.lv; $$('.eng-tabs button', root).forEach(x => x.setAttribute('aria-pressed', x === b)); drawEng(); }); });
  if ($('#eng-stats', root)) drawEng();
}

const DAY = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
function calendarClasses(root, who) {
  const days = $$('.day', root); if (!days.length) return;
  db.get().classes.forEach(c => {
    if (who === 'teacher' && !/hanan/i.test(c.teacher)) return;
    if (who === 'student' && !/aisha/i.test(c.student)) return;
    const i = DAY[(c.when.slice(0, 3) || '').toLowerCase()]; if (i === undefined) return;
    const ev = document.createElement(who === 'student' ? 'a' : 'div');
    ev.className = 'ev'; if (who === 'student') ev.href = '#';
    ev.style.border = '2px solid #8A6F4D';
    ev.innerHTML = who === 'student' ? `<span class="et">${esc(c.when.slice(4))}</span><b>${esc(c.subject)}</b>${esc(c.teacher)} · ${esc(c.len)}<span class="meet">● Google Meet</span>` : `<span class="et">${esc(c.when.slice(4))}</span><b>${esc(c.student.split(" (")[0])}</b>${esc(c.subject)} · new`;
    days[i].appendChild(ev);
  });
}

/* ======================= entry point ======================= */
export function applyBehaviors(view, root, ctx) {
  try { screens[view]?.(root, ctx); } catch (e) { console.error('[portal]', view, e); }
  chipGroups(root);
  searchBoxes(root);
  fallback(root);
}
