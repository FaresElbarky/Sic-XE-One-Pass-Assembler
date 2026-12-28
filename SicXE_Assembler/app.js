"use strict";

const { hex, hex6 } = SicAsm;

const $ = (id) => document.getElementById(id);

const state = {
  result: null,

  fileName: null,

  cur: -1,

  timer: null,
};

const code = (t) => ({ code: String(t) });

const bold = (t) => ({ bold: String(t) });

function inline(parent, parts) {
  for (const part of parts) {
    if (part === null || part === undefined || part === false) continue;

    if (Array.isArray(part)) inline(parent, part);
    else if (part instanceof Node) parent.appendChild(part);
    else if (typeof part === "object" && "code" in part)
      parent.appendChild(el("code", null, part.code));
    else if (typeof part === "object" && "bold" in part)
      parent.appendChild(el("b", null, part.bold));
    else parent.appendChild(document.createTextNode(String(part)));
  }

  return parent;
}

function el(tag, cls, ...parts) {
  const e = document.createElement(tag);

  if (cls) e.className = cls;

  return inline(e, parts);
}

const P = (...parts) => el("p", null, ...parts);

const LI = (...parts) => el("li", null, ...parts);

function scrollIntoBox(box, item) {
  if (!item) return;

  const top = item.offsetTop - (box.querySelector("thead")?.offsetHeight || 0);

  const bottom = item.offsetTop + item.offsetHeight;

  if (top < box.scrollTop) box.scrollTop = top;
  else if (bottom > box.scrollTop + box.clientHeight)
    box.scrollTop = bottom - box.clientHeight;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

const signed = (n) => (n < 0 ? `−${-n}` : String(n));

const REG_NAMES = ["A", "X", "L", "B", "S", "T", "F", "?", "PC", "SW"];

function load(name, text) {
  togglePlay(true);

  let result;

  try {
    result = SicAsm.run(SicAsm.splitLines(text.replace(/^﻿/, "")));
  } catch (ex) {
    alert(`This file could not be assembled:\n\n${ex.message}`);

    return;
  }

  if (result.snapshots.length === 0) {
    alert("The file has no lines to assemble.");

    return;
  }

  state.result = result;

  state.fileName = name;

  $("fileName").textContent =
    `${name} — ${plural(result.snapshots.length, "line")}, ${plural(result.errors.length, "error")}`;

  document.title = `${name} — SIC/XE step-by-step player`;

  for (const id of [
    "btnFirst",
    "btnPrev",
    "btnPlay",
    "btnNext",
    "btnLast",
    "btnDownload",
    "progress",
  ])
    $(id).disabled = false;

  $("progress").min = -1;

  $("progress").max = result.snapshots.length - 1;

  buildListing();

  show(-1);
}

function buildListing() {
  const r = state.result;

  const errLines = new Set(r.errors.map((e) => e.line));

  const tbody = $("listing").tBodies[0];

  tbody.replaceChildren(
    ...r.snapshots.map((s, i) => {
      const st = s.st;

      const tr = document.createElement("tr");

      const cells = [
        String(st.lineNo),

        st.origLineNo === st.lineNo ? "" : String(st.origLineNo),

        st.isComment ? "" : hex6(s.loc),

        st.text,

        summaryOfCode(s),
      ];

      cells.forEach((c, k) => {
        const td = el("td", k === 4 ? "obj" : null, c);

        td.title = c;

        tr.appendChild(td);
      });

      if (st.isComment) tr.classList.add("comment");

      if (errLines.has(st.lineNo)) tr.classList.add("err");

      tr.addEventListener("click", () => {
        togglePlay(true);
        show(i);
      });

      return tr;
    }),
  );

  $("listingEmpty").hidden = true;
}

function summaryOfCode(s) {
  if (s.errors.length && !s.code.length) return "error: no code";

  return s.code.map((c) => c.replace(/^correction /, "corr ")).join("  |  ");
}

function show(index) {
  const r = state.result;

  if (!r) return;

  index = Math.max(-1, Math.min(index, r.snapshots.length - 1));

  state.cur = index;

  $("progress").value = index;

  $("stepLabel").textContent =
    index < 0
      ? `Overview · ${r.snapshots.length} lines`
      : `Step ${index + 1} / ${r.snapshots.length}`;

  const rows = $("listing").tBodies[0].rows;

  for (let k = 0; k < rows.length; k++) {
    rows[k].classList.toggle("current", k === index);

    rows[k].classList.toggle("done", k < index);
  }

  if (index >= 0) scrollIntoBox($("listingScroll"), rows[index]);
  else $("listingScroll").scrollTop = 0;

  renderNow(index);

  renderTables(index);

  renderLog(index);
}

function step(delta) {
  if (!state.result) return;

  show(state.cur + delta);
}

function togglePlay(stop = false) {
  const btn = $("btnPlay");

  if (stop || state.timer !== null) {
    if (state.timer !== null) clearTimeout(state.timer);

    state.timer = null;

    btn.textContent = "▶ Play";

    return;
  }

  if (!state.result) return;

  if (state.cur >= state.result.snapshots.length - 1) show(-1);

  btn.textContent = "⏸ Pause";

  const tick = () => {
    if (state.cur >= state.result.snapshots.length - 1) {
      togglePlay(true);
      return;
    }

    step(+1);

    state.timer = setTimeout(tick, Number($("speed").value));
  };

  state.timer = setTimeout(
    tick,
    state.cur < 0 ? 600 : Number($("speed").value),
  );
}

function renderTables(index) {
  const r = state.result;

  const s = index >= 0 ? r.snapshots[index] : null;

  const prev = index > 0 ? r.snapshots[index - 1] : null;

  const symBody = $("sym").tBodies[0];

  const prevSym = new Map(
    prev ? prev.symbols.map((e) => [e.name, JSON.stringify(e)]) : [],
  );

  symBody.replaceChildren(
    ...(s ? s.symbols : []).map((e) => {
      const tr = el("tr", null);

      [e.name, e.address, e.defined ? "yes" : "no", e.refs].forEach((c) =>
        tr.appendChild(el("td", null, c)),
      );

      if (!e.defined || e.refs !== "-") tr.classList.add("pending");

      if (index > 0 && !prevSym.has(e.name)) tr.classList.add("new");
      else if (index > 0 && prevSym.get(e.name) !== JSON.stringify(e))
        tr.classList.add("changed");

      return tr;
    }),
  );

  const litBody = $("lit").tBodies[0];

  const prevLit = new Map(
    prev ? prev.literals.map((l) => [l.text, JSON.stringify(l)]) : [],
  );

  litBody.replaceChildren(
    ...(s ? s.literals : []).map((l) => {
      const tr = el("tr", null);

      [
        l.text,
        String(l.length),
        l.address,
        l.placed ? "yes" : "no",
        l.refs,
      ].forEach((c) => tr.appendChild(el("td", null, c)));

      if (!l.placed) tr.classList.add("pending");

      if (index > 0 && !prevLit.has(l.text)) tr.classList.add("new");
      else if (index > 0 && prevLit.get(l.text) !== JSON.stringify(l))
        tr.classList.add("changed");

      return tr;
    }),
  );

  const box = $("records");

  const before = new Set(prev ? prev.records.map((x) => x.text) : []);

  box.replaceChildren(
    ...(s ? s.records : []).map((rec) => {
      const cls = {
        header: "h",
        end: "e",
        open: "open",
        correction: "corr",
        text: "",
      }[rec.kind];

      const label =
        rec.text +
        (rec.kind === "open"
          ? "   (open)"
          : rec.kind === "correction"
            ? "   (correction)"
            : "");

      const d = el("div", cls, label);

      if (!before.has(rec.text) && rec.kind !== "header")
        d.classList.add("new");

      return d;
    }),
  );

  box.scrollTop = box.scrollHeight;

  let count = 0;

  if (s) for (let k = 0; k <= index; k++) count += r.snapshots[k].errors.length;

  if (s && index === r.snapshots.length - 1) count = r.errors.length;

  const list = $("errors");

  list.replaceChildren(
    ...r.errors.slice(0, count).map((e) => {
      const li = el(
        "li",
        null,
        el(
          "span",
          "ln",
          e.line === e.origLine
            ? `L${e.line}`
            : `L${e.line} (orig ${e.origLine})`,
        ),
        e.message,
      );

      li.addEventListener("click", () => {
        const i = r.snapshots.findIndex((x) => x.st.lineNo === e.line);

        if (i >= 0) {
          togglePlay(true);
          show(i);
        }
      });

      return li;
    }),
  );

  $("errCount").textContent = s
    ? `(${count} so far${count < r.errors.length ? `, ${r.errors.length} in total` : ""})`
    : "";

  list.parentElement.scrollTop = list.parentElement.scrollHeight;
}

function stepTitle(s) {
  const st = s.st;

  return (
    `Line ${st.lineNo}` +
    (st.isComment ? " · comment" : ` · ${st.text.trim().replace(/\s+/g, " ")}`)
  );
}

function stepSummary(s) {
  if (s.st.isComment) return "Comment — nothing changes.";

  const parts = [];

  for (const e of s.events) {
    if (e.t === "start")
      parts.push(`program ${e.name || "(no name)"} starts at ${hex6(e.addr)}`);
    else if (e.t === "define")
      parts.push(
        e.pending
          ? `${e.name} = ${hex6(e.addr)}, ${plural(e.pending, "correction")}`
          : `${e.name} = ${hex6(e.addr)}`,
      );
    else if (e.t === "forward") parts.push(`forward ref ${e.symbol}`);
    else if (e.t === "emit" && e.what !== "literal")
      parts.push(`code ${e.hex}${e.dummy ? " (dummy)" : ""}`);
    else if (e.t === "reserve") parts.push(`reserves ${e.bytes} bytes`);
    else if (e.t === "pool")
      parts.push(`literal pool: ${e.literals.map((l) => l.text).join(", ")}`);
    else if (e.t === "end")
      parts.push(`program length ${hex6(e.length)}, entry ${hex6(e.entry)}`);
    else if (e.t === "skip") parts.push("no code (error)");
    else if (e.t === "after-end") parts.push("after END: ignored");
  }

  if (s.errors.length) parts.push(plural(s.errors.length, "error"));

  return parts.join(" · ") || "no object code";
}

function renderLog(index) {
  const r = state.result;

  const log = $("log");

  const items = [];

  const overview = el(
    "li",
    index === -1 ? "active" : null,

    el("div", "t", "Overview · R1 rearrangement"),

    el(
      "div",
      "s",
      `${r.report.filter((m) => m.moved).length} of ${r.report.length} variable definitions moved after START`,
    ),
  );

  overview.addEventListener("click", () => {
    togglePlay(true);
    show(-1);
  });

  items.push(overview);

  for (let k = 0; k <= index; k++) {
    const s = r.snapshots[k];

    const li = el(
      "li",
      k === index ? "active" : null,
      el("div", "t", `${k + 1}. ${stepTitle(s)}`),
      el("div", "s", stepSummary(s)),
    );

    if (s.errors.length) li.classList.add("has-err");

    li.addEventListener("click", () => {
      togglePlay(true);
      show(k);
    });

    items.push(li);
  }

  if (index === r.snapshots.length - 1) {
    const fin = el(
      "li",
      "final",
      el("div", "t", "✔ Finished"),

      el(
        "div",
        "s",
        `${plural(r.writer.closed.length, "T record")}, program length ${hex6(r.length)}, ${plural(r.errors.length, "error")}`,
      ),
    );

    items.push(fin);
  }

  log.replaceChildren(...items.reverse());

  log.scrollTop = 0;
}

function renderNow(index) {
  const r = state.result;

  const body = $("nowBody");

  const badges = $("nowBadges");

  badges.replaceChildren();

  body.replaceChildren();

  const badge = (text, cls = "") =>
    badges.appendChild(el("span", "badge " + cls, text));

  if (index < 0) {
    $("nowTitle").textContent = "Overview · before the one pass (R1)";

    explainOverview(body, r);

    badge(plural(r.snapshots.length, "line"));

    badge(`${r.report.filter((m) => m.moved).length} moved by R1`, "ok");

    if (r.errors.length)
      badge(plural(r.errors.length, "error") + " in total", "err");

    return;
  }

  const s = r.snapshots[index];

  const prev = index > 0 ? r.snapshots[index - 1] : null;

  const st = s.st;

  $("nowTitle").textContent =
    `Step ${index + 1} of ${r.snapshots.length} · Line ${st.lineNo}` +
    (st.origLineNo !== st.lineNo ? ` (original line ${st.origLineNo})` : "");

  if (st.isComment) badge("Comment");
  else if (st.kind === "instruction") badge(`Format ${st.format} instruction`);
  else if (st.kind === "directive") badge(`Directive ${st.mnemonic}`);
  else badge("Unknown statement", "err");

  if (st.origLineNo !== st.lineNo) badge("moved by R1", "ok");

  if (s.events.some((e) => e.t === "forward"))
    badge("forward reference", "fwd");

  if (s.events.some((e) => e.t === "backward"))
    badge("backward reference", "ok");

  const nCorr = s.events.filter((e) => e.t === "correction").length;

  if (nCorr) badge(plural(nCorr, "correction"), "corr");

  if (s.events.some((e) => e.t === "pool")) badge("literal pool", "corr");

  if (s.errors.length) badge(plural(s.errors.length, "error"), "err");

  body.appendChild(el("div", "stmt", st.source.trim()));

  explainStep(body, s, prev, r);
}

function explainOverview(body, r) {
  const moved = r.report.filter((m) => m.moved);

  body.appendChild(
    P(
      `The file has ${plural(r.snapshots.length, "line")}. Before the single pass, `,
      bold("R1"),

      " tries to move every labeled ",
      code("RESW"),
      ", ",
      code("RESB"),
      ", ",
      code("BYTE"),
      " and ",
      code("WORD n"),

      " right after ",
      code("START"),
      ", in source order. A move is kept only if no format 3 instruction that was in range (displacement −2048..2047) would go out of range.",
    ),
  );

  if (r.report.length === 0)
    body.appendChild(
      P("This program has no variable definitions, so nothing moves."),
    );
  else {
    const ul = el("ul");

    for (const m of r.report) {
      ul.appendChild(
        LI(
          bold(m.name),
          ` (line ${m.origLine}): `,
          m.moved ? "moved after START" : "stays",
          m.moved ? "" : ` — ${m.reason}`,
        ),
      );
    }

    body.appendChild(ul);
  }

  body.appendChild(
    P(
      moved.length
        ? `So ${plural(moved.length, "definition")} moved; the program on the left is already in the new order (the "Orig" column shows the original line numbers).`
        : "Nothing moved, so the program is assembled in its original order.",
    ),
  );

  body.appendChild(
    P(
      "Press ",
      bold("▶ Play"),
      " to assemble it line by line, or use ◀ / ▶ to step yourself.",
    ),
  );
}

function describeStatement(st) {
  const out = [];

  if (st.isComment) {
    out.push(
      P(
        "This is a comment line. It appears in the trace but the assembler ignores it — nothing changes.",
      ),
    );

    return out;
  }

  if (st.kind === "unknown") {
    out.push(
      P(
        st.mnemonic
          ? [
              "",
              code(st.mnemonic),
              " is not a SIC/XE instruction or directive.",
            ]
          : "There is no instruction on this line.",
      ),
    );

    return out;
  }

  const mn = st.mnemonic;

  if (st.kind === "directive") {
    if (mn === "RESW")
      out.push(
        P(
          code(`RESW ${st.operand}`),
          ` reserves ${st.operand} word(s) = ${3 * st.number} bytes.`,
        ),
      );
    else if (mn === "RESB")
      out.push(P(code(`RESB ${st.operand}`), ` reserves ${st.number} bytes.`));
    else if (mn === "BYTE" && st.dataBytes) {
      const isC = st.operand[0].toUpperCase() === "C";

      out.push(
        P(
          code(`BYTE ${st.operand}`),
          isC
            ? " stores the characters as ASCII codes, one byte each."
            : " stores the hex digits as bytes (two digits per byte).",
        ),
      );
    } else if (mn === "WORD" && st.opKind === "number") {
      out.push(
        P(
          code(`WORD ${st.operand}`),
          " stores the value in one 3-byte word",
          st.number < 0
            ? " (negative numbers use 24-bit two's complement)."
            : ".",
        ),
      );
    } else if (mn === "WORD")
      out.push(
        P(
          code(`WORD ${st.operand}`),
          ` stores the address of `,
          bold(st.symbol),
          " in a 3-byte word.",
        ),
      );
    else if (mn === "LTORG")
      out.push(
        P(code("LTORG"), " asks for the literal pool to be placed here."),
      );
    else if (mn === "END")
      out.push(
        P(
          code("END"),
          " ends the program",
          st.symbol
            ? [": its operand ", bold(st.symbol), " names the entry point."]
            : ".",
        ),
      );

    return out;
  }

  const opHex = hex(st.op.opcode, 2);

  if (st.format === 1)
    out.push(
      P(
        code(mn),
        ` is a format 1 instruction: one byte, just its opcode ${opHex}.`,
      ),
    );
  else if (st.format === 2) {
    const shape = st.op.f2;

    let regs = "";

    if (shape === 0)
      regs = `r1 = ${REG_NAMES[st.r1]} (${st.r1}), r2 = ${REG_NAMES[st.r2]} (${st.r2})`;
    else if (shape === 1)
      regs = `register ${REG_NAMES[st.r1]} (${st.r1}); the second half is 0`;
    else if (shape === 2)
      regs = `register ${REG_NAMES[st.r1]} (${st.r1}) and n − 1 = ${st.r2}`;
    else regs = `n = ${st.r1}`;

    out.push(
      P(
        code(mn),
        ` is format 2: two bytes — opcode ${opHex}, then one byte with two 4-bit numbers: ${regs}.`,
      ),
    );
  } else if (st.format === 5) {
    out.push(
      P(
        code(mn),
        ` is format 5: three bytes — opcode ${opHex}, register ${REG_NAMES[st.r1]} (${st.r1}) in the high 4 bits of the second byte, and the constant ${st.r2} in the third byte.`,
      ),
    );
  } else {
    const parts = [];

    if (st.format === 3)
      parts.push(
        code(mn),
        " is format 3: three bytes; the address is a 12-bit ",
        bold("PC-relative"),
        " displacement, disp = target − (LOCCTR + 3), which must be within −2048..2047.",
      );

    if (st.format === 4)
      parts.push(
        "The ",
        code("+"),
        " prefix makes ",
        code(mn),
        " format 4: four bytes, e = 1, and a full 20-bit address.",
      );

    if (st.format === 6)
      parts.push(
        "The ",
        code("&"),
        " prefix makes ",
        code(mn),
        " format 6: three bytes — the opcode with n and i cleared, followed by a 16-bit absolute address.",
      );

    out.push(P(...parts));

    if (st.op.noOperand) out.push(P(code(mn), " takes no operand."));
    else {
      const modes = [];

      if (st.mode === "immediate")
        modes.push(
          code("#"),
          " means immediate addressing (n = 0, i = 1): the operand value itself is used.",
        );
      else if (st.mode === "indirect")
        modes.push(
          code("@"),
          " means indirect addressing (n = 1, i = 0): the target holds the address of the operand.",
        );
      else if (st.format !== 6) modes.push("Simple addressing (n = 1, i = 1).");

      if (st.indexed)
        modes.push(" ", code(",X"), " adds the index register (x = 1).");

      if (modes.length) out.push(P(...modes));

      if (st.opKind === "number") {
        if (st.format === 3)
          out.push(
            P(
              "The operand is the constant ",
              bold(st.number),
              ", which goes straight into the 12-bit displacement field (p = 0, not PC-relative).",
            ),
          );

        if (st.format === 4)
          out.push(
            P(
              "The operand is the constant ",
              bold(st.number),
              ", stored in the 20-bit address field. A constant is not relocatable, so the mask is 000.",
            ),
          );

        if (st.format === 6)
          out.push(
            P(
              "The operand ",
              bold(st.number),
              " is used directly as the 16-bit address.",
            ),
          );
      }
    }
  }

  return out;
}

function bitsTable(hexStr, format) {
  const b = hexStr.match(/../g).map((x) => parseInt(x, 16));

  const t = el("table", "bits");

  const head = el("tr"),
    vals = el("tr");

  const cell = (name, value, on = false) => {
    head.appendChild(el("th", null, name));

    vals.appendChild(el("td", on ? "on" : null, value));
  };

  if (format === 3 || format === 4) {
    cell("opcode", hex(b[0] & 0xfc, 2));

    cell("n", (b[0] >> 1) & 1, (b[0] >> 1) & 1);

    cell("i", b[0] & 1, b[0] & 1);

    cell("x", (b[1] >> 7) & 1, (b[1] >> 7) & 1);

    cell("b", (b[1] >> 6) & 1, (b[1] >> 6) & 1);

    cell("p", (b[1] >> 5) & 1, (b[1] >> 5) & 1);

    cell("e", (b[1] >> 4) & 1, (b[1] >> 4) & 1);

    if (format === 3)
      cell("disp (12 bits)", hex(((b[1] & 0xf) << 8) | b[2], 3));
    else
      cell(
        "address (20 bits)",
        hex(((b[1] & 0xf) << 16) | (b[2] << 8) | b[3], 5),
      );
  } else if (format === 6) {
    cell("opcode & FC", hex(b[0], 2));

    cell("address (16 bits)", hex((b[1] << 8) | b[2], 4));
  } else return null;

  t.append(head, vals);

  return t;
}

function maskWords(mask) {
  return (
    {
      0x01f: "01F (format 4 address: the last 5 half-bytes are relocated)",
      0x00f: "00F (format 6 address: the last 4 half-bytes)",
      0x03f: "03F (WORD address: the whole 6 half-bytes)",
    }[mask] || hex(mask, 3)
  );
}

function explainStep(body, s, prev, r) {
  const st = s.st;

  describeStatement(st).forEach((x) => body.appendChild(x));

  if (st.isComment) return;

  let list = null;

  const openList = () => {
    list = el("ul");
    body.appendChild(list);
    return list;
  };

  for (const e of s.events) {
    switch (e.t) {
      case "start":
        body.appendChild(
          P(
            code("START"),
            ": program ",
            bold(e.name || "(no name)"),
            ` begins at address ${hex6(e.addr)}. LOCCTR is set to ${hex6(e.addr)} and the header record is prepared; its length is only known at END, so it shows 000000 until then.`,
          ),
        );

        list = null;

        break;

      case "define":
        if (e.pending === 0)
          body.appendChild(
            P(
              "Label ",
              bold(e.name),
              ` is entered in SYMTAB with address ${hex6(e.addr)} (the current LOCCTR).`,
            ),
          );
        else {
          body.appendChild(
            P(
              "Label ",
              bold(e.name),
              ` now gets address ${hex6(e.addr)}. Earlier, ${plural(e.pending, "instruction")} used `,
              bold(e.name),

              " before it was defined (forward references). So the open T record is written out (flushed) and one ",
              bold("correction T record"),
              " is produced for each of them:",
            ),
          );

          openList();
        }

        break;

      case "duplicate":
        body.appendChild(
          P(
            "Label ",
            bold(e.name),
            ` was already defined at line ${e.firstLine}, so this is a duplicate label error. The first definition is kept.`,
          ),
        );

        list = null;

        break;

      case "correction": {
        const what =
          e.format === 0
            ? `WORD address → mask ${maskWords(e.mask)}`
            : e.format === 3
              ? `disp = ${hex6(e.target)} − (${hex6(e.addr)} + 3) = ${signed(e.target - (e.addr + 3))} → ${hex((e.target - (e.addr + 3)) & 0xfff, 3)}, mask 000`
              : `mask ${maskWords(e.mask)}`;

        (list || openList()).appendChild(
          LI(
            `line ${e.line} `,
            code(e.stmtText),
            ` at ${hex6(e.addr)} is rewritten as `,
            bold(e.hex),
            ` (${what}) → `,
            code(
              `T ${hex6(e.addr)} ${hex(e.hex.length / 2, 2)} ${hex(e.mask, 3)} ${e.hex}`,
            ),
          ),
        );

        break;
      }

      case "correction-failed":
        (list || openList()).appendChild(
          el(
            "li",
            "errline",
            `line ${e.line} at ${hex6(e.addr)} cannot be corrected: ${e.error}. No correction is written, so its dummy zeros stay.`,
          ),
        );

        break;

      case "forward":
        list = null;

        if (e.literal) {
          body.appendChild(
            P(
              "The literal ",
              bold(e.symbol),
              e.known
                ? " is already waiting in LITTAB"
                : " is used for the first time, so it is added to LITTAB",

              ". Literals get their address only when the pool is placed (at LTORG or END), so this is a forward reference: a ",
              bold("dummy"),

              ` with a zero address is written now, and ${hex6(e.addr)}(L${st.lineNo}) is added to the literal's reference list.`,
            ),
          );
        } else if (st.is("WORD")) {
          body.appendChild(
            P(
              bold(e.symbol),
              " is not defined yet, so ",
              code("000000"),
              ` is written now and ${hex6(e.addr)}(L${st.lineNo}) is added to its list in SYMTAB. It will be corrected (mask 03F) when `,
              bold(e.symbol),
              " is defined.",
            ),
          );
        } else {
          body.appendChild(
            P(
              bold(e.symbol),
              " is not defined yet → ",
              bold("forward reference"),
              ". The instruction is written now with a zero address (a ",
              bold("dummy"),

              st.format === 3
                ? ", with p = 1 already set"
                : st.format === 4
                  ? ", with e = 1 already set"
                  : "",

              `), and ${hex6(e.addr)}(L${st.lineNo}) is added to `,
              bold(e.symbol),
              e.known ? "'s existing list" : "'s list",
              " in SYMTAB. When ",
              bold(e.symbol),
              " is defined, a correction T record will overwrite it.",
            ),
          );
        }

        break;

      case "backward":
        list = null;

        if (st.format === 3) {
          const d = e.target - (s.loc + 3);

          body.appendChild(
            P(
              bold(e.symbol),
              e.literal ? " was already placed" : " is already defined",
              ` at ${hex6(e.target)} (backward reference), so the real displacement is used: disp = ${hex6(e.target)} − (${hex6(s.loc)} + 3) = ${signed(d)}`,

              d >= -2048 && d <= 2047
                ? ` → ${hex(d & 0xfff, 3)} (12-bit two's complement).`
                : ", which is outside −2048..2047.",
            ),
          );
        } else if (st.format === 4) {
          body.appendChild(
            P(
              bold(e.symbol),
              ` is already known at ${hex6(e.target)}, so its full address goes into the instruction. An address must be relocated when the program is loaded elsewhere → mask `,
              bold("01F"),
              ", and the T record ends right after this instruction.",
            ),
          );
        } else if (st.format === 6) {
          body.appendChild(
            P(
              bold(e.symbol),
              ` is already known at ${hex6(e.target)}; its 16-bit address goes into the instruction → mask `,
              bold("00F"),
              ", and the T record ends right after it.",
            ),
          );
        }

        break;

      case "emit": {
        if (e.what === "literal") {
          (list || openList()).appendChild(
            LI(
              bold(e.literal),
              ` is placed at ${hex6(e.addr)}: bytes `,
              code(e.hex),
            ),
          );

          break;
        }

        list = null;

        const label =
          e.what === "instruction"
            ? e.dummy
              ? "Object code (dummy): "
              : "Object code: "
            : e.what === "word-address"
              ? "Object code (address): "
              : "Object code: ";

        body.appendChild(
          P(
            label,
            bold(e.hex),
            e.mask ? `, relocation mask ${maskWords(e.mask)}` : "",
          ),
        );

        if (e.what === "instruction") {
          const t = bitsTable(e.hex, e.format);

          if (t) body.appendChild(t);
        }

        recordEffect(body, s, prev, e);

        break;
      }

      case "reserve":
        list = null;

        body.appendChild(
          P(
            `No object code: the ${e.bytes} bytes are only reserved. The next code will not be contiguous, so the open T record is closed here (a gap always cuts a T record).`,
          ),
        );

        break;

      case "pool":
        body.appendChild(
          P(
            bold("Literal pool"),
            `: ${plural(e.literals.length, "literal")} waiting in LITTAB ${e.literals.length === 1 ? "is" : "are"} placed here, in order of first use:`,
          ),
        );

        openList();

        body.__poolPending = e.literals.reduce((a, l) => a + l.refs, 0);

        break;

      case "pool-empty":
        body.appendChild(
          P(
            "No literals are waiting in LITTAB, so the pool is empty and nothing is placed.",
          ),
        );

        break;

      case "skip":
        list = null;

        body.appendChild(
          P(
            "Because of the error, ",
            bold("no object code"),
            ` is generated — but LOCCTR still advances by ${plural(e.size, "byte")}, so every later address stays correct.`,
          ),
        );

        break;

      case "end":
        list = null;

        body.appendChild(
          P(
            code("END"),
            `: program length = LOCCTR − start = ${hex6(s.locAfter)} − ${hex6(r.writer.startAddress)} = `,
            bold(hex6(e.length)),

            ` (now written into the H record). Entry point = ${hex6(e.entry)}, taken from the ${e.entryFrom} → `,
            code(`E ${hex6(e.entry)}`),
            ".",
          ),
        );

        if (e.undefinedSyms.length)
          body.appendChild(
            el(
              "p",
              "errline",
              `Still undefined at END: ${e.undefinedSyms.join(", ")}. Each one is reported as an error, and its dummies stay zero.`,
            ),
          );

        break;

      case "after-end":
        body.appendChild(P("This line comes after END, so it is ignored."));

        break;

      default:
        break;
    }

    if (e.t === "emit" && e.what === "literal" && body.__poolPending) {
      const lits = s.events.filter(
        (x) => x.t === "emit" && x.what === "literal",
      );

      if (lits[lits.length - 1] === e) {
        body.appendChild(
          P(
            "Then the T record is flushed and every earlier use of these literals gets a correction T record:",
          ),
        );

        openList();

        body.__poolPending = 0;
      }
    }
  }

  if (!st.is("START")) {
    const diff = s.locAfter - s.loc;

    body.appendChild(
      el(
        "p",
        "loc",
        diff
          ? `LOCCTR ${hex6(s.loc)} → ${hex6(s.locAfter)} (+${diff} byte${diff === 1 ? "" : "s"})`
          : `LOCCTR stays ${hex6(s.loc)}`,
      ),
    );
  }

  const before = new Set(prev ? prev.records.map((x) => x.text) : []);

  const fresh = s.records.filter(
    (x) => x.kind !== "header" && !before.has(x.text),
  );

  if (fresh.length) {
    body.appendChild(P("Object program changes:"));

    const ul = el("ul");

    for (const x of fresh) {
      const what = {
        open: "open record",
        text: "record closed",
        correction: "correction record",
        end: "end record",
      }[x.kind];

      ul.appendChild(LI(`${what}: `, code(x.text)));
    }

    body.appendChild(ul);
  }

  if (s.errors.length) {
    body.appendChild(el("p", "errline", "Errors on this line:"));

    const ul = el("ul");

    s.errors.forEach((m) => ul.appendChild(el("li", "errline", m)));

    body.appendChild(ul);
  }

  delete body.__poolPending;
}

function recordEffect(body, s, prev, e) {
  const prevOpen = prev && prev.records.find((x) => x.kind === "open");

  if (prevOpen && !s.events.some((x) => x.t === "define" && x.pending)) {
    const m = prevOpen.text.match(/^T (\w{6}) (\w{2})/);

    const start = parseInt(m[1], 16),
      len = parseInt(m[2], 16);

    const bytes = e.hex.length / 2;

    if (start + len !== e.addr)
      body.appendChild(
        P(
          "This code is not right after the open T record (there is a gap), so that record is closed and a new one starts here.",
        ),
      );
    else if (len + bytes > 30)
      body.appendChild(
        P(
          `The open T record already holds ${len} bytes; adding ${bytes} more would exceed 30, so it is closed and a new record starts here.`,
        ),
      );
  }

  if (e.mask)
    body.appendChild(
      P(
        "Because this item has a non-zero mask, the T record is closed right after it (the mask counts half-bytes from the end of the record).",
      ),
    );
}

function download(name, text) {
  const url = URL.createObjectURL(
    new Blob([text.replace(/\n/g, "\r\n")], {
      type: "text/plain;charset=utf-8",
    }),
  );

  const a = el("a");

  a.href = url;

  a.download = name;

  document.body.appendChild(a);

  a.click();

  a.remove();

  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadOutputs() {
  const r = state.result;

  if (!r) return;

  const name = state.fileName || "PROGRAM.txt";

  const dot = name.lastIndexOf(".");

  const stem = dot >= 0 ? name.slice(0, dot) : name;

  download(`${stem}_student_obj.txt`, r.objectText);

  download(`${stem}_student_trace.txt`, r.traceText);

  download(`${stem}_student_rearranged.txt`, r.rearrangedSource);
}

function readFile(file) {
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => load(file.name, String(reader.result));

  reader.onerror = () => alert(`Cannot read ${file.name}`);

  reader.readAsText(file);
}

function wire() {
  const input = $("file"),
    drop = $("drop");

  input.addEventListener("change", () => {
    readFile(input.files[0]);
    input.value = "";
  });

  drop.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      input.click();
    }
  });

  ["dragenter", "dragover"].forEach((t) =>
    drop.addEventListener(t, (e) => {
      e.preventDefault();
      drop.classList.add("over");
    }),
  );

  ["dragleave", "drop"].forEach((t) =>
    drop.addEventListener(t, () => drop.classList.remove("over")),
  );

  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    readFile(e.dataTransfer.files[0]);
  });

  window.addEventListener("dragover", (e) => e.preventDefault());

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.target.closest && !e.target.closest("#drop"))
      readFile(e.dataTransfer.files[0]);
  });

  document.querySelectorAll("[data-sample]").forEach((b) =>
    b.addEventListener("click", () => {
      const name = b.dataset.sample;

      load(name, window.SICASM_SAMPLES[name]);
    }),
  );

  $("btnFirst").addEventListener("click", () => {
    togglePlay(true);
    show(-1);
  });

  $("btnPrev").addEventListener("click", () => {
    togglePlay(true);
    step(-1);
  });

  $("btnNext").addEventListener("click", () => {
    togglePlay(true);
    step(+1);
  });

  $("btnLast").addEventListener("click", () => {
    togglePlay(true);
    show(Infinity);
  });

  $("btnPlay").addEventListener("click", () => togglePlay());

  $("btnDownload").addEventListener("click", downloadOutputs);

  $("progress").addEventListener("input", () => {
    togglePlay(true);
    show(Number($("progress").value));
  });

  document.addEventListener("keydown", (e) => {
    if (
      !state.result ||
      (e.target.matches("input, select, textarea") && e.target.type !== "range")
    )
      return;

    const k = e.key;

    if (k === " " && !e.target.matches("button")) {
      e.preventDefault();
      togglePlay();
    } else if (k === "ArrowRight") {
      e.preventDefault();
      togglePlay(true);
      step(+1);
    } else if (k === "ArrowLeft") {
      e.preventDefault();
      togglePlay(true);
      step(-1);
    } else if (k === "Home") {
      e.preventDefault();
      togglePlay(true);
      show(-1);
    } else if (k === "End") {
      e.preventDefault();
      togglePlay(true);
      show(Infinity);
    }
  });
}

wire();
