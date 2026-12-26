import { supabase } from "./supabase.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
let currentUser = null;
let currentProfile = null;
let authMode = "login";
let activePage = "dashboard";
let notesCache = [];

const authScreen = $("#auth-screen");
const pendingScreen = $("#pending-screen");
const appScreen = $("#app-screen");
const dialog = $("#item-dialog");
const modalFields = $("#modal-fields");

function showMessage(message, type = "") {
  const el = $("#app-message");
  el.textContent = message;
  el.className = `message global-message ${type}`;
  if (message) setTimeout(() => { el.textContent = ""; }, 4500);
}
function setAuthMessage(message, type = "") {
  $("#auth-message").textContent = message;
  $("#auth-message").className = `message ${type}`;
}
function showScreen(screen) {
  [authScreen, pendingScreen, appScreen].forEach(el => el.classList.add("hidden"));
  screen.classList.remove("hidden");
}
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[ch]);
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function formatDate(value) {
  if (!value) return "Tarih belirtilmedi";
  return new Date(`${value}T00:00:00`).toLocaleDateString("tr-TR");
}
function isAdmin() { return currentProfile?.role === "admin"; }

async function loadProfile() {
  const { data, error } = await supabase.from("profiles")
    .select("id,email,display_name,role,status")
    .eq("id", currentUser.id).single();
  if (error) throw error;
  currentProfile = data;
}

async function enterApp() {
  try {
    await loadProfile();
    if (currentProfile.status !== "active") {
      showScreen(pendingScreen);
      return;
    }
    showScreen(appScreen);
    $("#user-email").textContent = currentProfile.display_name || currentUser.email;
    $("#user-role").textContent = isAdmin() ? "Yönetici" : "Takım üyesi";
    $("#user-avatar").textContent = (currentProfile.display_name || currentUser.email || "A").slice(0,1).toUpperCase();
    $$(".admin-only").forEach(el => el.classList.toggle("hidden", !isAdmin()));
    await loadDashboard();
    await loadPage(activePage);
  } catch (error) {
    showScreen(authScreen);
    setAuthMessage(`Profil yüklenemedi: ${error.message}`, "error");
  }
}

$$("[data-auth-tab]").forEach(button => button.addEventListener("click", () => {
  authMode = button.dataset.authTab;
  $$("[data-auth-tab]").forEach(b => b.classList.toggle("active", b === button));
  $("#auth-submit").textContent = authMode === "login" ? "Giriş yap" : "Hesap oluştur";
  $("#auth-password").autocomplete = authMode === "login" ? "current-password" : "new-password";
  setAuthMessage("");
}));

$("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("#auth-email").value.trim();
  const password = $("#auth-password").value;
  const button = $("#auth-submit");
  button.disabled = true;
  setAuthMessage("İşlem yapılıyor...");
  try {
    if (authMode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      if (!data.session) {
        setAuthMessage("Kayıt alındı. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.");
      } else {
        setAuthMessage("Hesap oluşturuldu. Yönetici onayı bekleniyor.");
      }
    }
  } catch (error) {
    setAuthMessage(error.message, "error");
  } finally {
    button.disabled = false;
  }
});

async function logout() { await supabase.auth.signOut(); currentUser = null; currentProfile = null; showScreen(authScreen); }
$("#logout-button").addEventListener("click", logout);
$("#pending-logout").addEventListener("click", logout);

supabase.auth.onAuthStateChange((_event, session) => {
  currentUser = session?.user || null;
  if (currentUser) setTimeout(enterApp, 0);
  else showScreen(authScreen);
});

function goTo(page) {
  if (page === "members" && !isAdmin()) return;
  activePage = page;
  $$(".page").forEach(el => el.classList.add("hidden"));
  $(`#page-${page}`).classList.remove("hidden");
  $$(".nav-link").forEach(el => el.classList.toggle("active", el.dataset.page === page));
  const titles = {dashboard:"Genel Bakış",notes:"Not Defteri",tasks:"Görevler",calendar:"Proje Takvimi",board:"Takım Panosu",members:"Üye Yönetimi"};
  $("#page-title").textContent = titles[page];
  loadPage(page);
}
$$(".nav-link").forEach(button => button.addEventListener("click", () => goTo(button.dataset.page)));
$$("[data-goto]").forEach(button => button.addEventListener("click", () => goTo(button.dataset.goto)));

