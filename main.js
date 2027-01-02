"use strict";
// Lowpoint Rate: the hourly and day rate a freelancer needs to hit an income goal, from a ```rate code block.
const obsidian = require("obsidian");

const SVGNS = "http://www.w3.org/2000/svg";
const PCT_KEYS = ["tax", "billable"];
const AMT_KEYS = ["income", "expenses", "weeks off", "hours per week", "hours per day", "current rate"];
const ALIASES = { "take home": "income", "target income": "income", "goal": "income", "costs": "expenses", "expense": "expenses", "business costs": "expenses",
  "tax rate": "tax", "holidays": "weeks off", "vacation": "weeks off", "weeks off per year": "weeks off", "hours": "hours per week", "billable share": "billable",
  "utilization": "billable", "day": "hours per day", "rate": "current rate", "my rate": "current rate" };

function num(v) { if (typeof v === "number") return isFinite(v) ? v : NaN; const x = parseFloat(String(v == null ? "" : v).replace(/[,\s%$]/g, "")); return isFinite(x) ? x : NaN; }
function key(k) { k = String(k).toLowerCase().trim().replace(/\s+/g, " "); return ALIASES[k] || k; }

// "billable 70%" sets, "billable +10%" adds points; "income 100000" sets, "income +10%" scales, "weeks off +2" adds.
function parseChanges(txt) {
  const out = [], errs = [];
  String(txt).split(",").map((x) => x.trim()).filter(Boolean).forEach((part) => {
    const m = /^([a-z ]+?)\s+([+-]?)\s*([\d.,]+)\s*(%?)$/i.exec(part);
    if (!m) { errs.push(part); return; }
    const k = key(m[1]);
    if (PCT_KEYS.indexOf(k) < 0 && AMT_KEYS.indexOf(k) < 0) { errs.push(part); return; }
    out.push({ k: k, sign: m[2], v: num(m[3]), pct: m[4] === "%" });
  });
  return { changes: out, errs: errs };
}

function apply(s, changes) {
  const q = Object.assign({}, s);
  (changes || []).forEach((c) => {
    if (PCT_KEYS.indexOf(c.k) >= 0) { const v = c.v / 100; q[c.k] = c.sign === "+" ? q[c.k] + v : c.sign === "-" ? q[c.k] - v : v; }
    else if (c.sign && c.pct) q[c.k] = q[c.k] * (1 + (c.sign === "-" ? -c.v : c.v) / 100);
    else q[c.k] = c.sign === "+" ? q[c.k] + c.v : c.sign === "-" ? q[c.k] - c.v : c.v;
  });
  q.tax = Math.min(0.95, Math.max(0, q.tax)); q.billable = Math.min(1, Math.max(0.01, q.billable));
  q["weeks off"] = Math.min(51, Math.max(0, q["weeks off"])); q["hours per week"] = Math.max(1, q["hours per week"]); q["hours per day"] = Math.max(1, q["hours per day"]);
  q.income = Math.max(0, q.income); q.expenses = Math.max(0, q.expenses);
  return q;
}

function parseBlock(src) {
  const s = { currency: "", income: NaN, expenses: 0, tax: 0, "weeks off": 6, "hours per week": 40, billable: 0.6, "hours per day": 8, "current rate": NaN, costs: [], scen: [] }, errors = [];
  let costLines = 0;
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, "").trim();
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    const parts = line.split("|").map((x) => x.trim());
    if (/^scenario$/i.test(parts[0])) {
      if (parts.length < 3) { errors.push((i + 1) + ": expected scenario | name | billable 70%, income +10%"); return; }
      const p = parseChanges(parts.slice(2).join(","));
      if (p.errs.length) errors.push((i + 1) + ": not understood in scenario: " + p.errs.join(", ").slice(0, 60));
      s.scen.push({ name: parts[1] || "Scenario", changes: p.changes });
      return;
    }
    if (/^cost$/i.test(parts[0])) {
      const m = /^([\d.,]+)\s*(monthly|a month|per month|\/month|\/mo|yearly|a year|per year|\/year)?$/i.exec(parts[1] || "");
      if (!m) { errors.push((i + 1) + ": expected cost | 59 monthly | name  or  cost | 1200 | name"); return; }
      const a = num(m[1]) * (m[2] && /mo/i.test(m[2]) ? 12 : 1);
      s.costs.push({ name: parts[2] || "Cost", year: a }); costLines += a;
      return;
    }
    const m = /^([a-z ]+?)\s*:\s*(.+)$/i.exec(line);
    if (!m) { errors.push((i + 1) + ": not understood: " + line.slice(0, 60)); return; }
    const k = key(m[1]), v = m[2].trim();
    if (k === "currency") { s.currency = v.slice(0, 6); return; }
    const n = num(v);
    if (isNaN(n)) { errors.push((i + 1) + ": expected a number for " + k); return; }
    if (PCT_KEYS.indexOf(k) >= 0) { s[k] = /%/.test(v) || n > 1 ? n / 100 : n; return; }
    if (AMT_KEYS.indexOf(k) >= 0) { s[k] = Math.max(0, n); return; }
    errors.push((i + 1) + ": unknown setting: " + m[1].slice(0, 30));
  });
  s.expenses += costLines;
  if (isNaN(s.income)) { errors.push("add income: the yearly take home pay you want"); s.income = 0; }
  return { state: apply(s, []), errors: errors };
}

