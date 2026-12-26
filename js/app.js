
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
