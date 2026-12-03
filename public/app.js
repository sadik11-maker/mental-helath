/* Hybrid learning check-in: frontend logic.
   Question wording and codes (Q5, Q20 ...) follow the survey. The codes must match
   the ones in api/model.json (see ITEM_MAP in train_model.py). */

const API_URL = "/api/predict";

const DEMOGRAPHICS = [
  { key: "Gender", label: "Gender", options: ["Male", "Female", "Prefer not to say"] },
  { key: "Age", label: "Age (in years)", type: "number", min: 16, max: 80 },
  { key: "Study_Year", label: "Current academic year", type: "buttons", options: ["1st Year", "2nd Year", "3rd Year", "4th Year", "Retina Admission Student"] },
];

/* Question codes (Q5, Q6 ...) match the survey and the trained model. */
const QUESTIONS = {
  Academic: [
    ["Q5", "I can understand course materials effectively in hybrid classes."],
    ["Q6", "Hybrid learning helps me achieve my academic goals."],
    ["Q9", "I receive sufficient academic support from instructors."],
  ],
  Behavioral: [
    ["Q10", "I actively participate in class discussions."],
    ["Q12", "I stay focused during online sessions."],
    ["Q14", "I manage my study schedule effectively."],
  ],
  Technology: [
    ["Q15", "I have reliable internet access for online classes."],
    ["Q17", "The learning platform is easy to use."],
    ["Q18", "Technical problems rarely interrupt my learning."],
  ],
  "Mental health": [
    ["Q20", "I often feel stressed because of academic activities."],
    ["Q22", "I feel motivated to participate in hybrid learning."],
    ["Q25", "I feel emotionally well while participating in hybrid learning."],
  ],
};

const STEPS = [
  { title: "About you", lead: "Three quick details. They have only a small effect on the result.", kind: "profile" },
  { title: "Academic", lead: "How far do you agree with each statement?", kind: "likert", group: "Academic" },
  { title: "Behavioral", lead: "Think about a typical week.", kind: "likert", group: "Behavioral" },
  { title: "Technology", lead: "Think about the tools you use to learn.", kind: "likert", group: "Technology" },
  { title: "Mental health", lead: "Answer honestly. There are no right answers.", kind: "likert", group: "Mental health" },
];

const ITEM_TEXT = Object.fromEntries(Object.values(QUESTIONS).flat());
const LEVEL_COLORS = ["#b4417a", "#d27aa4", "#8b97b3", "#5fb3a5", "#1d8a79"];

const answers = {};
let step = 0;

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && n.append(c));
  return n;
};

/* ---------- progress rail ---------- */
function renderSteps(active) {
  const list = $("steps");
  list.replaceChildren();
  STEPS.forEach((s, i) => {
    const state = i < active ? "done" : i === active ? "current" : "";
    const li = el("li", { class: state });
    li.append(el("span", { class: "dot", text: i < active ? "✓" : String(i + 1) }), el("span", { text: s.title }));
    if (state === "current") li.setAttribute("aria-current", "step");
    list.append(li);
  });
}

/* ---------- question controls ---------- */
function numberQuestion(d) {
  const input = el("input", { type: "number", id: d.key, name: d.key, min: d.min, max: d.max, inputmode: "numeric", "aria-describedby": d.key + "-hint" });
  input.value = answers[d.key] ?? "";
  input.addEventListener("input", () => {
    answers[d.key] = input.value;
    if (validAge(input.value)) input.closest(".q").classList.remove("missing");
  });
  return el("div", { class: "q", "data-key": d.key },
    el("label", { class: "q-label", for: d.key, text: d.label }),
    el("div", { class: "select-wrap" }, input),
    el("span", { class: "q-hint", id: d.key + "-hint", text: `Enter an age between ${d.min} and ${d.max}.` }));
}
const validAge = (v) => /^\d+$/.test(String(v)) && +v >= 16 && +v <= 80;

function buttonQuestion(d) {
  const group = el("div", { class: "choices" });
  d.options.forEach((o) => {
    const input = el("input", { type: "radio", name: d.key, value: o });
    if (answers[d.key] === o) input.checked = true;
    input.addEventListener("change", () => {
      answers[d.key] = o;
      input.closest(".q").classList.remove("missing");
    });
    group.append(el("label", {}, input, el("span", { text: o })));
  });
  return el("div", { class: "q", "data-key": d.key },
    el("fieldset", {}, el("legend", { text: d.label }), group,
      el("span", { class: "q-hint", text: "Choose one option to continue." })));
}