function calc(s0, changes) {
  const s = apply(s0, changes);
  const weeks = 52 - s["weeks off"], hours = weeks * s["hours per week"] * s.billable;
  const beforeTax = s.income / (1 - s.tax), revenue = beforeTax + s.expenses;
  const hourly = hours > 0 ? revenue / hours : null, daily = hourly === null ? null : hourly * s["hours per day"];
  const r = { s: s, weeks: weeks, hours: hours, hoursWeek: weeks > 0 ? hours / weeks : 0, beforeTax: beforeTax, revenue: revenue, hourly: hourly, daily: daily,
    monthly: revenue / 12, current: null };
  const cr = s["current rate"];
  if (!isNaN(cr) && cr > 0) {
    const rev = cr * hours, profit = rev - s.expenses, take = profit > 0 ? profit * (1 - s.tax) : profit;
    r.current = { rate: cr, revenue: rev, takeHome: take, pctOfGoal: s.income > 0 ? take / s.income : null, hoursNeeded: revenue / cr, hoursNeededWeek: weeks > 0 ? revenue / cr / weeks : null };
  }
  return r;
}

// What lowers your rate: each change alone (bill 10 points more, 2 fewer weeks off, 5 more hours a week, drop each cost). Lowest rate first.
function levers(s) {
  const out = [];
  if (s.billable <= 0.9) out.push({ name: "Bill 10 points more of your hours (" + pc(s.billable) + " to " + pc(s.billable + 0.1) + ")", ch: [{ k: "billable", sign: "+", v: 10, pct: true }] });
  if (s["weeks off"] >= 2) out.push({ name: "Take 2 fewer weeks off", ch: [{ k: "weeks off", sign: "-", v: 2, pct: false }] });
  out.push({ name: "Work 5 more hours a week", ch: [{ k: "hours per week", sign: "+", v: 5, pct: false }] });
  s.costs.forEach((c) => { if (c.year > 0) out.push({ name: "Drop " + c.name, ch: [{ k: "expenses", sign: "-", v: c.year, pct: false }] }); });
  const kk = (x) => (x.r.hourly === null ? Infinity : x.r.hourly);
  return out.map((x) => ({ name: x.name, r: calc(s, x.ch) })).sort((a, b) => kk(a) - kk(b));
}

function fmt(n, d) { if (n === null || n === undefined || !isFinite(n)) return "n/a"; d = d || 0; const p = Math.pow(10, d), v = Math.round(Math.abs(n) * p) / p;
  const t = v.toFixed(d).split("."); return (n < 0 && v !== 0 ? "-" : "") + t[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (t[1] ? "." + t[1] : ""); }
function up(x) { return x === null || x === undefined ? null : Math.ceil(x - 1e-9); }
function pc(x) { return x === null || x === undefined || !isFinite(x) ? "n/a" : fmt(x * 100, 0) + "%"; }

function svg(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs).forEach((k) => e.setAttribute(k, String(attrs[k]))); if (parent) parent.appendChild(e); return e; }

