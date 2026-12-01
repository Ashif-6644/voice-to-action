'use strict';
const $ = id => document.getElementById(id);
let user = null, notes = [], selected = null, authMode = 'register', pollTimer = null;
let recorder = null, recordingStream = null, recordingTimer = null, recordingStarted = 0;
let recordingDiscard = false, busy = false, toastTimer;
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateText = seconds => new Date(seconds * 1000).toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric'});
const pending = note => ['queued','transcribing','analysing'].includes(note.status);
const stateText = {queued:'Waiting for AI', transcribing:'Transcribing audio', analysing:'Finding next steps', ready:'Ready', failed:'Needs attention'};

function toast(message, error = false) {
  clearTimeout(toastTimer); $('toast').textContent = message;
  $('toast').className = error ? 'toast-error' : ''; $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6500);
}

async function api(path, options = {}) {
  const headers = {...options.headers};
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch('/api' + path, {...options, headers, credentials:'same-origin'});
  let result;
  try { result = await response.json(); } catch { throw new Error('The server returned an unexpected response. Please try again.'); }
  if (!response.ok) {
    if (response.status === 401 && user) showWelcome();
    const message = typeof result.detail === 'string' ? result.detail : 'Please check your information and try again.';
    throw new Error(message);
  }
  return result;
}

function setAuth(mode) {
  authMode = mode; const signup = mode === 'register';
  $('signup-tab').setAttribute('aria-selected', String(signup));
  $('login-tab').setAttribute('aria-selected', String(!signup));
  $('name-label').hidden = !signup; $('name').required = signup;
  $('registration-options').hidden = !signup; $('privacy').required = signup;
  $('password').minLength = signup ? 10 : 1;
  $('password').autocomplete = signup ? 'new-password' : 'current-password';
  $('password').placeholder = signup ? 'At least 10 characters' : 'Your password';
  $('auth-heading').textContent = signup ? 'A fresh start for your ideas.' : 'Welcome back. Let’s get clear.';
  $('auth-description').textContent = signup ? 'Your next good idea deserves a plan.' : 'Your notes and next steps are waiting for you.';
  $('auth-submit').textContent = signup ? 'Create my free account' : 'Sign in to my workspace';
  $('auth-error').hidden = true;
}

function releaseRecorder(discard = true) {
  recordingDiscard = discard;
  if (recorder && recorder.state !== 'inactive') recorder.stop();
  recordingStream?.getTracks().forEach(track => track.stop()); recordingStream = null;
  clearInterval(recordingTimer); recordingTimer = null;
  $('record').classList.remove('recording'); $('record').setAttribute('aria-label','Start recording');
  $('record-label').textContent = 'Start recording'; $('record-time').textContent = 'Up to 10 minutes';
}

function showWelcome() {
  clearTimeout(pollTimer); releaseRecorder(); user = null; notes = []; selected = null;
  $('workspace').hidden = true; $('welcome').hidden = false;
}

async function showWorkspace(account) {
  user = account; $('welcome').hidden = true; $('workspace').hidden = false;
  $('profile-name').textContent = user.name; $('profile-email').textContent = user.email;
  $('avatar').textContent = user.name.slice(0,1).toUpperCase();
  $('nav-admin').hidden = !user.admin; $('settings-marketing').checked = user.marketing;
  $('password').value = '';
  view('notes');
  try { await refreshNotes(); } catch (error) { toast(error.message, true); }
}

function view(name) {
  ['notes','admin','settings'].forEach(value => {
    $(value + '-view').hidden = name !== value;
    $('nav-' + value).classList.toggle('active', name === value);
  });
  if (name === 'admin') loadUsers();
}

async function refreshNotes() {
  clearTimeout(pollTimer);
  if (!user) return;
  notes = await api('/notes');
  if (selected && !notes.find(n => n.id === selected)) selected = null;
  if (!selected && notes.length) selected = notes[0].id;
  renderList(); renderDetail();
  // Poll only while work is pending, so the app remains quiet when idle.
  if (notes.some(pending)) pollTimer = setTimeout(() => refreshNotes().catch(error => toast(error.message, true)), 2500);
}