function profileQuestion(d) {
  if (d.type === "number") return numberQuestion(d);
  if (d.type === "buttons") return buttonQuestion(d);
  const sel = el("select", { id: d.key, name: d.key, "aria-describedby": d.key + "-hint" });
  sel.append(el("option", { value: "", text: "Choose one" }));
  d.options.forEach((o) => sel.append(el("option", { value: o, text: o })));
  sel.value = answers[d.key] || "";
  sel.addEventListener("change", () => {
    answers[d.key] = sel.value;
    sel.closest(".q").classList.remove("missing");
  });
  return el("div", { class: "q", "data-key": d.key },
    el("label", { class: "q-label", for: d.key, text: d.label }),
    el("div", { class: "select-wrap" }, sel),
    el("span", { class: "q-hint", id: d.key + "-hint", text: "Choose an option to continue." }));
}

function likertQuestion([code, text]) {
  const wrap = el("fieldset", {});
  wrap.append(el("legend", { text }));
  const scale = el("div", { class: "scale" });
  for (let v = 1; v <= 5; v++) {
    const input = el("input", { type: "radio", name: code, value: String(v), "aria-label": `${v} of 5` });
    if (String(answers[code]) === String(v)) input.checked = true;
    input.addEventListener("change", () => {
      answers[code] = v;
      input.closest(".q").classList.remove("missing");
    });
    scale.append(el("label", {}, input, el("span", { text: String(v) })));
  }
  wrap.append(scale,
    el("div", { class: "ends", "aria-hidden": "true" }, el("span", { text: "Strongly disagree" }), el("span", { text: "Strongly agree" })),
    el("span", { class: "q-hint", text: "Pick a number from 1 to 5." }));
  return el("div", { class: "q", "data-key": code }, wrap);
}

/* ---------- form flow ---------- */
function stepKeys(s) {
  return s.kind === "profile" ? DEMOGRAPHICS.map((d) => d.key) : QUESTIONS[s.group].map((q) => q[0]);
}

function renderForm() {
  const s = STEPS[step];
  renderSteps(step);
  $("result-view").hidden = true;
  const view = $("form-view");
  view.hidden = false;
  view.replaceChildren();

  const list = el("div", { class: "questions" });
  if (s.kind === "profile") DEMOGRAPHICS.forEach((d) => list.append(profileQuestion(d)));
  else QUESTIONS[s.group].forEach((q) => list.append(likertQuestion(q)));

  const back = el("button", { class: "btn", type: "button", text: "Back" });
  back.addEventListener("click", () => { step--; renderForm(); focusStage(); });
  const last = step === STEPS.length - 1;
  const next = el("button", { class: "btn primary", type: "button", id: "next", text: last ? "See my result" : "Next" });
  next.addEventListener("click", () => (last ? submit() : advance()));

  const actions = el("div", { class: "actions" });
  if (step > 0) actions.append(back);
  actions.append(next);

  view.append(el("div", { class: "card" },
    el("h2", { text: s.title }), el("p", { class: "lead", text: s.lead }),
    list, el("div", { id: "form-error", role: "alert" }), actions));
  view.oninput = () => { const box = $("form-error"); if (box) box.replaceChildren(); };
}

function focusStage() { $("main").focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }

function missingKeys() {
  return stepKeys(STEPS[step]).filter((k) =>
    k === "Age" ? !validAge(answers[k]) : answers[k] === undefined || answers[k] === "");
}

function advance() {
  const missing = missingKeys();
  if (missing.length) return flagMissing(missing);
  step++; renderForm(); focusStage();
}

function flagMissing(missing) {
  document.querySelectorAll(".q").forEach((q) => q.classList.toggle("missing", missing.includes(q.dataset.key)));
  const first = document.querySelector(".q.missing");
  if (first) first.scrollIntoView({ block: "center", behavior: "smooth" });
  const box = $("form-error");
  if (box) box.replaceChildren(el("p", { class: "error", text: `Answer the ${missing.length === 1 ? "highlighted question" : missing.length + " highlighted questions"} to continue.` }));
}

/* ---------- API ---------- */
async function submit() {
  const missing = missingKeys();
  if (missing.length) return flagMissing(missing);

  const btn = $("next");
  btn.disabled = true;
  btn.textContent = "Working it out…";
  $("form-error").replaceChildren();
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answers),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "The server could not work out a result.");
    renderResult(data);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "See my result";
    const msg = err instanceof TypeError
      ? "Could not reach the server. Check your connection and try again."
      : err.message;
    $("form-error").replaceChildren(el("p", { class: "error", text: msg }));
  }
}

/* ---------- result ---------- */
const pct = (p) => Math.round(p * 100) + "%";
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(1);

