/* FAMILY HUB — première version locale
   Les données restent dans le navigateur utilisé.
   Aucune authentification ni synchronisation cloud n'est activée pour le moment. */
(() => {
  "use strict";

  const STORAGE_KEY = "familyHub_v1";
  const defaultData = { tasks: [], events: [], shopping: [], expenses: [] };
  let data = loadData();

  function loadData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return saved && typeof saved === "object" ? { ...defaultData, ...saved } : structuredClone(defaultData);
    } catch {
      return structuredClone(defaultData);
    }
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    renderAll();
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[char]));
  }

  function formatDate(dateString, options = { day: "numeric", month: "short", year: "numeric" }) {
    if (!dateString) return "";
    const date = new Date(`${dateString}T12:00:00`);
    return new Intl.DateTimeFormat("fr-FR", options).format(date);
  }

  function makeId() {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  const today = new Date();
  const todayText = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(today);
  document.getElementById("todayLabel").textContent = todayText;
  document.getElementById("welcomeDate").textContent = todayText;
  document.getElementById("overviewDate").textContent = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(today);

  // Navigation
  const pageLabels = {
    home: "Accueil", calendar: "Calendrier", tasks: "Tâches",
    shopping: "Courses", budget: "Budget", documents: "Documents", family: "Famille & Vaïko"
  };

  function showPage(name) {
    if (!pageLabels[name]) return;
    document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === `page-${name}`));
    document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === name));
    document.getElementById("pageName").textContent = pageLabels[name];
    closeMenu();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.page));
  });
  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => showPage(button.dataset.go));
  });

  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("mobileOverlay");
  function closeMenu() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  }
  document.getElementById("menuToggle").addEventListener("click", () => {
    sidebar.classList.toggle("open");
    overlay.classList.toggle("show");
  });
  overlay.addEventListener("click", closeMenu);

  // Tasks
  document.getElementById("taskForm").addEventListener("submit", event => {
    event.preventDefault();
    const title = document.getElementById("taskTitle").value.trim();
    const person = document.getElementById("taskPerson").value;
    if (!title) return;
    data.tasks.push({ id: makeId(), title, person, done: false, createdAt: Date.now() });
    event.target.reset();
    save();
  });

  // Events
  const eventDateInput = document.getElementById("eventDate");
  eventDateInput.value = new Date().toISOString().slice(0, 10);
  document.getElementById("eventForm").addEventListener("submit", event => {
    event.preventDefault();
    const title = document.getElementById("eventTitle").value.trim();
    const date = eventDateInput.value;
    const person = document.getElementById("eventPerson").value;
    if (!title || !date) return;
    data.events.push({ id: makeId(), title, date, person });
    event.target.reset();
    eventDateInput.value = new Date().toISOString().slice(0, 10);
    save();
  });

  // Shopping
  document.getElementById("shoppingForm").addEventListener("submit", event => {
    event.preventDefault();
    const title = document.getElementById("shoppingTitle").value.trim();
    if (!title) return;
    data.shopping.push({ id: makeId(), title, done: false });
    event.target.reset();
    save();
  });

  // Budget
  document.getElementById("budgetForm").addEventListener("submit", event => {
    event.preventDefault();
    const label = document.getElementById("budgetLabel").value.trim();
    const amount = Number(document.getElementById("budgetAmount").value);
    if (!label || !Number.isFinite(amount) || amount <= 0) return;
    data.expenses.push({ id: makeId(), label, amount });
    event.target.reset();
    save();
  });

  function renderTasks() {
    const pending = data.tasks.filter(task => !task.done);
    document.getElementById("taskCount").textContent = pending.length;
    const home = document.getElementById("homeTasks");
    home.innerHTML = pending.length ? pending.slice(0, 4).map(task => `
      <div class="compact-item"><span class="compact-dot"></span><div><strong>${escapeHTML(task.title)}</strong><small>${escapeHTML(task.person)}</small></div></div>
    `).join("") : '<p class="empty-state">Aucune tâche en attente. Profitez-en !</p>';

    const list = document.getElementById("tasksList");
    list.innerHTML = data.tasks.length ? data.tasks.map(task => `
      <div class="item-row ${task.done ? "done" : ""}">
        <button class="check-button ${task.done ? "checked" : ""}" data-task-toggle="${task.id}" aria-label="Changer le statut">${task.done ? "✓" : ""}</button>
        <div class="item-main"><strong>${escapeHTML(task.title)}</strong><small>${escapeHTML(task.person)}</small></div>
        <button class="delete-button" data-delete="tasks" data-id="${task.id}" aria-label="Supprimer">×</button>
      </div>
    `).join("") : '<p class="empty-state">Aucune tâche pour le moment.</p>';
  }

  function renderEvents() {
    const sorted = [...data.events].sort((a, b) => a.date.localeCompare(b.date));
    document.getElementById("eventCount").textContent = sorted.length;
    const upcoming = sorted.filter(item => item.date >= new Date().toISOString().slice(0, 10));
    document.getElementById("homeEvents").innerHTML = upcoming.length ? upcoming.slice(0, 4).map(item => `
      <div class="compact-item"><span class="compact-dot"></span><div><strong>${escapeHTML(item.title)}</strong><small>${formatDate(item.date)} · ${escapeHTML(item.person)}</small></div></div>
    `).join("") : '<p class="empty-state">Aucun rendez-vous à venir.</p>';
    document.getElementById("eventsList").innerHTML = sorted.length ? sorted.map(item => `
      <div class="item-row"><div class="item-main"><strong>${escapeHTML(item.title)}</strong><small>${formatDate(item.date)} · ${escapeHTML(item.person)}</small></div><button class="delete-button" data-delete="events" data-id="${item.id}" aria-label="Supprimer">×</button></div>
    `).join("") : '<p class="empty-state">Aucun rendez-vous enregistré.</p>';
  }

  function renderShopping() {
    document.getElementById("shoppingCount").textContent = data.shopping.filter(item => !item.done).length;
    document.getElementById("shoppingList").innerHTML = data.shopping.length ? data.shopping.map(item => `
      <div class="item-row ${item.done ? "done" : ""}">
        <button class="check-button ${item.done ? "checked" : ""}" data-shopping-toggle="${item.id}" aria-label="Changer le statut">${item.done ? "✓" : ""}</button>
        <div class="item-main"><strong>${escapeHTML(item.title)}</strong></div>
        <button class="delete-button" data-delete="shopping" data-id="${item.id}" aria-label="Supprimer">×</button>
      </div>
    `).join("") : '<p class="empty-state">Votre liste est vide.</p>';
  }

  function renderBudget() {
    const total = data.expenses.reduce((sum, item) => sum + item.amount, 0);
    document.getElementById("budgetTotal").textContent = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(total);
    document.getElementById("budgetList").innerHTML = data.expenses.length ? data.expenses.map(item => `
      <div class="item-row"><div class="item-main"><strong>${escapeHTML(item.label)}</strong></div><strong>${new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(item.amount)}</strong><button class="delete-button" data-delete="expenses" data-id="${item.id}" aria-label="Supprimer">×</button></div>
    `).join("") : '<p class="empty-state">Aucune dépense saisie.</p>';
  }

  document.addEventListener("click", event => {
    const taskButton = event.target.closest("[data-task-toggle]");
    if (taskButton) {
      const item = data.tasks.find(task => task.id === taskButton.dataset.taskToggle);
      if (item) { item.done = !item.done; save(); }
    }
    const shoppingButton = event.target.closest("[data-shopping-toggle]");
    if (shoppingButton) {
      const item = data.shopping.find(product => product.id === shoppingButton.dataset.shoppingToggle);
      if (item) { item.done = !item.done; save(); }
    }
    const deleteButton = event.target.closest("[data-delete]");
    if (deleteButton) {
      const collection = deleteButton.dataset.delete;
      const id = deleteButton.dataset.id;
      if (Array.isArray(data[collection])) {
        data[collection] = data[collection].filter(item => item.id !== id);
        save();
      }
    }
  });

  function renderAll() {
    renderTasks();
    renderEvents();
    renderShopping();
    renderBudget();
  }

  renderAll();
})(); 