async function loadPage(page) {
  try {
    if (page === "dashboard") await loadDashboard();
    if (page === "notes") await loadNotes();
    if (page === "tasks") await loadTasks();
    if (page === "calendar") await loadEvents();
    if (page === "board") await loadPosts();
    if (page === "members" && isAdmin()) await loadMembers();
  } catch (error) { showMessage(error.message, "error"); }
}

async function loadDashboard() {
  const [notes, tasks, events, posts] = await Promise.all([
    supabase.from("notes").select("id", {count:"exact",head:true}),
    supabase.from("tasks").select("id,completed"),
    supabase.from("events").select("id,title,event_date").gte("event_date",todayISO()).order("event_date").limit(4),
    supabase.from("announcements").select("id,author_email,message,created_at").order("created_at",{ascending:false}).limit(3)
  ]);

  for (const result of [notes,tasks,events,posts]) {
    if (result.error) throw result.error;
  }

  $("#stat-notes").textContent = notes.count ?? 0;
  $("#stat-tasks").textContent = tasks.data.filter(t => !t.completed).length;
  $("#stat-events").textContent = events.data.length;

  $("#dashboard-events").innerHTML = events.data.length
    ? events.data.map(e =>
      `<div class="task-row"><div class="task-main"><strong>${escapeHTML(e.title)}</strong><small>${formatDate(e.event_date)}</small></div></div>`
    ).join("")
    : "Henüz yaklaşan tarih yok.";

  $("#dashboard-posts").innerHTML = posts.data.length
    ? posts.data.map(p =>
      `<div><strong>${escapeHTML(p.author_email || "Takım")}</strong><p>${escapeHTML(p.message).slice(0,130)}</p></div>`
    ).join("")
    : "Henüz paylaşım yok.";
}

function openModal(title, fields, onSave) {
  $("#modal-title").textContent = title;
  modalFields.innerHTML = fields;
  dialog.showModal();
  $("#item-form").onsubmit = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await onSave(values);
      dialog.close();
      showMessage("Kaydedildi.", "success");
      await loadPage(activePage);
      await loadDashboard();
    } catch (error) { showMessage(error.message, "error"); }
  };
}
function closeModal() { dialog.close(); }
$("#modal-close").addEventListener("click", closeModal);
$("#modal-cancel").addEventListener("click", closeModal);

const categoryOptions = ["Genel","Proje","Toplantı","Teknik","Fikir","Araştırma"];
function noteFields(note = {}) {
  return `<div class="field"><label>Başlık</label><input name="title" required maxlength="120" value="${escapeHTML(note.title || "")}"></div>
  <div class="field"><label>Kategori</label><select name="category">${categoryOptions.map(c=>`<option ${note.category===c?"selected":""}>${c}</option>`).join("")}</select></div>
  <div class="field"><label>İçerik</label><textarea name="content" required>${escapeHTML(note.content || "")}</textarea></div>`;
}
async function loadNotes() {
  const {data,error}=await supabase.from("notes").select("*").order("created_at",{ascending:false});
  if(error) throw error;
  notesCache=data;
  renderNotes();
}
function renderNotes() {
  const search=$("#note-search").value.toLowerCase();
  const filter=$("#note-filter").value;
  const list=notesCache.filter(n=>(!filter||n.category===filter)&&(`${n.title} ${n.content} ${n.category}`).toLowerCase().includes(search));
  $("#notes-list").innerHTML=list.length?list.map(n=>`<article class="item-card">
    <span class="pill">${escapeHTML(n.category)}</span><h3>${escapeHTML(n.title)}</h3>
    <p>${escapeHTML(n.content)}</p><div class="item-meta">${formatDate(n.created_at?.slice(0,10))} · ${escapeHTML(n.author_email||"Takım")}</div>
    <div class="card-actions"><button class="small-button" data-edit-note="${n.id}">Düzenle</button><button class="small-button danger" data-delete-note="${n.id}">Sil</button></div></article>`).join(""):`<p class="muted">Henüz not yok veya aramanızla eşleşme bulunamadı.</p>`;
  $$("[data-edit-note]").forEach(b=>b.addEventListener("click",()=>{const n=notesCache.find(x=>x.id===b.dataset.editNote);openModal("Notu düzenle",noteFields(n),async v=>{const {error}=await supabase.from("notes").update({title:v.title.trim(),category:v.category,content:v.content.trim()}).eq("id",n.id);if(error)throw error;});}));
  $$("[data-delete-note]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Bu not silinsin mi?"))return;const {error}=await supabase.from("notes").delete().eq("id",b.dataset.deleteNote);if(error)showMessage(error.message,"error");else await loadNotes();}));
}
$("#new-note-button").addEventListener("click",()=>openModal("Yeni not",noteFields(),async v=>{const {error}=await supabase.from("notes").insert({title:v.title.trim(),category:v.category,content:v.content.trim(),author_id:currentUser.id,author_email:currentUser.email});if(error)throw error;}));
$("#note-search").addEventListener("input",renderNotes);
$("#note-filter").addEventListener("change",renderNotes);

