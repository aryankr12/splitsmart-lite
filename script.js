const STORAGE_KEY = "splitsmart-lite";
const MAX_AMOUNT = 10000000;
const $ = (id) => document.getElementById(id);

let people = [];          // names in the current bill
let currentSplit = null;  // last calculated result, not yet saved
let history = loadHistory();

/* ---------- Money helpers (we work in paise = whole numbers) ---------- */

// Returns the amount in paise, or null if the text is not a valid amount
function parseAmount(text) {
  const clean = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const rupees = Number(clean);
  if (rupees <= 0 || rupees > MAX_AMOUNT) return null;
  return Math.round(rupees * 100);
}

// Equal shares; leftover paise go one each to the first few people
function splitShares(totalPaise, names) {
  const base = Math.floor(totalPaise / names.length);
  const extra = totalPaise % names.length;
  return names.map((name, i) => ({ name, paise: base + (i < extra ? 1 : 0) }));
}

function rupees(paise) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })
    .format(paise / 100);
}

/* ---------- Drawing the page ---------- */

// Creates an element safely (textContent never runs typed-in HTML)
function make(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function line(left, right) {
  const li = document.createElement("li");
  li.append(make("span", left), make("strong", right));
  return li;
}

function renderPeople() {
  const selected = $("payer").value;

  $("people").replaceChildren(...people.map((name) => {
    const li = document.createElement("li");
    const btn = make("button", name + " ✕");
    btn.type = "button";
    btn.setAttribute("aria-label", "Remove " + name);
    btn.onclick = () => {
      people = people.filter((p) => p !== name);
      renderPeople();
      inputChanged();
    };
    li.append(btn);
    return li;
  }));

  $("payer").replaceChildren(
    new Option("Select the payer", ""),
    ...people.map((name) => new Option(name, name))
  );
  if (people.includes(selected)) $("payer").value = selected;
}

function renderPreview() {
  const total = parseAmount($("amount").value);
  if (total === null || people.length === 0) {
    $("preview").replaceChildren(
      make("p", "Enter an amount and add people to print the bill.", "muted"));
    return;
  }
  const list = make("ul", "", "lines");
  list.append(...splitShares(total, people).map((s, i) =>
    line(`${i + 1}. ${s.name}`, rupees(s.paise))));
  const totalRow = make("ul", "", "lines total");
  totalRow.append(line("TOTAL", rupees(total)));
  $("preview").replaceChildren(
    make("h3", "SPLITSMART LITE"),
    make("p", $("bill-name").value.trim() || "Untitled bill", "center"),
    make("p", `Date: ${new Date().toLocaleDateString("en-IN")}`),
    make("p", `Paid by: ${$("payer").value || "Not selected"}`),
    make("p", `People: ${people.length}`),
    list, totalRow,
    make("p", "*** Thank you! ***", "center"));
}

// Any edit makes an earlier result out of date
function inputChanged() {
  currentSplit = null;
  $("result").hidden = true;
  $("error").textContent = "";
  renderPreview();
}

/* ---------- Actions ---------- */

function addPerson() {
  const name = $("person").value.trim();
  if (!name) return showError("Type a name before adding.");
  if (people.some((p) => p.toLowerCase() === name.toLowerCase())) {
    return showError(`${name} is already added.`);
  }
  people.push(name);
  $("person").value = "";
  $("person").focus();
  renderPeople();
  inputChanged();
}

function showError(message) {
  $("error").textContent = message;
}

function calculate(event) {
  event.preventDefault(); // stop the page from reloading
  const name = $("bill-name").value.trim();
  const total = parseAmount($("amount").value);
  const payer = $("payer").value;

  if (!name) return showError("Enter a bill name.");
  if (total === null) return showError("Enter an amount from 0.01 to 1,00,00,000, with up to 2 decimals.");
  if (people.length < 2) return showError("Add at least 2 people.");
  if (!payer) return showError("Select who paid.");

  showError("");
  currentSplit = {
    id: Date.now(),
    name,
    total,
    payer,
    shares: splitShares(total, people),
  };

  const debts = currentSplit.shares.filter((s) => s.name !== payer && s.paise > 0);
  $("owes").replaceChildren(
    ...debts.map((s) => line(`${s.name} owes ${payer}`, rupees(s.paise))));
  if (debts.length === 0) $("owes").append(line("Nobody owes anything", ""));
  $("result").hidden = false;
  $("save-btn").disabled = false;
  $("save-btn").textContent = "Save split";
}

function resetForm() {
  $("bill-form").reset();
  people = [];
  renderPeople();
  inputChanged();
}

/* ---------- History (localStorage) ---------- */

function loadHistory() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function storeHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    showError("Your browser blocked storage, so history won't survive a refresh.");
  }
}

function renderHistory() {
  $("empty").hidden = history.length > 0;
  $("history").replaceChildren(...history.map((item) => {
    const details = document.createElement("details");
    details.append(
      make("summary", `${item.name}: ${rupees(item.total)} (paid by ${item.payer})`),
      ...item.shares.map((s) => make("div",
        s.name === item.payer
          ? `${s.name}: own share ${rupees(s.paise)}`
          : `${s.name} owes ${rupees(s.paise)}`)));

    const del = make("button", "Delete");
    del.type = "button";
    del.onclick = () => {
      if (!confirm(`Delete "${item.name}"?`)) return;
      history = history.filter((h) => h.id !== item.id);
      storeHistory();
      renderHistory();
    };

    const li = document.createElement("li");
    li.append(details, del);
    return li;
  }));
}

function saveSplit() {
  if (!currentSplit) return;
  history.unshift(currentSplit); // newest first
  currentSplit = null;           // prevents saving twice
  $("save-btn").disabled = true;
  $("save-btn").textContent = "Saved";
  storeHistory();
  renderHistory();
}

/* ---------- Connect events and start ---------- */

$("bill-form").addEventListener("submit", calculate);
$("add-btn").addEventListener("click", addPerson);
$("person").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault(); // Enter adds a person instead of calculating
    addPerson();
  }
});
$("bill-name").addEventListener("input", inputChanged);
$("amount").addEventListener("input", inputChanged);
$("payer").addEventListener("change", inputChanged);
$("reset-btn").addEventListener("click", resetForm);
$("save-btn").addEventListener("click", saveSplit);

renderPeople();
renderPreview();
renderHistory();