function renderResult(r) {
  renderSteps(STEPS.length);
  $("form-view").hidden = true;
  const view = $("result-view");
  view.hidden = false;
  view.replaceChildren();

  // probability columns
  const maxP = Math.max(...r.probabilities.map((p) => p.probability));
  const spread = el("div", { class: "spread", role: "img",
    "aria-label": "Chance of each satisfaction level: " + r.probabilities.map((p) => `${p.label} ${pct(p.probability)}`).join(", ") });
  const labels = el("div", { class: "spread-labels", "aria-hidden": "true" });
  r.probabilities.forEach((p, i) => {
    const top = p.level === r.level;
    const bar = el("div", { class: "bar", style: `--c:${LEVEL_COLORS[i]};height:0` });
    spread.append(el("div", { class: "col" + (top ? " top" : "") }, el("span", { class: "pct", text: pct(p.probability) }), bar));
    labels.append(el("span", { class: top ? "top" : "", text: p.label }));
    requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.height = Math.max(4, (p.probability / maxP) * 78) + "%"; }));
  });

  // diverging bars
  const maxAbs = Math.max(1, ...r.groups.map((g) => Math.abs(g.impact)));
  const diverge = el("div", { class: "diverge" });
  r.groups.forEach((g) => {
    const dir = g.impact >= 0 ? "up" : "down";
    const fill = el("div", { class: "fill " + dir });
    diverge.append(el("div", { class: "drow" },
      el("span", { class: "name", text: g.group }),
      el("div", { class: "track" }, fill),
      el("span", { class: "val " + dir, text: signed(g.impact) })));
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = (Math.abs(g.impact) / maxAbs) * 50 + "%"; }));
  });
  const axis = el("div", { class: "axis", "aria-hidden": "true" }, el("span"),
    el("div", {}, el("span", { text: "Lowers satisfaction" }), el("span", { text: "Raises satisfaction" })), el("span"));

  // individual answers
  const drivers = el("ul", { class: "drivers" });
  r.top_items.forEach((d) => {
    const dir = d.impact >= 0 ? "up" : "down";
    drivers.append(el("li", {},
      el("div", {}, el("p", { text: ITEM_TEXT[d.item] || d.item }),
        el("p", { class: "tag", text: `You answered ${answers[d.item]} of 5` })),
      el("span", { class: "chip " + dir, text: signed(d.impact) })));
  });

  // model comparison (accuracy on the same held-out test records)
  const cmpRows = (r.comparison || []).map((c) => {
    const fill = el("div", { class: "cmp-fill" + (c.used_for_prediction ? " main" : ""), style: "width:0" });
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = c.accuracy * 100 + "%"; }));
    return el("div", { class: "cmp-row" },
      el("span", { class: "name", text: c.name }),
      el("div", { class: "cmp-track" }, fill),
      el("span", { class: "cmp-val", text: pct(c.accuracy) }),
      el("span", { class: "cmp-sub", text: `F1 ${c.macro_f1.toFixed(2)} · within one level ${pct(c.within_one)}${c.used_for_prediction ? " · used for your result" : ""}` }));
  });
  const compare = cmpRows.length
    ? el("div", { class: "section" },
        el("h3", { text: "How other models did" }),
        el("p", { class: "lead", text: `Accuracy on the same ${r.model.n_test} held-out records. Only the highlighted model produced your result.` }),
        el("div", { class: "cmp" }, cmpRows))
    : null;

  const m = r.model;
  const wellbeing = r.groups.find((g) => g.group === "Mental health");
  const care = wellbeing && wellbeing.impact < -1
    ? el("div", { class: "care" }, el("strong", { text: "Your wellbeing answers pulled the result down." }),
        el("p", { text: "If hybrid learning is weighing on you, talking to a counsellor, a teacher or someone you trust can help. This tool cannot assess your health." }))
    : null;

  const again = el("button", { class: "btn", type: "button", text: "Change my answers" });
  again.addEventListener("click", () => { step = 0; renderForm(); focusStage(); });
  const reset = el("button", { class: "btn primary", type: "button", text: "Start over" });
  reset.addEventListener("click", () => { Object.keys(answers).forEach((k) => delete answers[k]); step = 0; renderForm(); focusStage(); });

  view.append(el("div", { class: "card" },
    el("p", { class: "verdict" }, el("small", { text: "Most likely satisfaction with hybrid learning" }), r.label),
    spread, labels,
    el("div", { class: "section" },
      el("h3", { text: "What shaped this" }),
      el("p", { class: "lead", text: "Each bar shows how that area moved the result compared with an average student in the training data." }),
      diverge, axis),
    el("div", { class: "section" },
      el("h3", { text: "Answers that mattered most" }), drivers),
    compare,
    care,
    el("div", { class: "actions" }, again, reset),
    el("p", { class: "fine", text:
      `Estimated by an ordinal logistic regression model. ` +
      `On ${m.n_test} held-out records it picked the exact level ${pct(m.test_accuracy)} of the time and was within one level ${pct(m.test_within_one)} of the time. ` +
      `Use it as an illustration, not as a diagnosis or a clinical tool.` }),
    ...(r.notes || []).map((n) => el("p", { class: "fine", text: n }))));
  focusStage();
}

renderForm();