function taskFields(task={}) {
  return `<div class="field"><label>Görev adı</label><input name="title" required maxlength="150" value="${escapeHTML(task.title||"")}"></div>
  <div class="field"><label>Sorumlu kişi (isteğe bağlı)</label><input name="assignee" value="${escapeHTML(task.assignee||"")}"></div>
  <div class="field"><label>Son tarih</label><input type="date" name="due_date" value="${task.due_date||todayISO()}"></div>`;
}
async function loadTasks() {
  const {data,error}=await supabase.from("tasks").select("*").order("created_at",{ascending:false});
  if(error)throw error;
  const filter=$("#task-filter").value;
  const list=data.filter(t=>filter==="all"||(filter==="open"&&!t.completed)||(filter==="done"&&t.completed));
  $("#tasks-list").innerHTML=list.length?list.map(t=>`<div class="task-row ${t.completed?"task-done":""}">
    <input type="checkbox" aria-label="Tamamlandı" data-task-check="${t.id}" ${t.completed?"checked":""}>
    <div class="task-main"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.assignee||"Atanmadı")} · ${formatDate(t.due_date)}</small></div>
    <button class="small-button" data-edit-task="${t.id}">Düzenle</button><button class="small-button danger" data-delete-task="${t.id}">Sil</button></div>`).join(""):`<p class="muted">Bu filtrede görev yok.</p>`;
  $$("[data-task-check]").forEach(b=>b.addEventListener("change",async()=>{const {error}=await supabase.from("tasks").update({completed:b.checked}).eq("id",b.dataset.taskCheck);if(error)showMessage(error.message,"error");else await loadTasks();}));
  $$("[data-edit-task]").forEach(b=>b.addEventListener("click",()=>{const t=data.find(x=>x.id===b.dataset.editTask);openModal("Görevi düzenle",taskFields(t),async v=>{const {error}=await supabase.from("tasks").update({title:v.title.trim(),assignee:v.assignee.trim(),due_date:v.due_date||null}).eq("id",t.id);if(error)throw error;} );}));
  $$("[data-delete-task]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Görev silinsin mi?"))return;const {error}=await supabase.from("tasks").delete().eq("id",b.dataset.deleteTask);if(error)showMessage(error.message,"error");else await loadTasks();}));
}
$("#new-task-button").addEventListener("click",()=>openModal("Yeni görev",taskFields(),async v=>{const {error}=await supabase.from("tasks").insert({title:v.title.trim(),assignee:v.assignee.trim(),due_date:v.due_date||null,completed:false,created_by:currentUser.id});if(error)throw error;}));
$("#task-filter").addEventListener("change",loadTasks);