function drawChart(el, cases, current) {
  const rowH = 30, w = 1000, left = 170, h = cases.length * rowH + 10;
  let max = current > 0 ? current : 0; cases.forEach((c) => { if (c[1].hourly > max) max = c[1].hourly; }); max = (max || 1) * 1.12;
  const g = svg("svg", { viewBox: "0 0 " + w + " " + h, class: "lr-chart", role: "img", "aria-label": "Hourly rate needed per case" }, el);
  cases.forEach((c, k) => {
    const y = 5 + k * rowH, bw = (w - left - 70) * ((c[1].hourly || 0) / max);
    const t = svg("text", { x: left - 8, y: y + 19, class: "lr-label", "text-anchor": "end" }, g); t.textContent = c[0].slice(0, 20);
    svg("rect", { x: left, y: y + 4, width: Math.max(1, bw), height: rowH - 10, rx: 4, class: "lr-bar" + (current > 0 && c[1].hourly > current ? " lr-over" : "") }, g);
    const v = svg("text", { x: left + bw + 6, y: y + 19, class: "lr-val" }, g); v.textContent = fmt(up(c[1].hourly));
  });
  if (current > 0) { const x = left + (w - left - 70) * (current / max); svg("line", { x1: x, x2: x, y1: 0, y2: h, class: "lr-current" }, g); }
}

function render(src, el, ctx, plugin) {
  const p = parseBlock(src), s = p.state, cur = s.currency ? s.currency + " " : "";
  const base = calc(s), cases = [["Base", base]].concat(s.scen.map((x) => [x.name, calc(s, x.changes)]));
  const box = el.createDiv({ cls: "lr-box" });
  const head = box.createDiv({ cls: "lr-head" });
  head.createDiv({ cls: "lr-big", text: "Charge at least " + cur + fmt(base.hourly === null ? null : Math.ceil(base.hourly - 1e-9)) + " an hour (" + cur + fmt(base.daily === null ? null : Math.ceil(base.daily - 1e-9)) + " a day)" });
  const bits = ["To take home " + cur + fmt(s.income) + " a year after " + pc(s.tax) + " tax and " + cur + fmt(s.expenses) + " of costs, you need " + cur + fmt(base.revenue) + " in revenue (" + cur + fmt(base.monthly) + " a month) from " + fmt(base.hours) + " billable hours (" + fmt(base.hoursWeek, 1) + " a week over " + fmt(base.weeks) + " working weeks)."];
  if (base.current) {
    const c = base.current;
    bits.push("At your current " + cur + fmt(c.rate, 0) + " an hour you take home " + cur + fmt(c.takeHome) + " (" + pc(c.pctOfGoal) + " of your goal)" +
      (c.rate < base.hourly ? "; to reach the goal at that rate you would bill " + fmt(c.hoursNeededWeek, 1) + " hours a week." : "."));
  }
  head.createDiv({ cls: "lr-lines", text: bits.join(" ") });
  drawChart(box, cases, base.current ? base.current.rate : 0);
  if (base.current) box.createDiv({ cls: "lr-note", text: "Dashed line: your current rate. Amber bars are above it." });
  const tblHead = ["Case", "Hourly", "Day", "Billable hours", "Revenue needed", "Per month"].concat(base.current ? ["Take home at current rate"] : []);
  const tblRows = cases.map((c) => [c[0], fmt(up(c[1].hourly)), fmt(up(c[1].daily)), fmt(c[1].hours), fmt(c[1].revenue), fmt(c[1].monthly)].concat(base.current ? [c[1].current ? fmt(c[1].current.takeHome) : "n/a"] : []));
  const t = box.createEl("table", { cls: "lr-table" });
  const hr = t.createEl("thead").createEl("tr"); tblHead.forEach((x) => hr.createEl("th", { text: x }));
  const tb = t.createEl("tbody"); tblRows.forEach((row, k) => { const tr = tb.createEl("tr", { cls: k === 0 ? "lr-base" : "" }); row.forEach((x) => tr.createEl("td", { text: x })); });
  if (s.costs.length) { const det = box.createEl("details"); det.createEl("summary", { text: "Costs per year (" + cur + fmt(s.expenses) + ")" }); s.costs.forEach((c) => det.createDiv({ cls: "lr-note", text: c.name + ": " + cur + fmt(c.year) })); }
  const lv = base.hourly === null ? [] : levers(s);
  const lvHead = ["Change (alone)", "Hourly", "Day", "Lower by"];
  const lvRows = lv.map((x) => [x.name, fmt(up(x.r.hourly)), fmt(up(x.r.daily)), fmt(up(base.hourly) - up(x.r.hourly))]);
  if (lv.length && lv[0].r.hourly !== null && up(lv[0].r.hourly) < up(base.hourly)) {
    const lb = box.createDiv({ cls: "lr-levers" });
    lb.createEl("strong", { text: "What lowers your rate" });
    lb.createDiv({ cls: "lr-levers-head", text: "Your best single change lowers the rate you need from " + cur + fmt(up(base.hourly)) + " to " + cur + fmt(up(lv[0].r.hourly)) + " an hour, with the same take home pay. " + lv.length + " changes tried." });
    if (plugin && plugin.settings.pro) {
      const lt = lb.createEl("table", { cls: "lr-table" });
      const lh = lt.createEl("thead").createEl("tr"); lvHead.forEach((x) => lh.createEl("th", { text: x }));
      const lbody = lt.createEl("tbody"); lvRows.forEach((row) => { const tr = lbody.createEl("tr"); row.forEach((x) => tr.createEl("td", { text: x })); });
    } else if (plugin) {
      const sb = lb.createEl("button", { text: "See which change and all " + lv.length + " (Pro)" });
      sb.onclick = () => new ProModal(plugin.app, plugin).open();
    }
  }
  proBar(plugin, box, ctx, "rate", () => "**" + head.firstChild.textContent + "**\n\n" + bits.join(" ") + "\n\n" + mdTable(tblHead, tblRows) + "\n" + (lvRows.length ? "\n**What lowers your rate** (each change alone)\n\n" + mdTable(lvHead, lvRows) + "\n" : ""),
    () => csvText(tblHead, cases.map((c) => [c[0], Math.round(c[1].hourly * 100) / 100, Math.round(c[1].daily), Math.round(c[1].hours), Math.round(c[1].revenue), Math.round(c[1].monthly)].concat(base.current ? [c[1].current ? Math.round(c[1].current.takeHome) : ""] : []))));
  box.createDiv({ cls: "lr-note", text: "Revenue needed = take home / (1 - tax) + costs. Billable hours = (52 - weeks off) x hours per week x billable share. Tax is a simple flat share of profit; check your own tax rules." });
  if (p.errors.length) { const er = box.createDiv({ cls: "lr-errors" }); er.createEl("strong", { text: "Lines skipped" }); p.errors.forEach((x) => er.createDiv({ text: "Line " + x })); }
}

