// ============================================================
// app.js - Lógica principal de GastoChat
// ============================================================

(function () {
  "use strict";

  // ---------- Constantes ----------
  const STORAGE_KEY = "gastochat_expenses_v1";
  const CATEGORIES_KEY = "gastochat_categories_v1";
  const THEME_KEY = "gastochat_theme_v1";
  const ONBOARD_KEY = "gastochat_onboarded_v1";

  const DEFAULT_CATEGORIES = [
    { name: "Comida", color: "#D98E2B", icon: "🍔", keywords: [] },
    { name: "Transporte", color: "#3D7AB5", icon: "🚌", keywords: [] },
    { name: "Salud", color: "#C0463C", icon: "💊", keywords: [] },
    { name: "Hogar", color: "#6A9F58", icon: "🏠", keywords: [] },
    { name: "Entretenimiento", color: "#9B5DE5", icon: "🎬", keywords: [] },
    { name: "Ropa", color: "#E07A9B", icon: "👕", keywords: [] },
    { name: "Educación", color: "#3FA796", icon: "📚", keywords: [] },
    { name: "Otros", color: "#9AA39C", icon: "📦", keywords: [] }
  ];

  const CATEGORY_ICONS = {
    "Comida": "🍔", "Transporte": "🚌", "Salud": "💊", "Hogar": "🏠",
    "Entretenimiento": "🎬", "Ropa": "👕", "Educación": "📚", "Otros": "📦"
  };

  // ---------- Estado ----------
  let expenses = [];      // [{id, amount, category, description, raw, date(ISOString)}]
  let categories = [];    // [{name, color, icon, keywords}]
  let editingId = null;
  let pendingDelete = null; // {type:'expense'|'category', id/name}

  // ---------- Elementos ----------
  const $ = (sel) => document.querySelector(sel);
  const chatEl = $("#chat");
  const inputForm = $("#inputbar");
  const textInput = $("#text-input");
  const toastEl = $("#toast");

  // ============================================================
  // Persistencia (localStorage)
  // ============================================================
  function loadExpenses() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      expenses = raw ? JSON.parse(raw) : [];
    } catch (e) { expenses = []; }
  }
  function saveExpenses() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses));
  }
  function loadCategories() {
    try {
      const raw = localStorage.getItem(CATEGORIES_KEY);
      categories = raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
    } catch (e) { categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)); }
  }
  function saveCategories() {
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));
  }

  function getCategoryMeta(name) {
    return categories.find(c => c.name === name) || { name, color: "#9AA39C", icon: "📦" };
  }
  function categoryNames() {
    return categories.map(c => c.name);
  }

  // ============================================================
  // Utilidades
  // ============================================================
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function fmtMoney(n) {
    const sign = n < 0 ? "-" : "";
    return sign + "$" + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function fmtTime(date) {
    return date.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  }
  function fmtDateLong(date) {
    return date.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
  }
  function fmtDateShort(date) {
    return date.toLocaleDateString("es", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
  function startOfDay(d) {
    const x = new Date(d); x.setHours(0, 0, 0, 0); return x;
  }
  function endOfDay(d) {
    const x = new Date(d); x.setHours(23, 59, 59, 999); return x;
  }
  function startOfWeek(d) {
    const x = startOfDay(d);
    const day = x.getDay(); // 0 = domingo
    const diff = day; // domingo como inicio de semana
    x.setDate(x.getDate() - diff);
    return x;
  }
  function startOfMonth(d) {
    return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  }
  function endOfMonth(d) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  }
  function showToast(msg, ms = 2200) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove("show"), ms);
  }
  function scrollToBottom() {
    requestAnimationFrame(() => { chatEl.scrollTop = chatEl.scrollHeight; });
  }

  // ============================================================
  // Render de mensajes en el chat
  // ============================================================
  let lastRenderedDay = null;

  function maybeInsertDayDivider(date) {
    const dayKey = date.toDateString();
    if (dayKey !== lastRenderedDay) {
      const div = document.createElement("div");
      div.className = "day-divider";
      const today = new Date();
      if (isSameDay(date, today)) {
        div.textContent = "Hoy";
      } else {
        const yest = new Date(today); yest.setDate(yest.getDate() - 1);
        div.textContent = isSameDay(date, yest) ? "Ayer" : fmtDateLong(date);
      }
      chatEl.appendChild(div);
      lastRenderedDay = dayKey;
    }
  }

  function addUserMessage(text, date = new Date(), insertDivider = true) {
    if (insertDivider) maybeInsertDayDivider(date);
    const wrap = document.createElement("div");
    wrap.className = "msg user";
    wrap.innerHTML = `<div class="bubble"></div><div class="time"></div>`;
    wrap.querySelector(".bubble").textContent = text;
    wrap.querySelector(".time").textContent = fmtTime(date);
    chatEl.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function addBotMessage(node, date = new Date()) {
    const wrap = document.createElement("div");
    wrap.className = "msg bot";
    const bubble = document.createElement("div");
    if (typeof node === "string") {
      bubble.className = "bubble";
      bubble.textContent = node;
    } else {
      bubble.appendChild(node);
      if (!node.classList.contains("receipt") && !node.classList.contains("report-card")) {
        bubble.className = "bubble";
      }
    }
    const time = document.createElement("div");
    time.className = "time";
    time.textContent = fmtTime(date);
    wrap.appendChild(bubble);
    wrap.appendChild(time);
    chatEl.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  // ============================================================
  // Construcción del "recibo" para un gasto registrado
  // ============================================================
  function buildReceipt(expense) {
    const meta = getCategoryMeta(expense.category);
    const container = document.createElement("div");
    container.className = "receipt";
    container.dataset.id = expense.id;

    const date = new Date(expense.date);

    container.innerHTML = `
      <div class="r-row">
        <span class="r-label">Gasto registrado</span>
        <span class="r-cat">${meta.icon} ${escapeHtml(expense.category)}</span>
      </div>
      <hr>
      <div class="r-row">
        <span class="r-label">${escapeHtml(expense.description)}</span>
      </div>
      <div class="r-row">
        <span class="r-label">${fmtDateShort(date)} · ${fmtTime(date)}</span>
        <span class="r-amount">${fmtMoney(expense.amount)}</span>
      </div>
      <div class="r-actions">
        <button class="edit-btn" type="button">✏️ Editar</button>
        <button class="delete-btn danger" type="button">🗑️ Eliminar</button>
      </div>
    `;

    container.querySelector(".edit-btn").addEventListener("click", () => openEditModal(expense.id));
    container.querySelector(".delete-btn").addEventListener("click", () => {
      pendingDelete = { type: "expense", id: expense.id };
      $("#confirm-title").textContent = "¿Eliminar este gasto?";
      $("#confirm-text").textContent = `${expense.description} — ${fmtMoney(expense.amount)}`;
      openModal("#confirm-overlay");
    });

    return container;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // ============================================================
  // Manejo del envío de mensajes
  // ============================================================
  inputForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleUserInput();
  });

  textInput.addEventListener("input", () => {
    textInput.style.height = "auto";
    textInput.style.height = Math.min(textInput.scrollHeight, 120) + "px";
  });

  textInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleUserInput();
    }
  });

  document.querySelectorAll("#suggestions .chip").forEach(chip => {
    chip.addEventListener("click", () => {
      textInput.value = chip.dataset.text;
      handleUserInput();
    });
  });

  function handleUserInput() {
    const text = textInput.value.trim();
    if (!text) return;
    const now = new Date();

    addUserMessage(text, now);
    textInput.value = "";
    textInput.style.height = "auto";

    // ¿Es una consulta o un registro de gasto?
    if (NLP.isQuery(text)) {
      handleQuery(text, now);
      return;
    }

    const parsed = NLP.parseExpense(text, categories);
    if (!parsed) {
      // No se detectó monto -> intentar como consulta, si no, pedir aclaración
      const queryResult = NLP.parseQuery(text, categoryNames());
      if (/\d/.test(text) === false) {
        // sin números, probablemente sea una pregunta o saludo
        respondToFallback(text, now);
        return;
      }
      addBotMessage(
        "No logré identificar el monto 🤔. Intenta algo como: \"Gasté 12 en almuerzo\" o \"Compré pan por 5\".",
        now
      );
      return;
    }

    const expense = {
      id: uid(),
      amount: parsed.amount,
      category: parsed.category,
      description: parsed.description,
      raw: parsed.raw,
      date: now.toISOString()
    };
    expenses.push(expense);
    saveExpenses();

    setTimeout(() => {
      const receipt = buildReceipt(expense);
      addBotMessage(receipt, new Date());
      showToast(`Guardado: ${fmtMoney(expense.amount)} en ${expense.category}`);
    }, 150);
  }

  function respondToFallback(text, now) {
    const t = NLP.normalize(text);
    setTimeout(() => {
      let reply;
      if (/^(hola|buenas|hey|hi|holi)/.test(t)) {
        reply = "¡Hola! 👋 Cuéntame tus gastos como si me hablaras por chat. Por ejemplo: \"Gasté 5 en café\" o \"Compré pan por 3\".\n\nTambién puedes preguntarme cosas como \"¿Cuánto gasté hoy?\" o \"Muéstrame mis gastos de comida\".";
      } else if (/gracias/.test(t)) {
        reply = "¡De nada! Aquí estaré cuando necesites registrar otro gasto. 🙂";
      } else {
        reply = "No estoy segura de haber entendido 🤔. Puedes registrar un gasto (ej: \"Gasté 10 en gasolina\") o preguntarme algo como \"¿Cuánto gasté este mes?\".";
      }
      addBotMessage(reply, new Date());
    }, 150);
  }

  // ============================================================
  // Reconocimiento de voz (Web Speech API) - "Mantén presionado para hablar"
  // ============================================================
  const micBtn = $("#mic-btn");
  const listeningOverlay = $("#listening-overlay");
  const listeningTranscript = $("#listening-transcript");

  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let isRecording = false;
  let recordingCancelled = false;
  let finalTranscript = "";
  let touchStartY = 0;
  const CANCEL_SWIPE_DISTANCE = 80; // px hacia arriba para cancelar

  if (!SpeechRecognitionAPI) {
    micBtn.classList.add("unsupported");
    micBtn.title = "Reconocimiento de voz no disponible en este navegador";
  } else {
    recognition = new SpeechRecognitionAPI();
    recognition.lang = "es-ES";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interim = "";
      finalTranscript = "";
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      listeningTranscript.textContent = (finalTranscript + interim).trim();
    };

    recognition.onerror = (event) => {
      stopRecordingUI();
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        showToast("Permite el acceso al micrófono para usar esta función 🎤");
      } else if (event.error === "no-speech") {
        showToast("No escuché nada. Intenta de nuevo.");
      } else if (event.error === "network") {
        showToast("El reconocimiento de voz necesita conexión a internet 📶");
      } else {
        showToast("No pude escuchar el audio. Intenta de nuevo.");
      }
      isRecording = false;
    };

    recognition.onend = () => {
      if (isRecording) {
        // se detuvo solo (silencio prolongado); procesar lo que se haya capturado
        finishRecording();
      }
    };
  }

  function startRecording() {
    if (!recognition || isRecording) return;

    // Solicitar el foco fuera del textarea para que no se abra el teclado encima
    textInput.blur();

    finalTranscript = "";
    recordingCancelled = false;
    listeningTranscript.textContent = "";

    try {
      recognition.start();
    } catch (e) {
      // recognition ya estaba activo; reiniciar
      try { recognition.stop(); } catch (_) {}
      return;
    }

    isRecording = true;
    micBtn.classList.add("recording");
    listeningOverlay.classList.add("show");
  }

  function stopRecordingUI() {
    micBtn.classList.remove("recording");
    listeningOverlay.classList.remove("show");
    listeningTranscript.textContent = "";
  }

  function finishRecording() {
    if (!isRecording) return;
    isRecording = false;
    stopRecordingUI();

    if (recordingCancelled) {
      recordingCancelled = false;
      return;
    }

    const text = finalTranscript.trim();
    if (!text) {
      showToast("No escuché nada. Intenta de nuevo.");
      return;
    }

    // Colocar el texto reconocido en el input y enviarlo automáticamente
    textInput.value = text;
    handleUserInput();
  }

  function cancelRecording() {
    if (!isRecording) return;
    recordingCancelled = true;
    isRecording = false;
    stopRecordingUI();
    try { recognition.stop(); } catch (_) {}
    showToast("Grabación cancelada");
  }

  // --- Eventos de presión (touch y mouse, para compatibilidad de escritorio) ---
  micBtn.addEventListener("touchstart", (e) => {
    if (!recognition) {
      showToast("Tu navegador no soporta reconocimiento de voz. Prueba en Chrome para Android.");
      return;
    }
    e.preventDefault();
    touchStartY = e.touches[0].clientY;
    startRecording();
  }, { passive: false });

  micBtn.addEventListener("touchmove", (e) => {
    if (!isRecording) return;
    const deltaY = touchStartY - e.touches[0].clientY;
    if (deltaY > CANCEL_SWIPE_DISTANCE) {
      listeningOverlay.querySelector(".listening-text").textContent = "Suelta para cancelar";
      listeningOverlay.querySelector(".mic-circle").style.background = "var(--muted)";
    } else {
      listeningOverlay.querySelector(".listening-text").textContent = "Escuchando...";
      listeningOverlay.querySelector(".mic-circle").style.background = "var(--danger)";
    }
  }, { passive: true });

  micBtn.addEventListener("touchend", (e) => {
    if (!isRecording) return;
    const deltaY = touchStartY - (e.changedTouches[0]?.clientY ?? touchStartY);
    if (deltaY > CANCEL_SWIPE_DISTANCE) {
      cancelRecording();
    } else {
      try { recognition.stop(); } catch (_) {}
      finishRecording();
    }
    listeningOverlay.querySelector(".listening-text").textContent = "Escuchando...";
    listeningOverlay.querySelector(".mic-circle").style.background = "var(--danger)";
  });

  // --- Soporte de mouse (pruebas en escritorio) ---
  micBtn.addEventListener("mousedown", (e) => {
    if (!recognition) {
      showToast("Tu navegador no soporta reconocimiento de voz. Prueba en Chrome para Android.");
      return;
    }
    e.preventDefault();
    startRecording();
  });
  micBtn.addEventListener("mouseup", () => {
    if (!isRecording) return;
    try { recognition.stop(); } catch (_) {}
    finishRecording();
  });
  micBtn.addEventListener("mouseleave", () => {
    if (isRecording) cancelRecording();
  });


  function handleQuery(text, now) {
    const q = NLP.parseQuery(text, categoryNames());

    setTimeout(() => {
      switch (q.type) {
        case "total":
          respondTotal(q.period, now);
          break;
        case "top_category":
          respondExtremeCategory(q.period, "top", now);
          break;
        case "bottom_category":
          respondExtremeCategory(q.period, "bottom", now);
          break;
        case "percentage":
          respondPercentage(q.category, q.period, now);
          break;
        case "category_detail":
          respondCategoryDetail(q.category, q.period, now);
          break;
        case "report":
          if (q.period === "custom") {
            openModal("#custom-report-overlay");
          } else {
            respondReport(q.period, now);
          }
          break;
        default:
          respondReport("month", now);
      }
    }, 150);
  }

  function filterByPeriod(period, customRange) {
    const now = new Date();
    let from, to, label;

    switch (period) {
      case "today":
        from = startOfDay(now); to = endOfDay(now); label = "Hoy";
        break;
      case "yesterday": {
        const y = new Date(now); y.setDate(y.getDate() - 1);
        from = startOfDay(y); to = endOfDay(y); label = "Ayer";
        break;
      }
      case "week":
        from = startOfWeek(now); to = endOfDay(now); label = "Esta semana";
        break;
      case "month":
        from = startOfMonth(now); to = endOfDay(now); label = "Este mes";
        break;
      case "custom":
        from = customRange.from; to = customRange.to;
        label = `${fmtDateShort(from)} – ${fmtDateShort(to)}`;
        break;
      case "all":
      default:
        from = new Date(0); to = endOfDay(now); label = "En total";
        break;
    }

    const filtered = expenses.filter(e => {
      const d = new Date(e.date);
      return d >= from && d <= to;
    });

    return { filtered, from, to, label };
  }

  function respondTotal(period, now) {
    const { filtered, label } = filterByPeriod(period);
    const total = filtered.reduce((s, e) => s + e.amount, 0);

    if (filtered.length === 0) {
      addBotMessage(buildEmptyCard(`No registré ningún gasto ${period === "all" ? "" : "para " + label.toLowerCase()}.`), now);
      return;
    }

    const card = document.createElement("div");
    card.className = "report-card";
    let extra = "";
    if (period === "week" || period === "month") {
      const days = period === "week" ? 7 : daysElapsedInMonth(now);
      const avg = total / days;
      extra = `<div class="report-sub">Promedio diario: ${fmtMoney(avg)} (sobre ${days} día${days === 1 ? "" : "s"})</div>`;
    }
    card.innerHTML = `
      <h3>${label}</h3>
      <div class="report-sub">${filtered.length} gasto${filtered.length === 1 ? "" : "s"} registrado${filtered.length === 1 ? "" : "s"}</div>
      <div class="report-total" style="margin-top:6px; border-top:none; padding-top:0;">
        <span class="lbl">Total gastado</span>
        <span class="val">${fmtMoney(total)}</span>
      </div>
      ${extra}
    `;
    addBotMessage(card, now);
  }

  function daysElapsedInMonth(now) {
    return now.getDate(); // día del mes actual = días transcurridos
  }

  function respondExtremeCategory(period, which, now) {
    const { filtered, label } = filterByPeriod(period || "month");
    if (filtered.length === 0) {
      addBotMessage(buildEmptyCard(`No tengo gastos registrados ${period ? "para " + label.toLowerCase() : "todavía"}.`), now);
      return;
    }
    const totals = groupByCategory(filtered);
    const sorted = Object.entries(totals).sort((a, b) => which === "top" ? b[1] - a[1] : a[1] - b[1]);
    const [catName, amount] = sorted[0];
    const grandTotal = filtered.reduce((s, e) => s + e.amount, 0);
    const pct = (amount / grandTotal) * 100;
    const meta = getCategoryMeta(catName);

    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <h3>${which === "top" ? "Mayor gasto" : "Menor gasto"} ${period ? "· " + label : ""}</h3>
      <div class="report-sub">Categoría ${which === "top" ? "con más" : "con menos"} gasto</div>
      <div class="report-total" style="border-top:none; padding-top:6px;">
        <span class="lbl">${meta.icon} ${escapeHtml(catName)}</span>
        <span class="val">${fmtMoney(amount)}</span>
      </div>
      <div class="report-sub" style="margin-top:4px;">Representa el ${pct.toFixed(1)}% del total (${fmtMoney(grandTotal)})</div>
    `;
    addBotMessage(card, now);
  }

  function respondPercentage(category, period, now) {
    const { filtered, label } = filterByPeriod(period || "month");
    const grandTotal = filtered.reduce((s, e) => s + e.amount, 0);
    const catTotal = filtered.filter(e => e.category === category).reduce((s, e) => s + e.amount, 0);

    if (grandTotal === 0) {
      addBotMessage(buildEmptyCard("Todavía no hay gastos registrados para calcular porcentajes."), now);
      return;
    }
    const pct = (catTotal / grandTotal) * 100;
    const meta = getCategoryMeta(category);
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `
      <h3>${meta.icon} ${escapeHtml(category)} ${period ? "· " + label : ""}</h3>
      <div class="report-total" style="border-top:none; padding-top:6px;">
        <span class="lbl">Porcentaje del total</span>
        <span class="val">${pct.toFixed(1)}%</span>
      </div>
      <div class="report-sub" style="margin-top:4px;">${fmtMoney(catTotal)} de ${fmtMoney(grandTotal)} en total</div>
    `;
    addBotMessage(card, now);
  }

  function respondCategoryDetail(category, period, now) {
    const { filtered, label } = filterByPeriod(period || "all");
    const items = filtered.filter(e => e.category === category).sort((a, b) => new Date(b.date) - new Date(a.date));

    if (items.length === 0) {
      addBotMessage(buildEmptyCard(`No tienes gastos en "${category}"${period ? " para " + label.toLowerCase() : ""}.`), now);
      return;
    }
    const total = items.reduce((s, e) => s + e.amount, 0);
    const meta = getCategoryMeta(category);

    const card = document.createElement("div");
    card.className = "report-card";

    const rowsHtml = items.slice(0, 12).map(e => {
      const d = new Date(e.date);
      return `<div class="expense-row">
        <div>
          <div class="er-desc">${escapeHtml(e.description)}</div>
          <div class="er-meta">${fmtDateShort(d)} · ${fmtTime(d)}</div>
        </div>
        <div class="er-amount">${fmtMoney(e.amount)}</div>
      </div>`;
    }).join("");

    card.innerHTML = `
      <h3>${meta.icon} ${escapeHtml(category)}</h3>
      <div class="report-sub">${items.length} gasto${items.length === 1 ? "" : "s"}${period ? " · " + label : ""}</div>
      <div class="expense-list">${rowsHtml}</div>
      ${items.length > 12 ? `<div class="report-sub" style="margin-top:6px;">... y ${items.length - 12} más</div>` : ""}
      <div class="report-total">
        <span class="lbl">Total en ${escapeHtml(category)}</span>
        <span class="val">${fmtMoney(total)}</span>
      </div>
    `;
    addBotMessage(card, now);
  }

  function groupByCategory(items) {
    const totals = {};
    for (const e of items) {
      totals[e.category] = (totals[e.category] || 0) + e.amount;
    }
    return totals;
  }

  function buildEmptyCard(text) {
    const card = document.createElement("div");
    card.className = "report-card";
    card.innerHTML = `<div class="report-sub" style="margin:0; font-size:13.5px; color:var(--ink);">${escapeHtml(text)}</div>`;
    return card;
  }

  // ============================================================
  // Reporte completo con gráfico de pastel
  // ============================================================
  function respondReport(period, now, customRange) {
    const { filtered, label, from, to } = filterByPeriod(period, customRange);

    if (filtered.length === 0) {
      addBotMessage(buildEmptyCard(`No hay gastos registrados ${period === "custom" ? "en ese rango" : "para " + label.toLowerCase()}.`), now);
      return;
    }

    const totals = groupByCategory(filtered);
    const grandTotal = filtered.reduce((s, e) => s + e.amount, 0);
    const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);

    const card = document.createElement("div");
    card.className = "report-card";

    const title = document.createElement("h3");
    title.textContent = `Reporte · ${label}`;
    card.appendChild(title);

    const sub = document.createElement("div");
    sub.className = "report-sub";
    sub.textContent = `${filtered.length} gasto${filtered.length === 1 ? "" : "s"} · ${fmtDateShort(from)} a ${fmtDateShort(to)}`;
    card.appendChild(sub);

    // Pie chart (SVG)
    const chartWrap = document.createElement("div");
    chartWrap.className = "chart-wrap";
    chartWrap.appendChild(buildPieChart(sorted, grandTotal));
    card.appendChild(chartWrap);

    // Legend / resumen textual
    const legend = document.createElement("div");
    legend.className = "legend";
    sorted.forEach(([catName, amount]) => {
      const meta = getCategoryMeta(catName);
      const pct = (amount / grandTotal) * 100;
      const row = document.createElement("div");
      row.className = "legend-row";
      row.innerHTML = `
        <span class="legend-dot" style="background:${meta.color}"></span>
        <span class="legend-name">${meta.icon} ${escapeHtml(catName)}</span>
        <span class="legend-pct">${pct.toFixed(1)}%</span>
        <span class="legend-val">${fmtMoney(amount)}</span>
      `;
      legend.appendChild(row);
    });
    card.appendChild(legend);

    // Total
    const totalRow = document.createElement("div");
    totalRow.className = "report-total";
    totalRow.innerHTML = `<span class="lbl">Total gastado</span><span class="val">${fmtMoney(grandTotal)}</span>`;
    card.appendChild(totalRow);

    // Promedio diario para periodos con duración conocida
    let days = null;
    if (period === "week") days = 7;
    else if (period === "month") days = daysElapsedInMonth(now);
    else if (period === "custom") days = Math.max(1, Math.round((to - from) / 86400000) + 1);
    if (days) {
      const avgRow = document.createElement("div");
      avgRow.className = "report-sub";
      avgRow.style.marginTop = "6px";
      avgRow.textContent = `Promedio diario: ${fmtMoney(grandTotal / days)}`;
      card.appendChild(avgRow);
    }

    addBotMessage(card, now);
  }

  // SVG pie chart
  function buildPieChart(sortedEntries, total) {
    const size = 180;
    const radius = size / 2;
    const cx = radius, cy = radius;

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", size);
    svg.setAttribute("height", size);
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);

    let startAngle = -Math.PI / 2; // empezar arriba

    if (sortedEntries.length === 1) {
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", cx);
      circle.setAttribute("cy", cy);
      circle.setAttribute("r", radius);
      circle.setAttribute("fill", getCategoryMeta(sortedEntries[0][0]).color);
      svg.appendChild(circle);
    } else {
      sortedEntries.forEach(([catName, amount]) => {
        const fraction = amount / total;
        const endAngle = startAngle + fraction * 2 * Math.PI;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const x1 = cx + radius * Math.cos(startAngle);
        const y1 = cy + radius * Math.sin(startAngle);
        const x2 = cx + radius * Math.cos(endAngle);
        const y2 = cy + radius * Math.sin(endAngle);
        const largeArc = (endAngle - startAngle) > Math.PI ? 1 : 0;
        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        path.setAttribute("d", d);
        path.setAttribute("fill", getCategoryMeta(catName).color);
        path.setAttribute("stroke", "var(--paper)");
        path.setAttribute("stroke-width", "1.5");
        svg.appendChild(path);
        startAngle = endAngle;
      });
    }

    // Donut hole with total in the center
    const hole = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    hole.setAttribute("cx", cx);
    hole.setAttribute("cy", cy);
    hole.setAttribute("r", radius * 0.56);
    hole.setAttribute("fill", getComputedStyle(document.body).getPropertyValue("--paper") || "#fff");
    svg.appendChild(hole);

    const text1 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text1.setAttribute("x", cx);
    text1.setAttribute("y", cy - 4);
    text1.setAttribute("text-anchor", "middle");
    text1.setAttribute("font-size", "10");
    text1.setAttribute("fill", "currentColor");
    text1.setAttribute("font-family", "var(--font-body)");
    text1.setAttribute("opacity", "0.6");
    text1.textContent = "TOTAL";
    svg.appendChild(text1);

    const text2 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text2.setAttribute("x", cx);
    text2.setAttribute("y", cy + 14);
    text2.setAttribute("text-anchor", "middle");
    text2.setAttribute("font-size", "15");
    text2.setAttribute("font-weight", "700");
    text2.setAttribute("fill", "currentColor");
    text2.setAttribute("font-family", "var(--font-mono)");
    text2.textContent = fmtMoney(total);
    svg.appendChild(text2);

    svg.style.color = "var(--ink)";
    return svg;
  }

  // ============================================================
  // Edición / eliminación de gastos
  // ============================================================
  function openEditModal(id) {
    const exp = expenses.find(e => e.id === id);
    if (!exp) return;
    editingId = id;
    $("#edit-desc").value = exp.description;
    $("#edit-amount").value = exp.amount;
    populateCategorySelect($("#edit-category"), exp.category);
    openModal("#edit-modal-overlay");
  }

  function populateCategorySelect(select, selected) {
    select.innerHTML = "";
    categories.forEach(c => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = `${c.icon} ${c.name}`;
      if (c.name === selected) opt.selected = true;
      select.appendChild(opt);
    });
  }

  $("#edit-save").addEventListener("click", () => {
    const exp = expenses.find(e => e.id === editingId);
    if (!exp) return closeModal("#edit-modal-overlay");

    const newDesc = $("#edit-desc").value.trim() || exp.description;
    const newAmount = parseFloat($("#edit-amount").value);
    const newCategory = $("#edit-category").value;

    if (isNaN(newAmount) || newAmount <= 0) {
      showToast("Ingresa un monto válido");
      return;
    }

    exp.description = newDesc;
    exp.amount = Math.round(newAmount * 100) / 100;
    exp.category = newCategory;
    saveExpenses();
    closeModal("#edit-modal-overlay");
    showToast("Gasto actualizado ✅");

    // Actualizar el recibo visible si existe
    const receiptEl = document.querySelector(`.receipt[data-id="${exp.id}"]`);
    if (receiptEl) {
      const newReceipt = buildReceipt(exp);
      receiptEl.replaceWith(newReceipt);
    }
  });

  $("#edit-cancel").addEventListener("click", () => closeModal("#edit-modal-overlay"));

  $("#confirm-ok").addEventListener("click", () => {
    if (!pendingDelete) return closeModal("#confirm-overlay");

    if (pendingDelete.type === "expense") {
      expenses = expenses.filter(e => e.id !== pendingDelete.id);
      saveExpenses();
      const receiptEl = document.querySelector(`.receipt[data-id="${pendingDelete.id}"]`);
      if (receiptEl) {
        const wrap = receiptEl.closest(".msg");
        if (wrap) wrap.remove();
      }
      showToast("Gasto eliminado");
    } else if (pendingDelete.type === "category") {
      categories = categories.filter(c => c.name !== pendingDelete.name);
      saveCategories();
      renderCategoryList();
      showToast("Categoría eliminada");
    }
    pendingDelete = null;
    closeModal("#confirm-overlay");
  });
  $("#confirm-cancel").addEventListener("click", () => { pendingDelete = null; closeModal("#confirm-overlay"); });

  // ============================================================
  // Modales / Drawer helpers
  // ============================================================
  function openModal(sel) { $(sel).classList.add("open"); }
  function closeModal(sel) { $(sel).classList.remove("open"); }

  document.querySelectorAll(".modal-overlay").forEach(ov => {
    ov.addEventListener("click", (e) => {
      if (e.target === ov) ov.classList.remove("open");
    });
  });

  const drawer = $("#drawer");
  const overlay = $("#overlay");
  $("#menu-toggle").addEventListener("click", () => {
    drawer.classList.add("open");
    overlay.classList.add("open");
    renderCategoryList();
  });
  $("#drawer-close").addEventListener("click", closeDrawer);
  overlay.addEventListener("click", closeDrawer);
  function closeDrawer() {
    drawer.classList.remove("open");
    overlay.classList.remove("open");
  }

  // ============================================================
  // Tema (oscuro / claro)
  // ============================================================
  function applyTheme(theme) {
    document.body.setAttribute("data-theme", theme);
    $("#theme-toggle").textContent = theme === "dark" ? "☀️" : "🌙";
    $("#dark-toggle").checked = theme === "dark";
    localStorage.setItem(THEME_KEY, theme);
  }
  $("#theme-toggle").addEventListener("click", () => {
    const current = document.body.getAttribute("data-theme");
    applyTheme(current === "dark" ? "light" : "dark");
  });
  $("#dark-toggle").addEventListener("change", (e) => {
    applyTheme(e.target.checked ? "dark" : "light");
  });

  // ============================================================
  // Categorías personalizadas
  // ============================================================
  function renderCategoryList() {
    const list = $("#cat-list");
    list.innerHTML = "";
    categories.forEach(c => {
      const pill = document.createElement("div");
      pill.className = "cat-pill";
      pill.innerHTML = `<span>${c.icon} ${escapeHtml(c.name)}</span>`;
      // No permitir borrar categorías base "Otros" para evitar quedarse sin fallback
      if (c.name !== "Otros") {
        const btn = document.createElement("button");
        btn.textContent = "✕";
        btn.title = "Eliminar categoría";
        btn.addEventListener("click", () => {
          pendingDelete = { type: "category", name: c.name };
          $("#confirm-title").textContent = "¿Eliminar categoría?";
          $("#confirm-text").textContent = `"${c.name}" — los gastos existentes con esta categoría se mantendrán, pero ya no podrás elegirla para nuevos gastos.`;
          openModal("#confirm-overlay");
        });
        pill.appendChild(btn);
      }
      list.appendChild(pill);
    });
  }

  const PALETTE = ["#D98E2B","#3D7AB5","#C0463C","#6A9F58","#9B5DE5","#E07A9B","#3FA796","#9AA39C","#E5635A","#4B8B9F","#B07BC9","#7FA650"];

  $("#add-cat-btn").addEventListener("click", addCustomCategory);
  $("#new-cat-name").addEventListener("keydown", (e) => { if (e.key === "Enter") addCustomCategory(); });

  function addCustomCategory() {
    const input = $("#new-cat-name");
    const name = input.value.trim();
    if (!name) return;
    if (categories.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      showToast("Esa categoría ya existe");
      return;
    }
    const color = PALETTE[categories.length % PALETTE.length];
    categories.push({ name, color, icon: "🏷️", keywords: [] });
    saveCategories();
    renderCategoryList();
    input.value = "";
    showToast(`Categoría "${name}" agregada`);
  }

  // ============================================================
  // Exportar / Importar (CSV y JSON)
  // ============================================================
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 200);
  }

  function csvEscape(val) {
    const s = String(val ?? "");
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  $("#export-csv").addEventListener("click", () => {
    if (expenses.length === 0) { showToast("No hay gastos para exportar"); return; }
    const header = ["fecha", "hora", "descripcion", "categoria", "monto_usd"];
    const rows = expenses
      .slice()
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .map(e => {
        const d = new Date(e.date);
        return [
          d.toISOString().slice(0, 10),
          d.toTimeString().slice(0, 5),
          e.description,
          e.category,
          e.amount.toFixed(2)
        ].map(csvEscape).join(",");
      });
    const csv = [header.join(","), ...rows].join("\n");
    downloadFile(`gastochat_${new Date().toISOString().slice(0,10)}.csv`, "\ufeff" + csv, "text/csv;charset=utf-8;");
    showToast("CSV exportado ✅");
    closeDrawer();
  });

  $("#export-json").addEventListener("click", () => {
    const backup = {
      version: 1,
      exportedAt: new Date().toISOString(),
      expenses,
      categories
    };
    downloadFile(`gastochat_backup_${new Date().toISOString().slice(0,10)}.json`, JSON.stringify(backup, null, 2), "application/json");
    showToast("Respaldo creado ✅");
    closeDrawer();
  });

  $("#import-data").addEventListener("click", () => $("#file-input").click());

  $("#file-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        if (file.name.toLowerCase().endsWith(".json")) {
          importJSON(ev.target.result);
        } else {
          importCSV(ev.target.result);
        }
      } catch (err) {
        showToast("Error al importar el archivo");
        console.error(err);
      }
    };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  });

  function importJSON(text) {
    const data = JSON.parse(text);
    if (!data.expenses) throw new Error("Formato inválido");

    let added = 0;
    const existingIds = new Set(expenses.map(e => e.id));
    data.expenses.forEach(e => {
      if (!e.id || existingIds.has(e.id)) e = { ...e, id: uid() };
      if (typeof e.amount === "number" && e.category && e.date) {
        expenses.push({
          id: e.id,
          amount: e.amount,
          category: e.category,
          description: e.description || e.category,
          raw: e.raw || "",
          date: e.date
        });
        added++;
      }
    });

    if (Array.isArray(data.categories)) {
      const existingNames = new Set(categories.map(c => c.name));
      data.categories.forEach(c => {
        if (!existingNames.has(c.name)) {
          categories.push(c);
          existingNames.add(c.name);
        }
      });
      saveCategories();
      renderCategoryList();
    }

    saveExpenses();
    expenses.sort((a, b) => new Date(a.date) - new Date(b.date));
    rebuildChatFromHistory();
    showToast(`Importados ${added} gastos ✅`);
    closeDrawer();
  }

  function importCSV(text) {
    const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim().length);
    if (lines.length < 2) throw new Error("CSV vacío");

    const header = parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());
    const idxFecha = header.indexOf("fecha");
    const idxHora = header.indexOf("hora");
    const idxDesc = header.indexOf("descripcion");
    const idxCat = header.indexOf("categoria");
    const idxMonto = header.indexOf("monto_usd");

    if (idxFecha === -1 || idxMonto === -1) throw new Error("Encabezados no reconocidos");

    let added = 0;
    const existingCatNames = new Set(categories.map(c => c.name));

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCSVLine(lines[i]);
      if (cols.length < 2) continue;
      const fecha = cols[idxFecha];
      const hora = idxHora !== -1 ? cols[idxHora] : "00:00";
      const desc = idxDesc !== -1 ? cols[idxDesc] : "Gasto importado";
      const cat = idxCat !== -1 ? cols[idxCat] : "Otros";
      const monto = parseFloat(cols[idxMonto]);
      if (isNaN(monto)) continue;

      const isoDate = new Date(`${fecha}T${hora || "00:00"}:00`);
      if (isNaN(isoDate.getTime())) continue;

      if (cat && !existingCatNames.has(cat)) {
        categories.push({ name: cat, color: PALETTE[categories.length % PALETTE.length], icon: "🏷️", keywords: [] });
        existingCatNames.add(cat);
      }

      expenses.push({
        id: uid(),
        amount: Math.round(monto * 100) / 100,
        category: cat || "Otros",
        description: desc || "Gasto importado",
        raw: "",
        date: isoDate.toISOString()
      });
      added++;
    }

    saveExpenses();
    saveCategories();
    expenses.sort((a, b) => new Date(a.date) - new Date(b.date));
    renderCategoryList();
    rebuildChatFromHistory();
    showToast(`Importados ${added} gastos desde CSV ✅`);
    closeDrawer();
  }

  function parseCSVLine(line) {
    const result = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ",") { result.push(cur); cur = ""; }
        else cur += ch;
      }
    }
    result.push(cur);
    return result;
  }

  // ============================================================
  // Borrar todos los datos
  // ============================================================
  $("#clear-data").addEventListener("click", () => {
    pendingDelete = { type: "clear-all" };
    $("#confirm-title").textContent = "¿Borrar todos los datos?";
    $("#confirm-text").textContent = "Se eliminarán todos tus gastos y categorías personalizadas. Esta acción no se puede deshacer. Considera exportar un respaldo antes.";
    openModal("#confirm-overlay");
  });

  // extender el handler de confirmación para clear-all
  const originalConfirmHandler = $("#confirm-ok");
  originalConfirmHandler.addEventListener("click", () => {
    if (pendingDelete && pendingDelete.type === "clear-all") {
      expenses = [];
      categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      saveExpenses();
      saveCategories();
      pendingDelete = null;
      closeModal("#confirm-overlay");
      closeDrawer();
      chatEl.innerHTML = "";
      lastRenderedDay = null;
      showWelcome();
      showToast("Datos eliminados");
    }
  });

  // ============================================================
  // Reporte personalizado por rango de fechas
  // ============================================================
  $("#custom-report-btn").addEventListener("click", () => {
    closeDrawer();
    const today = new Date().toISOString().slice(0, 10);
    $("#custom-from").value = $("#custom-from").value || today;
    $("#custom-to").value = $("#custom-to").value || today;
    openModal("#custom-report-overlay");
  });
  $("#custom-cancel").addEventListener("click", () => closeModal("#custom-report-overlay"));
  $("#custom-generate").addEventListener("click", () => {
    const fromVal = $("#custom-from").value;
    const toVal = $("#custom-to").value;
    if (!fromVal || !toVal) { showToast("Selecciona ambas fechas"); return; }
    const from = startOfDay(new Date(fromVal + "T00:00:00"));
    const to = endOfDay(new Date(toVal + "T00:00:00"));
    if (from > to) { showToast("La fecha inicial debe ser anterior a la final"); return; }

    closeModal("#custom-report-overlay");
    const now = new Date();
    addUserMessage(`Reporte del ${fmtDateShort(from)} al ${fmtDateShort(to)}`, now);
    setTimeout(() => respondReport("custom", now, { from, to }), 150);
  });

  // ============================================================
  // PWA: instalación
  // ============================================================
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $("#install-btn").style.display = "flex";
  });
  $("#install-btn").addEventListener("click", async () => {
    if (!deferredPrompt) {
      showToast("Usa el menú del navegador → 'Agregar a pantalla de inicio'");
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") showToast("¡Instalando GastoChat! 📲");
    deferredPrompt = null;
    $("#install-btn").style.display = "none";
  });
  window.addEventListener("appinstalled", () => {
    $("#install-btn").style.display = "none";
  });

  // Registrar Service Worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // ============================================================
  // Reconstrucción del historial de chat al cargar
  // ============================================================
  function rebuildChatFromHistory() {
    chatEl.innerHTML = "";
    lastRenderedDay = null;

    if (expenses.length === 0) {
      showWelcome();
      return;
    }

    const sorted = expenses.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
    // Mostrar máximo los últimos 60 para no saturar el DOM en historiales largos
    const toShow = sorted.slice(-60);

    toShow.forEach(exp => {
      const date = new Date(exp.date);
      maybeInsertDayDivider(date);
      addUserMessage(exp.raw || exp.description, date, false);
      addBotMessage(buildReceipt(exp), date);
    });

    if (sorted.length > toShow.length) {
      const note = document.createElement("div");
      note.className = "day-divider";
      note.textContent = `${sorted.length - toShow.length} gastos anteriores no mostrados (sigue en tus reportes)`;
      chatEl.insertBefore(note, chatEl.firstChild);
    }

    scrollToBottom();
  }

  function showWelcome() {
    const welcomeText =
`¡Hola! 👋 Soy GastoChat, tu asistente de gastos personales.

Cuéntame qué compraste, como si me escribieras un mensaje:
• "Gasté 5 en café"
• "Compré pan por 3"
• "Almorcé y gasté 8"

También puedes mantener presionado el botón 🎤 y decírmelo en voz alta.

Pregúntame cosas como:
• "¿Cuánto gasté hoy?"
• "¿En qué he gastado más?"
• "Muéstrame un reporte"

Todo se guarda en tu teléfono, sin internet. 🔒`;
    addBotMessage(welcomeText, new Date());
  }

  // ============================================================
  // Inicialización
  // ============================================================
  function init() {
    loadCategories();
    loadExpenses();

    const savedTheme = localStorage.getItem(THEME_KEY) ||
      (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    applyTheme(savedTheme);

    renderCategoryList();
    rebuildChatFromHistory();

    // Actualizar subtítulo con total de hoy
    updateHeaderSub();
  }

  function updateHeaderSub() {
    const { filtered } = filterByPeriod("today");
    const total = filtered.reduce((s, e) => s + e.amount, 0);
    if (total > 0) {
      $("#header-sub").textContent = `Hoy: ${fmtMoney(total)} en ${filtered.length} gasto${filtered.length === 1 ? "" : "s"}`;
    } else {
      $("#header-sub").textContent = "Escribe tu gasto o pregúntame algo";
    }
  }

  // recalcular subtítulo después de cada gasto guardado
  const _origSaveExpenses = saveExpenses;
  saveExpenses = function () {
    _origSaveExpenses();
    updateHeaderSub();
  };

  init();
})();
