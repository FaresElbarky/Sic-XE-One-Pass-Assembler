(function (root) {
  "use strict";

  const OpFamily = { F1: 1, F2: 2, F3: 3, F5: 5 };

  const F2Shape = { R1R2: 0, R1: 1, R1N: 2, N: 3 };

  const OPS = new Map();

  const m = (name, op, noOperand = false) =>
    OPS.set(name, {
      mnemonic: name,
      opcode: op,
      family: OpFamily.F3,
      f2: F2Shape.R1R2,
      noOperand,
    });

  const r = (name, op, s = F2Shape.R1R2) =>
    OPS.set(name, {
      mnemonic: name,
      opcode: op,
      family: OpFamily.F2,
      f2: s,
      noOperand: false,
    });

  const one = (name, op) =>
    OPS.set(name, {
      mnemonic: name,
      opcode: op,
      family: OpFamily.F1,
      f2: F2Shape.R1R2,
      noOperand: true,
    });

  m("ADD", 0x18);
  m("ADDF", 0x58);
  m("AND", 0x40);
  m("COMP", 0x28);
  m("COMPF", 0x88);

  m("DIV", 0x24);
  m("DIVF", 0x64);
  m("J", 0x3c);
  m("JEQ", 0x30);
  m("JGT", 0x34);

  m("JLT", 0x38);
  m("JSUB", 0x48);
  m("LDA", 0x00);
  m("LDB", 0x68);
  m("LDCH", 0x50);

  m("LDF", 0x70);
  m("LDL", 0x08);
  m("LDS", 0x6c);
  m("LDT", 0x74);
  m("LDX", 0x04);

  m("LPS", 0xd0);
  m("MUL", 0x20);
  m("MULF", 0x60);
  m("OR", 0x44);
  m("RD", 0xd8);

  m("RSUB", 0x4c, true);
  m("SSK", 0xec);
  m("STA", 0x0c);
  m("STB", 0x78);

  m("STCH", 0x54);
  m("STF", 0x80);
  m("STI", 0xd4);
  m("STL", 0x14);
  m("STS", 0x7c);

  m("STSW", 0xe8);
  m("STT", 0x84);
  m("STX", 0x10);
  m("SUB", 0x1c);
  m("SUBF", 0x5c);

  m("TD", 0xe0);
  m("TIX", 0x2c);
  m("WD", 0xdc);

  r("ADDR", 0x90);
  r("CLEAR", 0xb4, F2Shape.R1);
  r("COMPR", 0xa0);
  r("DIVR", 0x9c);

  r("MULR", 0x98);
  r("RMO", 0xac);
  r("SHIFTL", 0xa4, F2Shape.R1N);
  r("SHIFTR", 0xa8, F2Shape.R1N);

  r("SUBR", 0x94);
  r("SVC", 0xb0, F2Shape.N);
  r("TIXR", 0xb8, F2Shape.R1);

  one("FIX", 0xc4);
  one("FLOAT", 0xc0);
  one("NORM", 0xc8);

  OPS.set("ADDK", {
    mnemonic: "ADDK",
    opcode: 0xf8,
    family: OpFamily.F5,
    f2: F2Shape.R1R2,
    noOperand: false,
  });

  OPS.set("SUBK", {
    mnemonic: "SUBK",
    opcode: 0xf9,
    family: OpFamily.F5,
    f2: F2Shape.R1R2,
    noOperand: false,
  });

  const DIRECTIVES = new Set([
    "START",
    "END",
    "LTORG",
    "RESW",
    "RESB",
    "WORD",
    "BYTE",
  ]);

  const REGISTERS = { A: 0, X: 1, L: 2, B: 3, S: 4, T: 5, F: 6, PC: 8, SW: 9 };

  const FORMAT5_REGISTERS = { A: 0, X: 1, L: 2, B: 3, S: 4, T: 5 };

  const tryGet = (mn) => OPS.get(mn.toUpperCase()) || null;

  const isDirective = (mn) => DIRECTIVES.has(mn.toUpperCase());

  const register = (name, table = REGISTERS) => {
    const k = name.toUpperCase();

    return Object.prototype.hasOwnProperty.call(table, k) ? table[k] : null;
  };

  function isMnemonicOrDirective(token) {
    const t = token.replace(/^[+&]+/, "");

    return (
      t.length > 0 &&
      (OPS.has(t.toUpperCase()) || DIRECTIVES.has(t.toUpperCase()))
    );
  }

  const Err = {
    DUPLICATE_LABEL: "duplicate label",

    UNKNOWN_INSTRUCTION: "unknown instruction",

    BAD_OPERAND: "bad operand",

    UNDEFINED_AT_END: "undefined symbol at END",

    F3_RANGE: "format 3 displacement out of range",

    F5_REGISTER: "format 5 register error",
 a  
    F5_CONSTANT: "format 5 constant error",

    F6_ADDRESS: "format 6 address above FFFF",

    F6_MODE: "format 6 does not allow ,X # or @",

    WRONG_PREFIX: "wrong prefix",

    ODD_HEX: "odd number of hex digits",
  };

  const hex = (n, w) => n.toString(16).toUpperCase().padStart(w, "0");

  const hex6 = (n) => hex(n, 6);

  const bytesHex = (b) => Array.from(b, (x) => hex(x, 2)).join("");

  const isSpace = (c) => /\s/.test(c);

  const rtrim = (s) => s.replace(/\s+$/, "");

  const cpLen = (s) => Array.from(s).length;

  const HEXCH = /^[0-9a-fA-F]$/;

  const IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;

  const isIdentifier = (s) => IDENT.test(s);

  const NET_WS = /^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g;

  const INT32 = [-(2n ** 31n), 2n ** 31n - 1n];

  const INT64 = [-(2n ** 63n), 2n ** 63n - 1n];

  const INT64_MAX = 2n ** 63n - 1n;

  function parseInt_(s, { sign, white, rng = INT32 }) {
    if (white) s = s.replace(NET_WS, "");

    if (!(sign ? /^[+-]?[0-9]+$/ : /^[0-9]+$/).test(s)) return null;

    const v = BigInt(s);

    return v >= rng[0] && v <= rng[1] ? v : null;
  }

  function parseHex(s) {
    s = s.replace(NET_WS, "");

    if (!s || !/^[0-9a-fA-F]+$/.test(s)) return null;

    const v = BigInt("0x" + s);

    if (v > 0xffffffffn) return null;

    return Number(v >= 0x80000000n ? v - 0x100000000n : v);
  }

  const StmtKind = {
    COMMENT: "comment",
    DIRECTIVE: "directive",
    INSTRUCTION: "instruction",
    UNKNOWN: "unknown",
  };

  const AddrMode = {
    SIMPLE: "simple",
    IMMEDIATE: "immediate",
    INDIRECT: "indirect",
  };

  const OperandKind = {
    NONE: "none",
    SYMBOL: "symbol",
    NUMBER: "number",
    LITERAL: "literal",
  };

  class Statement {
    constructor(lineNo = 0, source = "") {
      this.lineNo = lineNo;

      this.origLineNo = lineNo;

      this.source = source;

      this.label = null;

      this.prefix = "";

      this.mnemonic = "";

      this.operand = "";

      this.comment = "";

      this.kind = StmtKind.COMMENT;

      this.op = null;

      this.format = 0;

      this.mode = AddrMode.SIMPLE;

      this.indexed = false;

      this.opKind = OperandKind.NONE;

      this.symbol = null;

      this.number = 0;

      this.literal = null;

      this.literalBytes = null;

      this.r1 = 0;

      this.r2 = 0;

      this.dataBytes = null;

      this.dataSize = 0;

      this.errors = [];
    }

    get hasErrors() {
      return this.errors.length > 0;
    }

    get isComment() {
      return this.kind === StmtKind.COMMENT;
    }

    get isInstruction() {
      return this.kind === StmtKind.INSTRUCTION;
    }

    is(d) {
      return this.kind === StmtKind.DIRECTIVE && this.mnemonic === d;
    }

    get isData() {
      return (
        this.kind === StmtKind.DIRECTIVE &&
        ["RESW", "RESB", "WORD", "BYTE"].includes(this.mnemonic)
      );
    }

    get isMemRef() {
      return [3, 4, 6].includes(this.format);
    }

    get text() {
      if (this.isComment) return this.source.trim();

      return rtrim(
        `${(this.label || "").padEnd(8)} ${(this.prefix + this.mnemonic).padEnd(8)} ${this.operand}`,
      );
    }
  }

  function splitLines(text) {
    const lines = text.split(/\r\n|\r|\n/);

    if (lines.length && lines[lines.length - 1] === "") lines.pop();

    return lines;
  }

  function parseLines(lines) {
    const list = lines.map((raw, i) => parseLine(raw, i + 1));

    while (
      list.length &&
      list[list.length - 1].isComment &&
      list[list.length - 1].source.trim().length === 0
    )
      list.pop();

    return list;
  }

  function tokenize(line) {
    const toks = [];

    let sb = "",
      inQuote = false;

    for (const c of line) {
      if (c === "'") inQuote = !inQuote;

      if (isSpace(c) && !inQuote) {
        if (sb) {
          toks.push(sb);
          sb = "";
        }
      } else sb += c;
    }

    if (sb) toks.push(sb);

    return toks;
  }

  function parseLine(line, lineNo) {
    line = rtrim(line.replace(/\t/g, "    "));

    const st = new Statement(lineNo, line);

    const trimmed = line.trim();

    if (trimmed.length === 0 || trimmed[0] === ".") {
      st.kind = StmtKind.COMMENT;
      return st;
    }

    const toks = tokenize(line);

    let i = 0;

    if (!isSpace(line[0])) {
      const firstIsOp = isMnemonicOrDirective(toks[0]);

      const secondIsOp = toks.length > 1 && isMnemonicOrDirective(toks[1]);

      if (!(firstIsOp && !secondIsOp)) {
        st.label = toks[0];
        i = 1;
      }
    }

    if (i >= toks.length) {
      st.kind = StmtKind.UNKNOWN;

      st.errors.push(`${Err.UNKNOWN_INSTRUCTION}: missing mnemonic`);

      return st;
    }

    const mnTok = toks[i++];

    let pc = 0;

    while (pc < mnTok.length && (mnTok[pc] === "+" || mnTok[pc] === "&")) pc++;

    if (pc > 0) st.prefix = mnTok[0];

    st.mnemonic = mnTok.slice(pc).toUpperCase();

    if (pc > 1)
      st.errors.push(
        `${Err.WRONG_PREFIX}: '${mnTok.slice(0, pc)}' (only one prefix allowed)`,
      );

    const info = tryGet(st.mnemonic);

    const takesOperand = !(info && info.noOperand) && st.mnemonic !== "LTORG";

    if (takesOperand && i < toks.length && !toks[i].startsWith(".")) {
      let operand = toks[i++];

      while (
        i < toks.length &&
        (operand.endsWith(",") || toks[i].startsWith(","))
      )
        operand += toks[i++];

      st.operand = operand;
    }

    st.comment = toks.slice(i).join(" ");

    if (st.label !== null && !isIdentifier(st.label))
      st.errors.push(`${Err.BAD_OPERAND}: invalid label '${st.label}'`);

    analyze(st);

    return st;
  }

  function analyze(st) {
    const mn = st.mnemonic;

    if (isDirective(mn)) {
      st.kind = StmtKind.DIRECTIVE;

      if (st.prefix)
        st.errors.push(
          `${Err.WRONG_PREFIX}: '${st.prefix}' on directive ${mn}`,
        );

      analyzeDirective(st);

      return;
    }

    const op = tryGet(mn);

    if (!op) {
      st.kind = StmtKind.UNKNOWN;

      st.errors.push(`${Err.UNKNOWN_INSTRUCTION}: '${mn}'`);

      return;
    }

    st.kind = StmtKind.INSTRUCTION;

    st.op = op;

    if (op.family === OpFamily.F1) {
      st.format = 1;
      checkNoPrefix(st, 1);
    } else if (op.family === OpFamily.F2) {
      st.format = 2;
      checkNoPrefix(st, 2);
      analyzeF2(st, op);
    } else if (op.family === OpFamily.F5) {
      st.format = 5;
      checkNoPrefix(st, 5);
      analyzeF5(st);
    } else {
      st.format = st.prefix === "+" ? 4 : st.prefix === "&" ? 6 : 3;
      analyzeMem(st, op);
    }
  }

  function checkNoPrefix(st, fmt) {
    if (st.prefix)
      st.errors.push(
        `${Err.WRONG_PREFIX}: '${st.prefix}' not allowed on format ${fmt} instruction ${st.mnemonic}`,
      );
  }

  const splitTrim = (s) => s.split(",").map((p) => p.trim());

  function analyzeF2(st, op) {
    const parts = splitTrim(st.operand);

    let r1 = 0,
      r2 = 0,
      ok = false;

    if (op.f2 === F2Shape.R1R2) {
      if (parts.length === 2) {
        let rr = register(parts[0]);

        r1 = rr ?? 0;

        if (rr !== null) {
          rr = register(parts[1]);
          r2 = rr ?? 0;
          ok = rr !== null;
        }
      }
    } else if (op.f2 === F2Shape.R1) {
      if (parts.length === 1) {
        const rr = register(parts[0]);
        r1 = rr ?? 0;
        ok = rr !== null;
      }
    } else if (op.f2 === F2Shape.R1N) {
      if (parts.length === 2) {
        const rr = register(parts[0]);

        r1 = rr ?? 0;

        if (rr !== null) {
          const n = parseInt_(parts[1], { sign: true, white: true });

          ok = n !== null && n >= 1n && n <= 16n;

          if (ok) r2 = Number(n) - 1;
        }
      }
    } else if (parts.length === 1) {
      const n = parseInt_(parts[0], { sign: true, white: true });

      r1 = n !== null ? Number(n) : 0;

      ok = n !== null && n >= 0n && n <= 15n;
    }

    if (!ok)
      st.errors.push(`${Err.BAD_OPERAND}: '${st.operand}' for ${st.mnemonic}`);

    st.r1 = r1;

    st.r2 = r2;
  }

  function analyzeF5(st) {
    const parts = splitTrim(st.operand);

    if (parts.length !== 2) {
      st.errors.push(
        `${Err.BAD_OPERAND}: format 5 needs 'register,constant', got '${st.operand}'`,
      );

      return;
    }

    const rr = register(parts[0], FORMAT5_REGISTERS);

    if (rr !== null) st.r1 = rr;
    else
      st.errors.push(
        `${Err.F5_REGISTER}: '${parts[0]}' (allowed: A X L B S T)`,
      );

    const c = parseInt_(parts[1], { sign: true, white: false });

    if (c !== null && c >= 0n && c <= 255n) st.r2 = Number(c);
    else st.errors.push(`${Err.F5_CONSTANT}: '${parts[1]}' (must be 0..255)`);
  }

  function analyzeMem(st, op) {
    if (op.noOperand) {
      st.opKind = OperandKind.NONE;
      return;
    }

    let s = st.operand;

    if (s.length === 0) {
      st.errors.push(`${Err.BAD_OPERAND}: missing operand for ${st.mnemonic}`);
      return;
    }

    if (s[0] === "#") {
      st.mode = AddrMode.IMMEDIATE;
      s = s.slice(1);
    } else if (s[0] === "@") {
      st.mode = AddrMode.INDIRECT;
      s = s.slice(1);
    }

    if (s.toUpperCase().endsWith(",X")) {
      st.indexed = true;
      s = rtrim(s.slice(0, -2));
    }

    if (st.format === 6 && (st.indexed || st.mode !== AddrMode.SIMPLE))
      st.errors.push(`${Err.F6_MODE}: '${st.operand}'`);
    else if (st.indexed && st.mode !== AddrMode.SIMPLE)
      st.errors.push(`${Err.BAD_OPERAND}: ,X cannot be combined with # or @`);

    if (s.startsWith("=")) {
      st.opKind = OperandKind.LITERAL;

      st.literal = s;

      if (st.mode !== AddrMode.SIMPLE)
        st.errors.push(
          `${Err.BAD_OPERAND}: literal cannot be immediate or indirect`,
        );

      const [ok, data, err] = DataConst.tryParse(s.slice(1));

      if (ok) st.literalBytes = data;
      else st.errors.push(err);
    } else if (s.length > 0 && /^[0-9]+$/.test(s)) {
      st.opKind = OperandKind.NUMBER;

      let v = parseInt_(s, { sign: false, white: false, rng: INT64 });

      if (v === null) v = INT64_MAX;

      st.number = Number(v);

      const mx = st.format === 3 ? 4095n : st.format === 4 ? 0xfffffn : 0xffffn;

      if (v > mx) {
        st.errors.push(
          st.format === 6
            ? `${Err.F6_ADDRESS}: ${v}`
            : `${Err.BAD_OPERAND}: constant ${v} does not fit in format ${st.format} (max ${mx})`,
        );
      }
    } else if (isIdentifier(s)) {
      st.opKind = OperandKind.SYMBOL;

      st.symbol = s;
    } else st.errors.push(`${Err.BAD_OPERAND}: '${st.operand}'`);
  }

  function analyzeDirective(st) {
    const s = st.operand,
      mn = st.mnemonic;

    if (mn === "START") {
      if (s.length === 0) st.number = 0;
      else {
        const a = parseHex(s);

        if (a !== null && a >= 0 && a <= 0xfffff) st.number = a;
        else
          st.errors.push(
            `${Err.BAD_OPERAND}: START address '${s}' must be hex`,
          );
      }
    } else if (mn === "END") {
      if (s.length === 0) st.opKind = OperandKind.NONE;
      else if (isIdentifier(s)) {
        st.opKind = OperandKind.SYMBOL;
        st.symbol = s;
      } else st.errors.push(`${Err.BAD_OPERAND}: END operand '${s}'`);
    } else if (mn === "RESW" || mn === "RESB") {
      const n = parseInt_(s, { sign: false, white: false });

      if (n !== null && n <= 0xfffffn) {
        st.number = Number(n);
        st.opKind = OperandKind.NUMBER;
      } else
        st.errors.push(
          `${Err.BAD_OPERAND}: ${mn} needs a decimal count, got '${s}'`,
        );
    } else if (mn === "WORD") {
      const w = parseInt_(s, { sign: true, white: false, rng: INT64 });

      if (w !== null) {
        st.opKind = OperandKind.NUMBER;

        st.number = Number(w);

        if (w < -0x800000n || w > 0xffffffn)
          st.errors.push(
            `${Err.BAD_OPERAND}: WORD value ${w} does not fit in 24 bits`,
          );
      } else if (isIdentifier(s)) {
        st.opKind = OperandKind.SYMBOL;
        st.symbol = s;
      } else st.errors.push(`${Err.BAD_OPERAND}: WORD operand '${s}'`);
    } else if (mn === "BYTE") {
      st.dataSize = DataConst.sizeOf(s);

      const [ok, data, err] = DataConst.tryParse(s);

      if (ok) st.dataBytes = data;
      else st.errors.push(err);
    }
  }

  const DataConst = {
    tryParse(s) {
      const cs = Array.from(s);

      if (cs.length >= 3 && cs[1] === "'" && cs[cs.length - 1] === "'") {
        const body = cs.slice(2, -1);

        const kind = cs[0].toUpperCase();

        if (kind === "C" && body.length > 0) {
          return [
            true,
            Uint8Array.from(body, (c) =>
              c.codePointAt(0) < 0x80 ? c.codePointAt(0) : 0x3f,
            ),
            null,
          ];
        }

        if (
          kind === "X" &&
          body.length > 0 &&
          body.every((c) => HEXCH.test(c))
        ) {
          const b = body.join("");

          if (b.length % 2 !== 0)
            return [false, new Uint8Array(0), `${Err.ODD_HEX} in X'${b}'`];

          const out = new Uint8Array(b.length / 2);

          for (let k = 0; k < out.length; k++)
            out[k] = parseInt(b.substr(2 * k, 2), 16);

          return [true, out, null];
        }
      }

      return [false, new Uint8Array(0), `${Err.BAD_OPERAND}: constant '${s}'`];
    },

    sizeOf(s) {
      const cs = Array.from(s);

      if (cs.length >= 3 && cs[1] === "'" && cs[cs.length - 1] === "'") {
        const ln = cs.length - 3,
          k = cs[0].toUpperCase();

        return k === "C" ? ln : k === "X" ? Math.floor((ln + 1) / 2) : 0;
      }

      return 0;
    },
  };

  function size(st) {
    if (st.kind === StmtKind.INSTRUCTION)
      return { 1: 1, 2: 2, 4: 4 }[st.format] ?? 3;

    if (st.kind === StmtKind.DIRECTIVE) {
      if (st.mnemonic === "RESW") return 3 * st.number;

      if (st.mnemonic === "RESB") return st.number;

      if (st.mnemonic === "WORD") return 3;

      if (st.mnemonic === "BYTE") return st.dataSize;
    }

    return 0;
  }

  function computeLayout(stmts) {
    const addr = new Array(stmts.length).fill(0),
      sizes = new Array(stmts.length).fill(0);

    const symbols = new Map(),
      literals = new Map(),
      pending = [];

    let loc = 0,
      start = 0;

    stmts.forEach((st, i) => {
      if (st.is("START")) {
        start = loc = st.number;
        addr[i] = loc;
        return;
      }

      addr[i] = loc;

      if (st.isComment) return;

      let error = st.hasErrors;

      if (st.label !== null) {
        if (symbols.has(st.label)) error = true;
        else symbols.set(st.label, loc);
      }

      if (
        !error &&
        st.isInstruction &&
        st.opKind === OperandKind.LITERAL &&
        !literals.has(st.literal) &&
        pending.every((p) => p.literal !== st.literal)
      )
        pending.push(st);

      if ((st.is("LTORG") && !error) || st.is("END")) {
        let pool = 0;

        for (const p of pending) {
          literals.set(p.literal, loc + pool);
          pool += p.literalBytes.length;
        }

        pending.length = 0;

        sizes[i] = pool;
      } else sizes[i] = size(st);

      loc += sizes[i];
    });

    return {
      addr,
      size: sizes,
      start,
      end: loc,
      symbols,
      literals,

      targetOf(st) {
        if (
          st.opKind === OperandKind.SYMBOL &&
          st.symbol !== null &&
          symbols.has(st.symbol)
        )
          return symbols.get(st.symbol);

        if (
          st.opKind === OperandKind.LITERAL &&
          st.literal !== null &&
          literals.has(st.literal)
        )
          return literals.get(st.literal);

        return null;
      },
    };
  }

  const displacement = (target, addr) => target - (addr + 3);

  const inF3Range = (d) => d >= -2048 && d <= 2047;

  const moveReportText = (mr) =>
    `${mr.name.padEnd(8)} (line ${String(mr.origLine).padStart(3)}): ${mr.moved ? "MOVED" : "NOT MOVED"} - ${mr.reason}`;

  function rearrange(src) {
    const report = [];

    const startIdx = src.findIndex((s) => s.is("START"));

    let endIdx = -1;

    for (let i = src.length - 1; i >= 0; i--)
      if (src[i].is("END")) {
        endIdx = i;
        break;
      }

    if (startIdx < 0 || endIdx < 0 || endIdx < startIdx)
      return finish(src.slice(), report);

    const candidates = [];

    for (let i = startIdx + 1; i < endIdx; i++) {
      const st = src[i];

      if (!st.isData) continue;

      if (st.label === null)
        report.push({
          name: `<${st.mnemonic}>`,
          origLine: st.origLineNo,
          moved: false,
          reason: "unlabeled data stays where it is",
        });
      else if (st.is("WORD") && st.opKind === OperandKind.SYMBOL)
        report.push({
          name: st.label,
          origLine: st.origLineNo,
          moved: false,
          reason: `WORD with label operand '${st.symbol}' is never moved`,
        });
      else if (st.hasErrors)
        report.push({
          name: st.label,
          origLine: st.origLineNo,
          moved: false,
          reason: "statement has an error",
        });
      else candidates.push(st);
    }

    const original = computeLayout(src);

    const f3 = [];

    src.forEach((st, i) => {
      if (
        st.format !== 3 ||
        st.hasErrors ||
        !(st.opKind === OperandKind.SYMBOL || st.opKind === OperandKind.LITERAL)
      )
        return;

      const t = original.targetOf(st);

      if (t === null) return;

      f3.push([st, inF3Range(displacement(t, original.addr[i]))]);
    });

    const accepted = new Set();

    for (const cand of candidates) {
      const trialSet = new Set(accepted);

      trialSet.add(cand);

      const trial = build(src, startIdx, trialSet);

      const lay = computeLayout(trial);

      const addrOf = new Map(trial.map((s, i) => [s, lay.addr[i]]));

      let blocker = null;

      const ordered = f3
        .slice()
        .sort(
          (a, b) =>
            (a[0].symbol === cand.label ? 0 : 1) -
            (b[0].symbol === cand.label ? 0 : 1),
        );

      for (const [st, inRange] of ordered) {
        if (!inRange) continue;

        const t = lay.targetOf(st);

        if (t === null) continue;

        const d = displacement(t, addrOf.get(st));

        if (!inF3Range(d)) {
          blocker = [st, d];
          break;
        }
      }

      if (blocker === null) {
        accepted.add(cand);

        report.push({
          name: cand.label,
          origLine: cand.origLineNo,
          moved: true,
          reason: "moved after START",
        });
      } else {
        report.push({
          name: cand.label,
          origLine: cand.origLineNo,
          moved: false,

          reason: `blocked by line ${blocker[0].origLineNo}: '${blocker[0].text.trim()}' (displacement would be ${blocker[1]}, outside -2048..2047)`,
        });
      }
    }

    report.sort((a, b) => a.origLine - b.origLine);

    return finish(build(src, startIdx, accepted), report);
  }

  function build(src, startIdx, moved) {
    return [
      ...src.slice(0, startIdx + 1),
      ...src.filter((s) => moved.has(s)),
      ...src.slice(startIdx + 1).filter((s) => !moved.has(s)),
    ];
  }

  function finish(list, report) {
    list.forEach((s, i) => {
      s.lineNo = i + 1;
    });

    return { statements: list, report };
  }

  const toSource = (stmts) => stmts.map((s) => s.source).join("\n") + "\n";

  const MASK_F4 = 0x01f,
    MASK_F6 = 0x00f,
    MASK_WORD = 0x03f;

  const enc = (bytes, mask = 0) => ({ bytes, mask, error: null, ok: true });

  const fail = (error) => ({
    bytes: new Uint8Array(0),
    mask: 0,
    error,
    ok: false,
  });

  const f1 = (op) => Uint8Array.of(op & 0xff);

  const f2 = (op, r1, r2) =>
    Uint8Array.of(op & 0xff, (((r1 & 0xf) << 4) | (r2 & 0xf)) & 0xff);

  const f3 = (op, n, i, x, b, p, e, disp) =>
    Uint8Array.of(
      ((op & 0xfc) | (n << 1) | i) & 0xff,

      ((x << 7) | (b << 6) | (p << 5) | (e << 4) | ((disp >> 8) & 0xf)) & 0xff,

      disp & 0xff,
    );

  const f4 = (op, n, i, x, addr) =>
    Uint8Array.of(
      ((op & 0xfc) | (n << 1) | i) & 0xff,

      ((x << 7) | (1 << 4) | ((addr >> 16) & 0xf)) & 0xff,

      (addr >> 8) & 0xff,
      addr & 0xff,
    );

  const f5 = (op, reg, c) =>
    Uint8Array.of(op & 0xff, ((reg & 0xf) << 4) & 0xff, c & 0xff);

  const f6 = (op, addr) =>
    Uint8Array.of(op & 0xfc, (addr >> 8) & 0xff, addr & 0xff);

  function word(value) {
    const v = Number(BigInt.asUintN(24, BigInt(value)));

    return Uint8Array.of((v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
  }

  const ni = (mode) =>
    mode === AddrMode.IMMEDIATE
      ? [0, 1]
      : mode === AddrMode.INDIRECT
        ? [1, 0]
        : [1, 1];

  function encodeRegister(st) {
    if (st.format === 1) return f1(st.op.opcode);

    if (st.format === 2) return f2(st.op.opcode, st.r1, st.r2);

    if (st.format === 5) return f5(st.op.opcode, st.r1, st.r2);

    throw new Error("not a register-format instruction");
  }

  function encodeMem(st, target, addr) {
    const op = st.op.opcode;

    const [n, i] = ni(st.mode);

    const x = st.indexed ? 1 : 0;

    const hasAddr =
      st.opKind === OperandKind.SYMBOL || st.opKind === OperandKind.LITERAL;

    if (st.format === 3) {
      if (st.opKind === OperandKind.NONE)
        return enc(f3(op, 1, 1, 0, 0, 0, 0, 0));

      if (st.opKind === OperandKind.NUMBER)
        return enc(f3(op, n, i, x, 0, 0, 0, st.number));

      if (target === null) return enc(f3(op, n, i, x, 0, 1, 0, 0));

      const disp = displacement(target, addr);

      if (!inF3Range(disp))
        return fail(
          `${Err.F3_RANGE}: target ${hex6(target)} from ${hex6(addr)} gives ${disp} (allowed -2048..2047)`,
        );

      return enc(f3(op, n, i, x, 0, 1, 0, disp & 0xfff));
    }

    if (st.format === 4) {
      if (st.opKind === OperandKind.NONE) return enc(f4(op, 1, 1, 0, 0));

      if (st.opKind === OperandKind.NUMBER)
        return enc(f4(op, n, i, x, st.number));

      if (target === null) return enc(f4(op, n, i, x, 0));

      return enc(f4(op, n, i, x, target), MASK_F4);
    }

    if (st.format === 6) {
      if (st.opKind === OperandKind.NUMBER) return enc(f6(op, st.number));

      if (!hasAddr || target === null) return enc(f6(op, 0));

      if (target > 0xffff)
        return fail(`${Err.F6_ADDRESS}: target ${hex6(target)}`);

      return enc(f6(op, target), MASK_F6);
    }

    throw new Error("not a memory-reference instruction");
  }

  const encodeWordAddress = (target) =>
    target === null ? enc(word(0)) : enc(word(target), MASK_WORD);

  class TRecord {
    constructor(start, isCorrection = false, mask = 0) {
      this.start = start;

      this.items = [];

      this.mask = mask;

      this.isCorrection = isCorrection;
    }

    get length() {
      return this.items.reduce((a, b) => a + b.length, 0);
    }

    toString() {
      return `T ${hex6(this.start)} ${hex(this.length, 2)} ${hex(this.mask, 3)} ${this.items.map(bytesHex).join(" ")}`;
    }
  }

  class ObjectWriter {
    constructor() {
      this.programName = "";

      this.startAddress = 0;

      this.length = null;

      this.entry = null;

      this.closed = [];

      this.open = null;
    }

    begin(name, start) {
      this.programName = name;
      this.startAddress = start;
    }

    append(addr, data, mask) {
      if (data.length === 0) return;

      if (
        this.open !== null &&
        (this.open.start + this.open.length !== addr ||
          this.open.length + data.length > 30)
      )
        this.flush();

      if (this.open === null) this.open = new TRecord(addr);

      this.open.items.push(data);

      if (mask !== 0) {
        this.open.mask = mask;
        this.flush();
      }
    }

    flush() {
      if (this.open !== null && this.open.items.length > 0)
        this.closed.push(this.open);

      this.open = null;
    }

    writeCorrection(addr, data, mask) {
      this.flush();

      const rec = new TRecord(addr, true, mask);

      rec.items.push(data);

      this.closed.push(rec);

      return rec;
    }

    finish(length, entry) {
      this.flush();
      this.length = length;
      this.entry = entry;
    }

    get header() {
      return `H ${this.programName.padEnd(6)} ${hex6(this.startAddress)} ${hex6(this.length ?? 0)}`;
    }

    get endRecord() {
      return this.entry !== null ? `E ${hex6(this.entry)}` : null;
    }

    objectText() {
      const lines = [this.header, ...this.closed.map(String)];

      if (this.open !== null) lines.push(String(this.open));

      if (this.endRecord !== null) lines.push(this.endRecord);

      return lines.map((l) => l + "\n").join("");
    }
  }

  const fwdText = (f) => `${hex6(f.address)}(L${f.stmt.lineNo})`;

  const refsText = (refs) =>
    refs.length === 0 ? "-" : refs.map(fwdText).join(" ");

  class SymTab {
    constructor() {
      this.map = new Map();
    }

    get entries() {
      return [...this.map.values()];
    }

    find(name) {
      return this.map.get(name) || null;
    }

    getOrAdd(name) {
      let e = this.map.get(name);

      if (!e) {
        e = { name, address: 0, defined: false, defLine: 0, refs: [] };
        this.map.set(name, e);
      }

      return e;
    }
  }

  class LitTab {
    constructor() {
      this.map = new Map();
    }

    get entries() {
      return [...this.map.values()];
    }

    find(text) {
      return this.map.get(text) || null;
    }

    getOrAdd(text, bytes) {
      let e = this.map.get(text);

      if (!e) {
        e = { text, bytes, address: 0, placed: false, refs: [] };
        this.map.set(text, e);
      }

      return e;
    }

    unplaced() {
      return this.entries.filter((l) => !l.placed);
    }
  }

  const RULE = "=".repeat(80);

  function snapshot(step, sym, lit, w) {
    const recs = [{ kind: "header", text: w.header }];

    for (const t of w.closed)
      recs.push({
        kind: t.isCorrection ? "correction" : "text",
        text: String(t),
      });

    if (w.open !== null) recs.push({ kind: "open", text: String(w.open) });

    if (w.endRecord !== null) recs.push({ kind: "end", text: w.endRecord });

    return {
      st: step.st,
      loc: step.loc,
      locAfter: step.locAfter,

      code: step.code.slice(),
      notes: step.notes.slice(),
      errors: step.errors.slice(),
      events: step.events.slice(),

      symbols: sym.entries.map((e) => ({
        name: e.name,
        address: e.defined ? hex6(e.address) : "------",
        defined: e.defined,
        refs: refsText(e.refs),
      })),

      literals: lit.entries.map((l) => ({
        text: l.text,
        length: l.bytes.length,
        address: l.placed ? hex6(l.address) : "------",
        placed: l.placed,
        refs: refsText(l.refs),
      })),

      records: recs,
    };
  }

  class Trace {
    constructor(report) {
      this.lines = [];

      this.snapshots = [];

      this.add("R1 REARRANGEMENT REPORT");

      this.add(RULE);

      if (report.length === 0) this.add("(no variable definitions)");

      for (const mr of report) this.add(moveReportText(mr));

      this.add();
    }

    add(line = "") {
      this.lines.push(line);
    }

    get text() {
      return this.lines.map((l) => l + "\n").join("");
    }

    end(s, sym, lit, w) {
      const st = s.st;

      this.snapshots.push(snapshot(s, sym, lit, w));

      this.add(RULE);

      const orig =
        st.origLineNo !== st.lineNo ? ` (orig ${st.origLineNo})` : "";

      this.add(`Line ${st.lineNo}${orig}   LOCCTR ${hex6(s.loc)}   ${st.text}`);

      if (st.isComment) return;

      this.add("Object code: " + (s.code.length === 0 ? "(none)" : s.code[0]));

      for (const c of s.code.slice(1)) this.add("             " + c);

      for (const n of s.notes) this.add("Note:  " + n);

      for (const e of s.errors) this.add("ERROR: " + e);

      this.state(sym, lit, w);
    }

    footer(sym, lit, w, note) {
      this.add(RULE);
      this.add(note);
      this.state(sym, lit, w);
    }

    state(sym, lit, w) {
      this.add("SYMTAB:");

      const entries = sym.entries;

      if (entries.length === 0) this.add("  (empty)");
      else {
        this.add(
          `  ${"Name".padEnd(8)} ${"Address".padEnd(7)} ${"Defined".padEnd(7)} Pending refs`,
        );

        for (const e of entries) {
          this.add(
            `  ${e.name.padEnd(8)} ${(e.defined ? hex6(e.address) : "------").padEnd(7)} ${(e.defined ? "yes" : "no").padEnd(7)} ${refsText(e.refs)}`,
          );
        }
      }

      this.add("LITTAB:");

      const lits = lit.entries;

      if (lits.length === 0) this.add("  (empty)");
      else {
        this.add(
          `  ${"Literal".padEnd(12)} ${"Len".padEnd(3)} ${"Address".padEnd(7)} ${"Placed".padEnd(6)} Pending refs`,
        );

        for (const l of lits) {
          this.add(
            `  ${l.text.padEnd(12)} ${String(l.bytes.length).padEnd(3)} ${(l.placed ? hex6(l.address) : "------").padEnd(7)} ${(l.placed ? "yes" : "no").padEnd(6)} ${refsText(l.refs)}`,
          );
        }
      }

      this.add("RECORDS:");

      this.add("  " + w.header);

      for (const t of w.closed)
        this.add("  " + String(t) + (t.isCorrection ? "   (correction)" : ""));

      if (w.open !== null) this.add("  " + String(w.open) + "   (open)");

      if (w.endRecord !== null) this.add("  " + w.endRecord);

      this.add();
    }
  }

  class Assembler {
    constructor(report) {
      this.sym = new SymTab();

      this.lit = new LitTab();

      this.w = new ObjectWriter();

      this.errors = [];

      this.trace = new Trace(report || []);

      this.loc = 0;

      this.start = 0;

      this.firstExec = null;

      this.step = null;
    }

    run(stmts) {
      let ended = false;

      for (const st of stmts) {
        this.step = {
          st,
          loc: this.loc,
          locAfter: this.loc,
          code: [],
          notes: [],
          errors: [],
          events: [],
        };

        if (!ended) ended = this.line(st);
        else if (!st.isComment) {
          this.step.notes.push("(after END: ignored)");
          this.step.events.push({ t: "after-end" });
        }

        this.step.locAfter = this.loc;

        this.trace.end(this.step, this.sym, this.lit, this.w);
      }

      if (!ended) {
        let last = null;

        for (let k = stmts.length - 1; k >= 0; k--)
          if (!stmts[k].isComment) {
            last = stmts[k];
            break;
          }

        last = last || new Statement();

        this.error(last, `${Err.BAD_OPERAND}: missing END statement`);

        this.finishProgram(last);

        this.trace.footer(
          this.sym,
          this.lit,
          this.w,
          "missing END: program finished after last line",
        );

        this.missingEnd = true;
      }
    }

    line(st) {
      if (st.isComment) return false;

      const ev = this.step.events;

      if (st.is("START")) {
        for (const e of st.errors) this.error(st, e);

        this.start = this.loc = st.number;

        this.step.loc = this.loc;

        this.w.begin(st.label || "", this.start);

        ev.push({ t: "start", name: st.label || "", addr: this.start });

        return false;
      }

      let error = st.hasErrors;

      for (const e of st.errors) this.error(st, e);

      if (st.isInstruction && this.firstExec === null)
        this.firstExec = this.loc;

      if (st.label !== null) {
        const e = this.sym.find(st.label);

        if (e !== null && e.defined) {
          this.error(
            st,
            `${Err.DUPLICATE_LABEL} '${st.label}' (first defined at line ${e.defLine})`,
          );

          ev.push({ t: "duplicate", name: st.label, firstLine: e.defLine });

          error = true;
        } else this.define(this.sym.getOrAdd(st.label), st);
      }

      if (st.is("END")) {
        this.placePool();

        this.finishProgram(st);

        return true;
      }

      if (error) {
        const sz = size(st);

        this.step.notes.push(`no code (error); LOCCTR advances by ${sz}`);

        ev.push({ t: "skip", size: sz });

        this.loc += sz;

        return false;
      }

      if (st.kind === StmtKind.DIRECTIVE) this.directive(st);
      else this.instruction(st);

      return false;
    }

    define(e, st) {
      e.address = this.loc;

      e.defined = true;

      e.defLine = st.lineNo;

      const n = e.refs.length;

      this.step.events.push({
        t: "define",
        name: e.name,
        addr: this.loc,
        pending: n,
      });

      if (n === 0) return;

      this.w.flush();

      this.step.notes.push(
        `${e.name} defined at ${hex6(this.loc)}: flush, ${n} correction(s)`,
      );

      for (const r of e.refs)
        this.correct(
          r,
          this.loc,
          `${e.name} defined at line ${st.lineNo}`,
          e.name,
        );

      e.refs.length = 0;
    }

    correct(r, target, why, what) {
      const isWord = r.stmt.is("WORD");

      const res = isWord
        ? encodeWordAddress(target)
        : encodeMem(r.stmt, target, r.address);

      if (!res.ok) {
        this.error(
          r.stmt,
          `${res.error} (correction when ${why}); no correction written`,
        );

        this.step.notes.push(
          `correction for ${hex6(r.address)} (line ${r.stmt.lineNo}) FAILED: ${res.error}`,
        );

        this.step.events.push({
          t: "correction-failed",
          addr: r.address,
          line: r.stmt.lineNo,
          error: res.error,
          what,
        });

        return;
      }

      this.w.writeCorrection(r.address, res.bytes, res.mask);

      this.step.code.push(
        `correction ${hex6(r.address)}: ${bytesHex(res.bytes)} mask ${hex(res.mask, 3)} (line ${r.stmt.lineNo})`,
      );

      this.step.events.push({
        t: "correction",
        addr: r.address,
        hex: bytesHex(res.bytes),
        mask: res.mask,
        line: r.stmt.lineNo,

        stmtText: r.stmt.text.trim(),
        format: isWord ? 0 : r.stmt.format,
        target,
        what,
      });
    }

    emit(bytes, mask, note = null, info = {}) {
      this.w.append(this.loc, bytes, mask);

      this.step.code.push(
        `${hex6(this.loc)}: ${bytesHex(bytes)}` +
          (mask !== 0 ? ` mask ${hex(mask, 3)}` : "") +
          (note !== null ? ` ${note}` : ""),
      );

      this.step.events.push(
        Object.assign(
          { t: "emit", addr: this.loc, hex: bytesHex(bytes), mask },
          info,
        ),
      );
    }

    directive(st) {
      const mn = st.mnemonic,
        ev = this.step.events;

      if (mn === "RESW" || mn === "RESB") {
        this.w.flush();

        ev.push({ t: "reserve", bytes: size(st) });

        this.loc += size(st);
      } else if (mn === "BYTE") {
        this.emit(st.dataBytes, 0, null, { what: "byte" });

        this.loc += st.dataBytes.length;
      } else if (mn === "WORD") {
        if (st.opKind === OperandKind.NUMBER)
          this.emit(word(st.number), 0, null, { what: "word" });
        else {
          const e = this.sym.find(st.symbol);

          if (e !== null && e.defined)
            this.emit(encodeWordAddress(e.address).bytes, MASK_WORD, null, {
              what: "word-address",
              symbol: st.symbol,
              target: e.address,
            });
          else {
            this.sym
              .getOrAdd(st.symbol)
              .refs.push({ address: this.loc, stmt: st });

            ev.push({
              t: "forward",
              symbol: st.symbol,
              addr: this.loc,
              literal: false,
            });

            this.emit(word(0), 0, `(forward ref ${st.symbol})`, {
              what: "word-dummy",
              symbol: st.symbol,
            });
          }
        }

        this.loc += 3;
      } else if (mn === "LTORG") this.placePool();
    }

    instruction(st) {
      const ev = this.step.events;

      if (!st.isMemRef) {
        this.emit(encodeRegister(st), 0, null, { what: "register" });

        this.loc += size(st);

        return;
      }

      let target = null,
        fwd = null;

      if (st.opKind === OperandKind.SYMBOL) {
        const e = this.sym.find(st.symbol);

        if (e !== null && e.defined) {
          target = e.address;
          ev.push({ t: "backward", symbol: st.symbol, target, literal: false });
        } else {
          const known = e !== null;

          this.sym
            .getOrAdd(st.symbol)
            .refs.push({ address: this.loc, stmt: st });

          fwd = st.symbol;

          ev.push({
            t: "forward",
            symbol: st.symbol,
            addr: this.loc,
            literal: false,
            known,
          });
        }
      } else if (st.opKind === OperandKind.LITERAL) {
        const l = this.lit.find(st.literal);

        if (l !== null && l.placed) {
          target = l.address;
          ev.push({ t: "backward", symbol: st.literal, target, literal: true });
        } else {
          const known = l !== null;

          this.lit
            .getOrAdd(st.literal, st.literalBytes)
            .refs.push({ address: this.loc, stmt: st });

          fwd = st.literal;

          ev.push({
            t: "forward",
            symbol: st.literal,
            addr: this.loc,
            literal: true,
            known,
          });
        }
      }

      const res = encodeMem(st, target, this.loc);

      if (!res.ok) {
        this.error(st, res.error);

        this.step.notes.push(`no code (error); LOCCTR advances by ${size(st)}`);

        ev.push({ t: "skip", size: size(st) });
      } else {
        this.emit(
          res.bytes,
          res.mask,
          fwd !== null ? `(forward ref ${fwd}: dummy)` : null,

          {
            what: "instruction",
            target,
            dummy: fwd !== null,
            format: st.format,
          },
        );
      }

      this.loc += size(st);
    }

    placePool() {
      const pool = this.lit.unplaced();

      if (pool.length === 0) {
        this.step.events.push({ t: "pool-empty" });
        return;
      }

      this.step.events.push({
        t: "pool",
        literals: pool.map((l) => ({
          text: l.text,
          addr: this.loc + 0,
          refs: l.refs.length,
        })),
      });

      const poolEv = this.step.events[this.step.events.length - 1];

      pool.forEach((l, k) => {
        l.address = this.loc;

        l.placed = true;

        poolEv.literals[k].addr = l.address;

        this.emit(l.bytes, 0, `(literal ${l.text})`, {
          what: "literal",
          literal: l.text,
        });

        this.loc += l.bytes.length;
      });

      this.w.flush();

      for (const l of pool) {
        for (const r of l.refs)
          this.correct(
            r,
            l.address,
            `literal ${l.text} placed at ${hex6(l.address)}`,
            l.text,
          );

        l.refs.length = 0;
      }
    }

    finishProgram(endSt) {
      const undefinedSyms = [];

      for (const s of this.sym.entries) {
        if (s.defined) continue;

        const lines = s.refs.map((r) => String(r.stmt.lineNo)).join(", ");

        undefinedSyms.push(s.name);

        this.error(
          endSt,
          `${Err.UNDEFINED_AT_END}: ${s.name} (referenced at line ${lines})`,
        );
      }

      let entry = this.firstExec !== null ? this.firstExec : this.start;

      let entryFrom =
        this.firstExec !== null
          ? "first executable instruction"
          : "program start";

      if (endSt.is("END") && endSt.opKind === OperandKind.SYMBOL) {
        const e = this.sym.find(endSt.symbol);

        if (e !== null && e.defined) {
          entry = e.address;
          entryFrom = `END operand ${endSt.symbol}`;
        } else
          this.error(
            endSt,
            `${Err.UNDEFINED_AT_END}: END operand ${endSt.symbol}; entry = first executable instruction`,
          );
      }

      this.w.finish(this.loc - this.start, entry);

      this.step.events.push({
        t: "end",
        length: this.loc - this.start,
        entry,
        entryFrom,
        undefinedSyms,
      });
    }

    error(st, msg) {
      this.errors.push({
        line: st.lineNo,
        origLine: st.origLineNo,
        message: msg,
      });

      this.step.errors.push(msg);
    }
  }

  const errorText = (e) =>
    e.line === e.origLine
      ? `Line ${e.line}: ${e.message}`
      : `Line ${e.line} (original line ${e.origLine}): ${e.message}`;

  function run(lines) {
    const rr = rearrange(parseLines(lines));

    const a = new Assembler(rr.report);

    a.run(rr.statements);

    return {
      statements: rr.statements,

      report: rr.report,

      reportText: rr.report.map(moveReportText),

      errors: a.errors,

      snapshots: a.trace.snapshots,

      objectText: a.w.objectText(),

      traceText: a.trace.text,

      rearrangedSource: toSource(rr.statements),

      length: a.w.length ?? 0,

      writer: a.w,

      missingEnd: !!a.missingEnd,
    };
  }

  const SicAsm = {
    run,
    splitLines,
    parseLine,
    parseLines,
    rearrange,
    computeLayout,
    size,
    encodeMem,
    encodeRegister,

    errorText,
    moveReportText,
    hex,
    hex6,
    OPS,
    Err,
    StmtKind,
    AddrMode,
    OperandKind,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SicAsm;
  else root.SicAsm = SicAsm;
})(typeof globalThis !== "undefined" ? globalThis : this);
