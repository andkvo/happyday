const $ = selector => document.querySelector(selector);
const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const defaults = [
  { id: 'window', name: 'Eat within my 6-hour window', detail: 'A little intention around my meals', days: [1, 2, 3, 4, 5] },
  { id: 'protein', name: 'Eat 150g of protein', detail: 'Fuel my body well', days: [1, 2, 3, 4, 5] },
  { id: 'supplements', name: 'Take my supplements', detail: 'A little care for future me', days: [1, 2, 3, 4, 5] }
];
let data;
try { data = JSON.parse(localStorage.getItem('happyday')) || {}; } catch { data = {}; }
data.habits ||= defaults;
data.checks ||= {};
data.history ||= {};
let editing = null;
let joining = new URLSearchParams(location.search).get('join');
const save = () => localStorage.setItem('happyday', JSON.stringify(data));
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const todayKey = () => dateKey(new Date());
const scheduled = date => data.habits.filter(habit => habit.days.includes(date.getDay()));
const completed = date => {
  const record = dateKey(date) < todayKey() && data.history[dateKey(date)];
  if (record) return record.total > 0 && record.done === record.total;
  const habits = scheduled(date), checks = data.checks[dateKey(date)] || [];
  return habits.length > 0 && habits.every(habit => checks.includes(habit.id));
};
const hasScheduled = date => {
  const record = dateKey(date) < todayKey() && data.history[dateKey(date)];
  return record ? record.total > 0 : scheduled(date).length > 0;
};
function streak() {
  const date = new Date();
  if (!completed(date)) date.setDate(date.getDate() - 1);
  let count = 0;
  for (let i = 0; i < 3660; i++, date.setDate(date.getDate() - 1)) {
    if (!hasScheduled(date)) continue;
    if (!completed(date)) break;
    count++;
  }
  return count;
}
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const dayLabel = days => days.length === 7 ? 'Every day' : [1, 2, 3, 4, 5].every(day => days.includes(day)) && days.length === 5 ? 'Weekdays' : days.map(day => dayNames[day].slice(0, 3)).join(', ');
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('show'), 3000);
}
function progress() {
  const habits = scheduled(new Date()), checks = data.checks[todayKey()] || [];
  return { done: habits.filter(habit => checks.includes(habit.id)).length, total: habits.length, streak: streak(), date: todayKey() };
}
function render() {
  const today = new Date(), habits = scheduled(today), checks = data.checks[todayKey()] || [], status = progress();
  const record = { total: status.total, done: status.done };
  if (JSON.stringify(data.history[todayKey()]) !== JSON.stringify(record)) { data.history[todayKey()] = record; save(); }
  $('#today-date').textContent = today.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  $('#count-pill').textContent = `${status.done} / ${status.total} done`;
  $('#habit-list').innerHTML = habits.length ? habits.map(habit => `<div class="habit-row ${checks.includes(habit.id) ? 'done' : ''}"><input class="habit-check" type="checkbox" data-id="${escapeHTML(habit.id)}" aria-label="Complete ${escapeHTML(habit.name)}" ${checks.includes(habit.id) ? 'checked' : ''}><div class="habit-copy"><strong>${escapeHTML(habit.name)}</strong><small>${escapeHTML(habit.detail || dayLabel(habit.days))} · ${escapeHTML(dayLabel(habit.days))}</small></div><button class="habit-edit" data-edit="${escapeHTML(habit.id)}" aria-label="Edit ${escapeHTML(habit.name)}">···</button></div>`).join('') : '<div class="empty-state">Nothing scheduled today. Enjoy your breathing room, or add a habit.</div>';
  const percentage = status.total ? Math.round(status.done / status.total * 100) : 0;
  $('#percent').textContent = `${percentage}%`;
  $('#progress-ring').style.setProperty('--progress', `${percentage}%`);
  $('#progress-message').textContent = percentage === 100 ? 'Look at you go!' : percentage ? 'You’re making it happen.' : 'A fresh start awaits.';
  $('#streak-count').textContent = status.streak;
  const monday = new Date(today); monday.setDate(today.getDate() - (today.getDay() + 6) % 7);
  $('#week-days').innerHTML = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday); date.setDate(monday.getDate() + index);
    return `<div class="week-day ${completed(date) ? 'complete' : ''} ${dateKey(date) === todayKey() ? 'current' : ''}"><span>${dayNames[date.getDay()].slice(0, 3).toUpperCase()}</span><b>${completed(date) ? '✓' : date.getDate()}</b></div>`;
  }).join('');
}
function daySelector(element, selected) {
  element.innerHTML = dayNames.map((day, index) => `<label title="${day}"><input type="checkbox" value="${index}" ${selected.includes(index) ? 'checked' : ''}><span>${day[0]}</span></label>`).join('');
}
const selectedDays = element => [...element.querySelectorAll('input:checked')].map(input => Number(input.value));
function openHabit(id) {
  editing = data.habits.find(habit => habit.id === id) || null;
  const form = $('#habit-form'); form.reset();
  form.elements.name.value = editing?.name || '';
  form.elements.detail.value = editing?.detail || '';
  $('#habit-dialog-title').textContent = editing ? 'Edit your promise' : 'Add a little promise';
  $('#delete-habit').hidden = !editing;
  daySelector($('#habit-days'), editing?.days || [1, 2, 3, 4, 5]);
  $('#habit-dialog').showModal();
}
$('#habit-list').addEventListener('change', event => {
  if (!event.target.matches('.habit-check')) return;
  const checks = new Set(data.checks[todayKey()] || []);
  event.target.checked ? checks.add(event.target.dataset.id) : checks.delete(event.target.dataset.id);
  data.checks[todayKey()] = [...checks]; save(); render(); syncProgress();
});
$('#habit-list').addEventListener('click', event => { if (event.target.dataset.edit) openHabit(event.target.dataset.edit); });
$('#add-habit').onclick = () => openHabit();
$('#edit-program').onclick = () => {
  const options = data.habits.map((habit, index) => `${index + 1}. ${habit.name} (${dayLabel(habit.days)})`).join('\n');
  const choice = prompt(`Your program\n${options || 'No habits yet.'}\n\nEnter a number to edit a habit, or leave blank to add one:`);
  if (choice === null) return;
  if (!choice.trim()) return openHabit();
  const index = Number(choice) - 1;
  if (Number.isInteger(index) && data.habits[index]) openHabit(data.habits[index].id);
  else showToast('Choose a number from your program.');
};
$('#habit-form').onsubmit = event => {
  event.preventDefault();
  const days = selectedDays($('#habit-days'));
  if (!days.length) return showToast('Choose at least one day.');
  const habit = { id: editing?.id || crypto.randomUUID(), name: event.target.elements.name.value.trim(), detail: event.target.elements.detail.value.trim(), days };
  if (!habit.name) return;
  if (editing) data.habits[data.habits.indexOf(editing)] = habit; else data.habits.push(habit);
  save(); render(); syncProgress(); $('#habit-dialog').close(); showToast('Your program is updated.');
};
$('#delete-habit').onclick = () => {
  if (!editing || !confirm(`Remove "${editing.name}" from your program?`)) return;
  data.habits = data.habits.filter(habit => habit.id !== editing.id);
  save(); render(); syncProgress(); $('#habit-dialog').close();
};
document.querySelectorAll('.close-dialog').forEach(button => button.onclick = () => button.closest('dialog').close());
document.querySelectorAll('[data-scroll]').forEach(button => button.onclick = () => {
  document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
  button.classList.add('active'); document.getElementById(button.dataset.scroll).scrollIntoView();
});