// ---- Lowpoint Pro (optional, paid): license check + Copy as Markdown + Export CSV ----
const PRO_PRODUCT_ID = "SwUTTnDUFGDDcmzZxdZ3Jw==";
const PRO_URL = "https://machinebout.gumroad.com/l/lowpoint-pro-obsidian";
const PRO_DEFAULTS = { licenseKey: "", pro: false };

async function verifyLicense(key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, msg: "Paste the license key from your receipt first." };
  try {
    const r = await obsidian.requestUrl({
      url: "https://api.gumroad.com/v2/licenses/verify",
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: "product_id=" + encodeURIComponent(PRO_PRODUCT_ID) + "&license_key=" + encodeURIComponent(k) + "&increment_uses_count=false",
      throw: false
    });
    let j = null;
    try { j = r.json; } catch (e) { j = null; }
    const p = j && j.purchase;
    if (j && j.success && p && !p.refunded && !p.chargebacked && !p.disputed) return { ok: true, msg: "Pro is on. Thank you!" };
    return { ok: false, msg: "This key was not accepted. Check it against your receipt email." };
  } catch (e) {
    return { ok: false, msg: "Could not reach the license check. Are you online?" };
  }
}

function mdTable(head, rows) {
  const esc = (v) => String(v).replace(/\|/g, "\\|");
  return ["| " + head.map(esc).join(" | ") + " |", "|" + head.map(() => " --- |").join(""), ...rows.map((r) => "| " + r.map(esc).join(" | ") + " |")].join("\n");
}

function csvText(head, rows) {
  const q = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n") + "\n";
}

class ProModal extends obsidian.Modal {
  constructor(app, plugin) { super(app); this.plugin = plugin; }
  onOpen() {
    const c = this.contentEl;
    c.createEl("h3", { text: "Lowpoint Pro" });
    c.createEl("p", { text: "Pro shows which change lowers the rate you need most (billable share, weeks off, hours, each cost, one at a time). " + "Pro adds Copy as Markdown (summary and tables ready to paste into an update, email or review note) and Export CSV (opens in Excel or Google Sheets) under every Lowpoint block, plus 6 ready money notes. One license key, paid once, works in every Lowpoint plugin (Rate, MRR, Runway, Break Even, Cash Flow)." });
    const a = c.createEl("a", { text: "Get a license key (paid, US$12)", href: PRO_URL });
    a.setAttr("target", "_blank");
    c.createEl("p", { text: "Already have a key? Paste it here. It is checked once with Gumroad's license service; nothing else is sent." });
    const inp = c.createEl("input", { type: "text", placeholder: "License key" });
    inp.style.width = "100%";
    const msg = c.createDiv();
    const b = c.createEl("button", { text: "Verify", cls: "mod-cta" });
    b.onclick = async () => {
      msg.setText("Checking...");
      const r = await this.plugin.setLicense(inp.value);
      msg.setText(r.msg);
      if (r.ok) setTimeout(() => this.close(), 900);
    };
  }
  onClose() { this.contentEl.empty(); }
}

class ProSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl("p", { text: "The calculator is free and complete. Lowpoint Pro (optional, paid once) adds Copy as Markdown and Export CSV buttons under each block. Verifying a key sends it once to Gumroad's license service (api.gumroad.com); nothing else leaves your vault." });
    let val = this.plugin.settings.licenseKey;
    const st = new obsidian.Setting(c).setName("License key").setDesc(this.plugin.settings.pro ? "Pro is on." : "Not verified yet.")
      .addText((t) => t.setPlaceholder("License key").setValue(val).onChange((v) => { val = v; }))
      .addButton((b) => b.setButtonText("Verify").setCta().onClick(async () => {
        st.setDesc("Checking...");
        const r = await this.plugin.setLicense(val);
        st.setDesc(r.msg);
      }));
    new obsidian.Setting(c).setName("Get Lowpoint Pro").setDesc("US$12, one time, includes 6 ready money notes.")
      .addButton((b) => b.setButtonText("Open the page").onClick(() => window.open(PRO_URL)));
  }
}

function proBar(plugin, box, ctx, kind, getMd, getCsv) {
  if (!plugin) return;
  const bar = box.createDiv({ cls: "lp-pro-bar" });
  const tag = plugin.settings.pro ? "" : " (Pro)";
  const b1 = bar.createEl("button", { text: "Copy as Markdown" + tag });
  const b2 = bar.createEl("button", { text: "Export CSV" + tag });
  b1.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    await navigator.clipboard.writeText(getMd());
    new obsidian.Notice("Copied as Markdown.");
  };
  b2.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    const src = (ctx && ctx.sourcePath) || "Lowpoint.md";
    const base = src.replace(/\.md$/i, "");
    const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const path = obsidian.normalizePath(base + " " + kind + " " + day + ".csv");
    const ex = plugin.app.vault.getAbstractFileByPath(path);
    if (ex instanceof obsidian.TFile) await plugin.app.vault.modify(ex, getCsv()); else await plugin.app.vault.create(path, getCsv());
    new obsidian.Notice("Saved " + path);
  };
}
// ---- end Lowpoint Pro ----

const TEMPLATE = [
  "```rate",
  "currency: USD",
  "income: 80000          # take home pay you want per year",
  "tax: 25%               # flat share of profit",
  "cost | 59 monthly | Software",
  "cost | 150 monthly | Coworking desk",
  "cost | 1500 | Laptop and equipment",
  "weeks off: 6           # holidays, sick days, public holidays",
  "hours per week: 40",
  "billable: 60%          # share of your hours a client pays for",
  "hours per day: 8",
  "current rate: 65       # optional",
  "scenario | Bill more hours | billable 70%",
  "scenario | Two more weeks off | weeks off +2",
  "scenario | Income goal +20% | income +20%",
  "```",
  ""
].join("\n");

class LowpointRate extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({}, PRO_DEFAULTS, await this.loadData());
    this.addSettingTab(new ProSettingTab(this.app, this));
    this.registerMarkdownCodeBlockProcessor("rate", (src, el, ctx) => render(src, el, ctx, this));
    this.addCommand({ id: "insert-rate-calculator", name: "Insert a freelance rate calculator", editorCallback: (editor) => editor.replaceSelection(TEMPLATE) });
  }
  async setLicense(key) {
    const r = await verifyLicense(key);
    this.settings.licenseKey = String(key || "").trim();
    this.settings.pro = r.ok;
    await this.saveData(this.settings);
    return r;
  }
}

module.exports = LowpointRate;
module.exports._test = { levers: levers, render: render,  mdTable: mdTable, csvText: csvText, verifyLicense: verifyLicense, parseBlock: parseBlock, calc: calc, template: () => TEMPLATE, parseChanges: parseChanges };