function renderList() {
  const search = $('search').value.toLocaleLowerCase();
  const filtered = notes.filter(n => (n.title + ' ' + n.summary + ' ' + n.transcript).toLocaleLowerCase().includes(search));
  $('notes-total').textContent = notes.length; $('note-count').textContent = notes.length;
  $('notes-list').innerHTML = filtered.length ? filtered.map(note => `<button class="note-card ${selected === note.id ? 'selected' : ''}" data-note="${escapeHTML(note.id)}" aria-pressed="${selected === note.id}"><h3>${escapeHTML(note.title)}</h3><p>${escapeHTML(note.summary || note.error || (pending(note) ? 'Your ideas are becoming a plan. You can keep using the app.' : 'No summary yet.'))}</p><div class="meta"><span>${dateText(note.created)}</span><span class="status ${note.status === 'failed' ? 'failed' : ''}">${escapeHTML(stateText[note.status] || note.status)}</span></div></button>`).join('') : `<div class="empty-list">${search ? 'No notes match your search.' : 'Your ideas belong here.<br>Record, upload or paste a transcript to get started.'}</div>`;
}

function renderDetail() {
  const note = notes.find(n => n.id === selected);
  if (!note) {
    $('note-detail').innerHTML = '<div class="empty-detail"><span>✦</span><h2>A clear head starts here.</h2><p>Record or upload your first note to see its summary and next steps.</p></div>'; return;
  }
  const completed = note.actions.filter(action => action.done).length;
  const transcriptWasOpen = $('note-detail').querySelector('details')?.open;
  $('note-detail').innerHTML = `<div class="detail-eyebrow">${escapeHTML(stateText[note.status] || note.status).toUpperCase()}</div><h2 class="detail-title">${escapeHTML(note.title)}</h2><div class="detail-date">${dateText(note.created)}${note.language ? ' · ' + escapeHTML(note.language.toUpperCase()) : ''}</div>
    ${pending(note) ? '<div class="summary-box"><h3>YOUR NOTE IS IN GOOD HANDS</h3><p>Processing with local AI. The first note may take longer while the speech model downloads. You can leave this page open or return later.</p></div>' : ''}
    ${note.error ? `<p class="error">${escapeHTML(note.error)}</p>${note.transcript ? '<button class="secondary" data-detail-action="retry">Retry analysis</button>' : ''}` : ''}
    ${note.summary ? `<div class="summary-box"><h3>THE SHORT VERSION</h3><p>${escapeHTML(note.summary)}</p></div>` : ''}
    ${note.status === 'ready' ? `<div class="actions-heading"><h3>Your next steps</h3><span>${completed}/${note.actions.length} complete</span></div>${note.actions.length ? note.actions.map((action,index) => `<label class="action ${action.done ? 'done' : ''}"><input type="checkbox" data-task="${index}" ${action.done ? 'checked' : ''}><span><span class="task-text">${escapeHTML(action.text)}</span>${action.owner || action.due ? `<small>${escapeHTML([action.owner, action.due].filter(Boolean).join(' · '))}</small>` : ''}</span></label>`).join('') : '<p class="muted fineprint">No explicit action items were found in this note.</p>'}` : ''}
    ${note.transcript ? `<details class="transcript-toggle" ${transcriptWasOpen ? 'open' : ''}><summary>Read the full transcript</summary><p class="transcript-text">${escapeHTML(note.transcript)}</p></details>` : ''}
    <div class="detail-footer">${note.status === 'ready' ? '<button class="text-button" data-detail-action="copy">Copy results</button><button class="text-button" data-detail-action="download">Download note</button>' : ''}<button class="text-button delete-note" data-detail-action="delete">Delete note</button></div>`;
}

function exportText(note) {
  return `${note.title}\n${dateText(note.created)}\n\nSUMMARY\n${note.summary}\n\nACTION ITEMS\n${note.actions.map(a => `${a.done ? '[x]' : '[ ]'} ${a.text}${a.owner ? ' — ' + a.owner : ''}${a.due ? ' · ' + a.due : ''}`).join('\n') || 'No explicit action items.'}\n\nTRANSCRIPT\n${note.transcript}\n\nAI-generated. Review names, dates and actions.\n`;
}