async function request(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json' } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Something went wrong.');
  return result;
}
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) });
$('#open-reminders').onclick = () => {
  daySelector($('#reminder-days'), data.reminder?.days || [1, 2, 3, 4, 5]);
  $('#reminder-form').elements.time.value = data.reminder?.time || '09:00';
  $('#reminder-status').textContent = '';
  $('#reminder-dialog').showModal();
};
function nativeReminderResult(success) {
  if (!success) { $('#reminder-status').textContent = 'Notifications are disabled. Enable them in iPhone Settings.'; return; }
  data.reminder = { time: $('#reminder-form').elements.time.value, days: selectedDays($('#reminder-days')) };
  save(); $('#reminder-dialog').close(); showToast('Your reminder is set.');
}
$('#reminder-form').onsubmit = async event => {
  event.preventDefault();
  const time = event.target.elements.time.value, days = selectedDays($('#reminder-days'));
  if (!days.length) return $('#reminder-status').textContent = 'Choose at least one day.';
  if (window.webkit?.messageHandlers?.reminders) {
    window.webkit.messageHandlers.reminders.postMessage({ time, days });
    return;
  }
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('Push is not available here. On iPhone, open the app from your Home Screen.');
    const registration = await navigator.serviceWorker.register('/sw.js');
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Please allow notifications in your device settings.');
    const { key } = await request('/api/push-key');
    const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const result = await post('/api/reminders', { id: data.reminderId, subscription, schedule: [{ time, days }], timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    data.reminderId = result.id; data.reminder = { time, days }; save();
    $('#reminder-dialog').close(); showToast('Your reminder is set.');
  } catch (error) { $('#reminder-status').textContent = error.message; }
};
$('#disable-reminders').onclick = async () => {
  try {
    if (window.webkit?.messageHandlers?.reminders) window.webkit.messageHandlers.reminders.postMessage({ remove: true });
    if (data.reminderId) await post('/api/reminders', { id: data.reminderId, remove: true });
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager.getSubscription(); if (subscription) await subscription.unsubscribe();
    delete data.reminder; delete data.reminderId; save(); $('#reminder-dialog').close(); showToast('Reminders are off.');
  } catch (error) { $('#reminder-status').textContent = error.message; }
};

async function syncProgress() {
  if (!data.circle) return;
  try { await post(`/api/rooms/${data.circle.room}/progress`, { token: data.circle.token, progress: progress() }); await renderFriends(); }
  catch { $('#friends-content').innerHTML = '<div class="empty-state">Couldn’t load your circle. Please check your connection.</div>'; }
}
function openCircleDialog(mode) {
  if (mode !== 'link') joining = null;
  $('#friends-dialog-title').textContent = mode === 'start' ? 'Start a circle' : 'Join a circle';
  $('#friends-submit').textContent = mode === 'start' ? 'Create circle ↗' : 'Join circle ↗';
  $('#invite-field').hidden = mode !== 'paste';
  const invite = $('#friends-form').elements.invite;
  invite.required = mode === 'paste'; invite.value = '';
  $('#friends-status').textContent = '';
  $('#friends-dialog').showModal();
}
// Accepts a full invite link, a shared message containing one, or the bare circle code.
const inviteRoom = text => text.trim().match(/(?:[?&]join=|^)([A-Za-z0-9_-]{32})(?![A-Za-z0-9_-])/)?.[1];
async function renderFriends() {
  const container = $('#friends-content');
  if (!data.circle) {
    container.innerHTML = '<div class="friend-invite"><div class="friend-avatars"><span class="friend-avatar">Y</span><span class="friend-avatar">☺</span><span class="friend-avatar">✳</span></div><p>A little encouragement goes a long way.<br>Invite a friend along for the journey.</p></div><div class="friend-actions"><button class="friend-button" id="start-circle">Start a circle <span>↗</span></button><button class="friend-button" id="join-circle">Join with an invite link <span>↗</span></button></div>';
    $('#start-circle').onclick = () => openCircleDialog('start');
    $('#join-circle').onclick = () => openCircleDialog('paste');
    return;
  }
  try {
    const result = await request(`/api/rooms/${data.circle.room}`);
    container.innerHTML = result.members.map(member => `<div class="friend-member"><span class="friend-avatar">${escapeHTML(member.name.charAt(0).toUpperCase())}</span><strong>${escapeHTML(member.name)}</strong><small>${member.progress.date === todayKey() ? `${member.progress.done} / ${member.progress.total} today` : 'No update today'} · ${member.progress.streak} day streak</small></div>`).join('') + '<div class="friend-actions"><button class="friend-button" id="invite-friend">Invite a friend ↗</button><button class="friend-button" id="leave-circle">Leave circle</button></div>';
    $('#invite-friend').onclick = async () => {
      const url = `${location.origin}/?join=${data.circle.room}`;
      try { if (navigator.share) await navigator.share({ title: 'Join my Happyday circle', url }); else { await navigator.clipboard.writeText(url); showToast('Invite link copied.'); } } catch {}
    };
    $('#leave-circle').onclick = async () => {
      if (!confirm('Leave this circle?')) return;
      try {
        await post(`/api/rooms/${data.circle.room}/leave`, { token: data.circle.token });
        delete data.circle; save(); renderFriends();
      } catch { showToast('Couldn’t leave the circle. Please try again.'); }
    };
  } catch { container.innerHTML = '<div class="empty-state">Couldn’t load your circle. Please check your connection.</div>'; }
}
$('#friends-form').onsubmit = async event => {
  event.preventDefault(); const name = event.target.elements.name.value.trim(); if (!name) return;
  const pasting = !$('#invite-field').hidden;
  const target = pasting ? inviteRoom(event.target.elements.invite.value) : joining;
  if (pasting && !target) return $('#friends-status').textContent = 'That doesn’t look like an invite link.';
  try {
    const result = target ? await post(`/api/rooms/${target}/join`, { name, progress: progress() }) : await post('/api/rooms', { name, progress: progress() });
    data.circle = { room: target || result.room, token: result.token }; save(); joining = null;
    history.replaceState(null, '', '/'); $('#friends-dialog').close(); renderFriends(); showToast('Your circle is ready.');
  } catch (error) { $('#friends-status').textContent = error.message === 'Not found' ? 'That circle no longer exists.' : error.message; }
};
render(); renderFriends();
if (joining && /^[A-Za-z0-9_-]{32}$/.test(joining) && joining !== data.circle?.room) {
  openCircleDialog('link');
}
if ('serviceWorker' in navigator && !window.webkit?.messageHandlers?.reminders) navigator.serviceWorker.register('/sw.js').catch(() => {});
setInterval(() => { render(); syncProgress(); }, 60000);