function eventFields(event={}) {
  return `<div class="field"><label>Etkinlik / önemli tarih</label><input name="title" required maxlength="150" value="${escapeHTML(event.title||"")}"></div>
  <div class="field"><label>Tarih</label><input type="date" name="event_date" required value="${event.event_date||todayISO()}"></div>
  <div class="field"><label>Açıklama</label><textarea name="description">${escapeHTML(event.description||"")}</textarea></div>`;
}
async function loadEvents() {
  const {data,error}=await supabase.from("events").select("*").order("event_date");
  if(error)throw error;
  $("#events-list").innerHTML=data.length?data.map(e=>`<article class="item-card"><span class="pill">${formatDate(e.event_date)}</span><h3>${escapeHTML(e.title)}</h3><p>${escapeHTML(e.description||"Açıklama eklenmemiş.")}</p><div class="card-actions"><button class="small-button" data-edit-event="${e.id}">Düzenle</button><button class="small-button danger" data-delete-event="${e.id}">Sil</button></div></article>`).join(""):`<p class="muted">Henüz takvim kaydı yok.</p>`;
  $$("[data-edit-event]").forEach(b=>b.addEventListener("click",()=>{const e=data.find(x=>x.id===b.dataset.editEvent);openModal("Tarihi düzenle",eventFields(e),async v=>{const {error}=await supabase.from("events").update({title:v.title.trim(),event_date:v.event_date,description:v.description.trim()}).eq("id",e.id);if(error)throw error;} );}));
  $$("[data-delete-event]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Bu tarih silinsin mi?"))return;const {error}=await supabase.from("events").delete().eq("id",b.dataset.deleteEvent);if(error)showMessage(error.message,"error");else await loadEvents();}));
}
$("#new-event-button").addEventListener("click",()=>openModal("Takvime tarih ekle",eventFields(),async v=>{const {error}=await supabase.from("events").insert({title:v.title.trim(),event_date:v.event_date,description:v.description.trim(),created_by:currentUser.id});if(error)throw error;}));

function postFields(){return `<div class="field"><label>Duyuru başlığı</label><input name="title" required maxlength="140"></div><div class="field"><label>Mesaj</label><textarea name="message" required></textarea></div>`;}
async function loadPosts(){
  const {data,error}=await supabase.from("announcements").select("*").order("created_at",{ascending:false});
  if(error)throw error;
  const markup=data.length?data.map(p=>`<article class="board-card"><div class="board-head"><strong>${escapeHTML(p.title)}</strong><span class="item-meta">${escapeHTML(p.author_email||"Takım")}</span></div><p>${escapeHTML(p.message)}</p><div class="item-meta">${new Date(p.created_at).toLocaleString("tr-TR")}</div><div class="card-actions"><button class="small-button danger" data-delete-post="${p.id}">Sil</button></div></article>`).join(""):`<p class="muted">Henüz duyuru paylaşılmamış.</p>`;
  $("#posts-list").innerHTML=markup;
  $$("[data-delete-post]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Duyuru silinsin mi?"))return;const {error}=await supabase.from("announcements").delete().eq("id",b.dataset.deletePost);if(error)showMessage(error.message,"error");else await loadPosts();}));
}
$("#new-post-button").addEventListener("click",()=>openModal("Duyuru paylaş",postFields(),async v=>{const {error}=await supabase.from("announcements").insert({title:v.title.trim(),message:v.message.trim(),author_id:currentUser.id,author_email:currentUser.email});if(error)throw error;}));

async function loadMembers(){
  const {data,error}=await supabase.from("profiles").select("id,email,display_name,role,status,created_at").order("created_at",{ascending:false});
  if(error)throw error;
  $("#members-list").innerHTML=data.map(p=>`<div class="task-row"><div class="task-main"><strong>${escapeHTML(p.display_name||p.email)}</strong><small>${escapeHTML(p.email)} · ${p.role} · ${p.status}</small></div>${p.id!==currentUser.id?`<button class="small-button" data-member-action="${p.id}" data-status="${p.status}">${p.status==="active"?"Askıya al":"Onayla"}</button>`:"<span class='pill'>Sen</span>"}</div>`).join("");
  $$("[data-member-action]").forEach(b=>b.addEventListener("click",async()=>{const status=b.dataset.status==="active"?"pending":"active";const {error}=await supabase.from("profiles").update({status}).eq("id",b.dataset.memberAction);if(error)showMessage(error.message,"error");else await loadMembers();}));
}

const {data:{session}} = await supabase.auth.getSession();
if(session){currentUser=session.user;await enterApp();}