async function sendAudio(file) {
  if (!user) return;
  if (busy) return toast('An upload is already in progress.');
  if (file.size > 25 * 1024 * 1024) return toast('Choose an audio file smaller than 25 MB.', true);
  busy = true; $('upload').disabled = true; $('record').disabled = true; $('upload').textContent = 'Uploading…';
  try {
    const form = new FormData(); form.append('file', file);
    const result = await api('/notes/audio', {method:'POST', body:form});
    selected = result.id; await refreshNotes(); toast('Note uploaded. Local AI is getting to work.');
  } catch(error) { toast(error.message, true); }
  finally { busy = false; $('upload').disabled = false; $('record').disabled = false; $('upload').textContent = 'Choose audio file'; $('audio-file').value = ''; }
}

async function toggleRecording() {
  if (recorder && recorder.state === 'recording') { releaseRecorder(false); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Recording requires a supported browser on HTTPS or localhost. You can upload a file instead.', true);
  try {
    recordingStream = await navigator.mediaDevices.getUserMedia({audio:true});
    const mime = ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(recordingStream, mime ? {mimeType:mime} : {});
    let chunks = [], bytes = 0; recordingDiscard = false;
    recorder.ondataavailable = event => {
      if (event.data.size) { chunks.push(event.data); bytes += event.data.size; }
      if (bytes > 24 * 1024 * 1024 && recorder.state === 'recording') releaseRecorder(false);
    };
    recorder.onstop = () => {
      const type = recorder.mimeType || 'audio/webm';
      const suffix = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const file = new File(chunks, 'voice-note.' + suffix, {type}); chunks = [];
      if (!recordingDiscard && user && file.size) sendAudio(file);
    };
    recorder.start(1000); recordingStarted = Date.now();
    $('record').classList.add('recording'); $('record').setAttribute('aria-label','Stop recording and process');
    $('record-label').textContent = 'Stop & find my next steps';
    recordingTimer = setInterval(() => {
      const seconds = Math.floor((Date.now() - recordingStarted) / 1000);
      $('record-time').textContent = `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')} / 10:00`;
      if (seconds >= 600) releaseRecorder(false);
    }, 500);
  } catch { releaseRecorder(); toast('Microphone access was unavailable. Please allow access or upload an audio file.', true); }
}

async function loadUsers() {
  try {
    const users = await api('/admin/users');
    $('users-table').innerHTML = users.map(account => `<tr><td>${escapeHTML(account.name)}</td><td>${escapeHTML(account.email)}</td><td>${account.marketing ? 'Opted in' : 'No consent'}</td><td>${dateText(account.created)}</td></tr>`).join('') || '<tr><td colspan="4">No registered users yet.</td></tr>';
  } catch(error) { toast(error.message, true); }
}

$('signup-tab').onclick = () => setAuth('register'); $('login-tab').onclick = () => setAuth('login');
$('auth-form').onsubmit = async event => {
  event.preventDefault(); $('auth-submit').disabled = true; $('auth-error').hidden = true;
  try {
    const body = {email:$('email').value, password:$('password').value};
    if (authMode === 'register') Object.assign(body, {name:$('name').value, marketing:$('marketing').checked, privacy_accepted:$('privacy').checked});
    await showWorkspace(await api('/' + authMode, {method:'POST',body:JSON.stringify(body)}));
  } catch(error) { $('auth-error').textContent = error.message; $('auth-error').hidden = false; }
  finally { $('auth-submit').disabled = false; }
};
$('logout').onclick = async () => { try { await api('/logout',{method:'POST'}); showWelcome(); } catch(error) { toast(error.message, true); } };
['notes','admin','settings'].forEach(name => { $('nav-' + name).onclick = () => view(name); });
$('search').oninput = renderList;
$('notes-list').onclick = event => { const target = event.target.closest('[data-note]'); if (target) { selected = target.dataset.note; renderList(); renderDetail(); } };
$('note-detail').onchange = async event => {
  const index = event.target.dataset.task; if (index === undefined) return;
  event.target.disabled = true;
  try { await api(`/notes/${selected}/task`, {method:'PATCH',body:JSON.stringify({index:Number(index), done:event.target.checked})}); await refreshNotes(); }
  catch(error) { event.target.checked = !event.target.checked; event.target.disabled = false; toast(error.message,true); }
};
$('note-detail').onclick = async event => {
  const button = event.target.closest('[data-detail-action]'); if (!button) return;
  const note = notes.find(n => n.id === selected); if (!note) return;
  try {
    const action = button.dataset.detailAction;
    if (action === 'delete') {
      if (!confirm('Delete this note and its saved results? This cannot be undone.')) return;
      await api('/notes/' + note.id, {method:'DELETE'}); selected = null; await refreshNotes(); toast('Note deleted.');
    }
    if (action === 'retry') { button.disabled = true; await api(`/notes/${note.id}/retry`, {method:'POST'}); await refreshNotes(); }
    if (action === 'copy') {
      if (!navigator.clipboard) throw new Error('Clipboard access requires HTTPS or localhost. Use Download note instead.');
      await navigator.clipboard.writeText(exportText(note)); toast('Summary and action list copied.');
    }
    if (action === 'download') {
      const url = URL.createObjectURL(new Blob([exportText(note)], {type:'text/plain;charset=utf-8'}));
      const link = document.createElement('a'); link.href = url; link.download = 'voice-to-action-note.txt'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } catch(error) { button.disabled = false; toast(error.message, true); }
};
$('upload').onclick = () => $('audio-file').click();
$('audio-file').onchange = event => { if (event.target.files[0]) sendAudio(event.target.files[0]); };
$('record').onclick = toggleRecording;
['dragenter','dragover'].forEach(name => $('dropzone').addEventListener(name, event => { event.preventDefault(); $('dropzone').classList.add('dragover'); }));
['dragleave','drop'].forEach(name => $('dropzone').addEventListener(name, event => { event.preventDefault(); $('dropzone').classList.remove('dragover'); }));
$('dropzone').addEventListener('drop',event => { if (event.dataTransfer.files[0]) sendAudio(event.dataTransfer.files[0]); });
$('paste-toggle').onclick = () => { $('transcript-form').hidden = !$('transcript-form').hidden; if (!$('transcript-form').hidden) $('transcript-input').focus(); };
$('transcript-form').onsubmit = async event => {
  event.preventDefault(); $('text-submit').disabled = true;
  try {
    const result = await api('/notes/text', {method:'POST',body:JSON.stringify({text:$('transcript-input').value})});
    selected = result.id; $('transcript-input').value = ''; $('transcript-form').hidden = true;
    await refreshNotes(); toast('Transcript saved. Finding your next steps.');
  } catch(error) { toast(error.message,true); }
  finally { $('text-submit').disabled = false; }
};
$('save-preferences').onclick = async () => {
  try { await api('/me',{method:'PATCH',body:JSON.stringify({marketing:$('settings-marketing').checked})}); user.marketing = $('settings-marketing').checked; toast('Email preference saved.'); }
  catch(error) { toast(error.message,true); }
};
$('delete-account-form').onsubmit = async event => {
  event.preventDefault(); if (!confirm('Permanently delete your account and every saved note?')) return;
  try { await api('/me',{method:'DELETE',body:JSON.stringify({email:user.email,password:$('delete-password').value})}); $('delete-password').value=''; showWelcome(); toast('Your account and notes have been deleted.'); }
  catch(error) { toast(error.message,true); }
};
['privacy-link','settings-privacy'].forEach(id => { $(id).onclick = () => $('privacy-dialog').showModal(); });
$('privacy-close').onclick = () => $('privacy-dialog').close();
window.addEventListener('pagehide', () => releaseRecorder());
window.addEventListener('online', () => { if (user) refreshNotes().catch(error => toast(error.message,true)); });
async function init() {
  try { await showWorkspace(await api('/me')); }
  catch { showWelcome(); }
}
init();
