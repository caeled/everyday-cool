/* Planetarium Theatre show player: plays Stellarium show scripts (.ssc) on the theatre's dome.
   The scripts are NOT run as JavaScript (no eval, no Function, no script tags). This file has its own small
   tokenizer, parser and step-by-step interpreter for the plain JavaScript that .ssc files use (var/let/const,
   functions, if/else, for/while/do, arrays, objects, strings, maths), and maps the common Stellarium calls
   (core.*, LabelMgr, ConstellationMgr, GridLinesMgr, StelMovementMgr, LandscapeMgr, ...) onto the theatre.
   Scripts can only reach what this file hands them: no window, document, network or storage.
   Anything the theatre can't do is skipped and listed on the console. MIT License (see LICENSE). */
(function (root) {
  'use strict';

  /* ======================= tokenizer ======================= */
  var PUNCT = ['>>>=', '===', '!==', '>>>', '<<=', '>>=', '**=', '...', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**',
    '{', '}', '(', ')', '[', ']', ';', ',', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '!', '~', '?', ':', '=', '.'];
  function SSCError(msg, line) { this.message = msg + (line ? ' (line ' + line + ')' : ''); this.line = line; }
  function tokenize(src) {
    var toks = [], i = 0, line = 1, n = src.length;
    while (i < n) {
      var ch = src[i];
      if (ch === '\n') { line++; i++; continue; }
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (ch === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      if (ch === '"' || ch === "'" || ch === '`') {
        var q = ch, s = ''; i++;
        while (i < n && src[i] !== q) {
          var c = src[i];
          if (c === '\\') { var e = src[i + 1]; i += 2; if (e === 'n') s += '\n'; else if (e === 't') s += '\t'; else if (e === 'r') s += ''; else if (e === 'u') { s += String.fromCharCode(parseInt(src.substr(i, 4), 16)); i += 4; } else if (e === 'x') { s += String.fromCharCode(parseInt(src.substr(i, 2), 16)); i += 2; } else if (e === '\n') { line++; } else s += e; continue; }
          if (c === '\n') { if (q !== '`') throw new SSCError('Unclosed string', line); line++; }
          s += c; i++;
        }
        i++; toks.push({ t: 'str', v: s, line: line }); continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1]))) {
        var m = /^(0[xX][0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(src.substr(i, 40));
        toks.push({ t: 'num', v: Number(m[0]), line: line }); i += m[0].length; continue;
      }
      if (/[A-Za-z_$]/.test(ch)) { var w = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.substr(i, 200))[0]; toks.push({ t: 'id', v: w, line: line }); i += w.length; continue; }
      var p = null; for (var k = 0; k < PUNCT.length; k++) if (src.substr(i, PUNCT[k].length) === PUNCT[k]) { p = PUNCT[k]; break; }
      if (!p) throw new SSCError('Unexpected character "' + ch + '"', line);
      toks.push({ t: 'p', v: p, line: line }); i += p.length;
    }
    toks.push({ t: 'eof', v: null, line: line });
    return toks;
  }

  /* ======================= parser (recursive descent -> small AST) ======================= */
  var KEYWORDS = { 'var': 1, 'let': 1, 'const': 1, 'function': 1, 'if': 1, 'else': 1, 'for': 1, 'while': 1, 'do': 1, 'return': 1, 'break': 1, 'continue': 1, 'new': 1, 'typeof': 1, 'true': 1, 'false': 1, 'null': 1, 'undefined': 1, 'in': 1, 'of': 1, 'try': 1, 'catch': 1, 'finally': 1, 'throw': 1, 'switch': 1, 'case': 1, 'default': 1, 'this': 1, 'delete': 1, 'void': 1, 'instanceof': 1 };
  function parse(src) {
    var T = tokenize(src), pos = 0;
    function peek(o) { return T[pos + (o || 0)]; }
    function next() { return T[pos++]; }
    function isP(v, o) { var t = peek(o); return t.t === 'p' && t.v === v; }
    function isK(v) { var t = peek(); return t.t === 'id' && t.v === v; }
    function eatP(v) { if (isP(v)) { pos++; return true; } return false; }
    function expectP(v) { var t = next(); if (t.t !== 'p' || t.v !== v) throw new SSCError('Expected "' + v + '" but found "' + (t.v === null ? 'end of file' : t.v) + '"', t.line); return t; }
    function ident() { var t = next(); if (t.t !== 'id') throw new SSCError('Expected a name but found "' + t.v + '"', t.line); return t.v; }
    function semi() { eatP(';'); }
    function program() { var body = []; while (peek().t !== 'eof') body.push(statement()); return { type: 'Program', body: body }; }
    function block() { expectP('{'); var body = []; while (!isP('}')) { if (peek().t === 'eof') throw new SSCError('Missing "}"', peek().line); body.push(statement()); } expectP('}'); return { type: 'Block', body: body }; }
    function varDecl(kind) {
      var decls = [];
      do { var name = ident(), init = null; if (eatP('=')) init = assign(); decls.push({ name: name, init: init }); } while (eatP(','));
      return { type: 'Var', kind: kind, decls: decls };
    }
    function funcRest(name) {
      expectP('('); var params = [];
      if (!isP(')')) do { params.push(ident()); if (eatP('=')) assign(); } while (eatP(','));
      expectP(')'); var body = block();
      return { type: 'Function', name: name, params: params, body: body };
    }
    function statement() {
      var t = peek(), line = t.line, s;
      if (t.t === 'p' && t.v === '{') return block();
      if (t.t === 'p' && t.v === ';') { pos++; return { type: 'Empty' }; }
      if (t.t === 'id') switch (t.v) {
        case 'var': case 'let': case 'const': pos++; s = varDecl(t.v); semi(); s.line = line; return s;
        case 'function': pos++; var nm = ident(); s = funcRest(nm); return { type: 'FuncDecl', name: nm, fn: s, line: line };
        case 'if': pos++; expectP('('); var test = expr(); expectP(')'); var cons = statement(), alt = null; if (isK('else')) { pos++; alt = statement(); } return { type: 'If', test: test, cons: cons, alt: alt, line: line };
        case 'while': pos++; expectP('('); var wt = expr(); expectP(')'); return { type: 'While', test: wt, body: statement(), line: line };
        case 'do': pos++; var db = statement(); if (!isK('while')) throw new SSCError('Expected while', peek().line); pos++; expectP('('); var dt = expr(); expectP(')'); semi(); return { type: 'DoWhile', test: dt, body: db, line: line };
        case 'for': pos++; expectP('(');
          var init = null;
          if (isK('var') || isK('let') || isK('const')) {
            var kind = next().v;
            if ((peek(1).t === 'id' && (peek(1).v === 'in' || peek(1).v === 'of'))) { var vn = ident(), how = next().v, obj = expr(); expectP(')'); return { type: 'ForIn', name: vn, decl: true, of: how === 'of', obj: obj, body: statement(), line: line }; }
            init = varDecl(kind);
          } else if (!isP(';')) {
            if (peek().t === 'id' && peek(1).t === 'id' && (peek(1).v === 'in' || peek(1).v === 'of')) { var vn2 = ident(), how2 = next().v, obj2 = expr(); expectP(')'); return { type: 'ForIn', name: vn2, of: how2 === 'of', obj: obj2, body: statement(), line: line }; }
            init = { type: 'Expr', expr: expr() };
          }
          expectP(';'); var ft = isP(';') ? null : expr(); expectP(';'); var upd = isP(')') ? null : expr(); expectP(')');
          return { type: 'For', init: init, test: ft, update: upd, body: statement(), line: line };
        case 'return': pos++; var arg = null; if (!isP(';') && !isP('}') && peek().line === line) arg = expr(); semi(); return { type: 'Return', arg: arg, line: line };
        case 'break': pos++; semi(); return { type: 'Break', line: line };
        case 'continue': pos++; semi(); return { type: 'Continue', line: line };
        case 'throw': pos++; var ta = expr(); semi(); return { type: 'Throw', arg: ta, line: line };
        case 'try': pos++; var tb = block(), param = null, cb = null, fb = null;
          if (isK('catch')) { pos++; if (eatP('(')) { param = ident(); expectP(')'); } cb = block(); }
          if (isK('finally')) { pos++; fb = block(); }
          return { type: 'Try', block: tb, param: param, handler: cb, finalizer: fb, line: line };
        case 'switch': pos++; expectP('('); var disc = expr(); expectP(')'); expectP('{'); var cases = [];
          while (!isP('}')) { var c = { test: null, body: [] }; if (isK('case')) { pos++; c.test = expr(); } else if (isK('default')) pos++; else throw new SSCError('Expected case', peek().line); expectP(':'); while (!isP('}') && !isK('case') && !isK('default')) c.body.push(statement()); cases.push(c); }
          expectP('}'); return { type: 'Switch', disc: disc, cases: cases, line: line };
      }
      var e = expr(); semi(); return { type: 'Expr', expr: e, line: line };
    }
    function expr() { var e = assign(); if (isP(',')) { var list = [e]; while (eatP(',')) list.push(assign()); return { type: 'Seq', list: list }; } return e; }
    var ASSIGN = { '=': 1, '+=': 1, '-=': 1, '*=': 1, '/=': 1, '%=': 1 };
    function assign() {
      var line = peek().line;
      // arrow function: (a, b) => ... or a => ...
      if (peek().t === 'id' && isP('=>', 1) && !KEYWORDS[peek().v]) { var p1 = ident(); pos++; return arrowBody([p1], line); }
      if (isP('(')) { var save = pos, depth = 0, k = pos; for (; k < T.length; k++) { if (T[k].t === 'p' && T[k].v === '(') depth++; else if (T[k].t === 'p' && T[k].v === ')') { depth--; if (!depth) break; } }
        if (T[k + 1] && T[k + 1].t === 'p' && T[k + 1].v === '=>') { pos++; var ps = []; if (!isP(')')) do { ps.push(ident()); } while (eatP(',')); expectP(')'); pos++; return arrowBody(ps, line); } pos = save; }
      var left = ternary();
      var t = peek();
      if (t.t === 'p' && ASSIGN[t.v]) {
        if (left.type !== 'Ident' && left.type !== 'Member') throw new SSCError('Cannot assign to that', t.line);
        pos++; return { type: 'Assign', op: t.v, target: left, value: assign(), line: line };
      }
      return left;
    }
    function arrowBody(params, line) { if (isP('{')) return { type: 'Function', params: params, body: block(), line: line }; var e = assign(); return { type: 'Function', params: params, body: { type: 'Block', body: [{ type: 'Return', arg: e }] }, line: line }; }
    function ternary() { var c = binary(0); if (eatP('?')) { var a = assign(); expectP(':'); var b = assign(); return { type: 'Cond', test: c, cons: a, alt: b }; } return c; }
    var PREC = [['||', '??'], ['&&'], ['|'], ['^'], ['&'], ['==', '!=', '===', '!=='], ['<', '>', '<=', '>=', 'in', 'instanceof'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%'], ['**']];
    function binary(level) {
      if (level >= PREC.length) return unary();
      var left = binary(level + 1);
      for (;;) {
        var t = peek(), op = (t.t === 'p' || (t.t === 'id' && (t.v === 'in' || t.v === 'instanceof'))) ? t.v : null;
        if (!op || PREC[level].indexOf(op) < 0) return left;
        pos++; var right = binary(level + 1);
        left = (op === '&&' || op === '||' || op === '??') ? { type: 'Logical', op: op, left: left, right: right } : { type: 'Binary', op: op, left: left, right: right, line: t.line };
      }
    }
    function unary() {
      var t = peek();
      if (t.t === 'p' && (t.v === '!' || t.v === '-' || t.v === '+' || t.v === '~')) { pos++; return { type: 'Unary', op: t.v, arg: unary() }; }
      if (t.t === 'p' && (t.v === '++' || t.v === '--')) { pos++; return { type: 'Update', op: t.v, prefix: true, target: unary() }; }
      if (t.t === 'id' && (t.v === 'typeof' || t.v === 'void' || t.v === 'delete')) { pos++; return { type: 'Unary', op: t.v, arg: unary() }; }
      var e = postfix();
      return e;
    }
    function postfix() {
      var e = callMember();
      var t = peek();
      if (t.t === 'p' && (t.v === '++' || t.v === '--') && t.line === T[pos - 1].line) { pos++; return { type: 'Update', op: t.v, prefix: false, target: e }; }
      return e;
    }
    function args() { var a = []; expectP('('); if (!isP(')')) do { if (isP(')')) break; a.push(assign()); } while (eatP(',')); expectP(')'); return a; }
    function callMember() {
      var e, line = peek().line;
      if (isK('new')) { pos++; var callee = primary(); while (isP('.')) { pos++; callee = { type: 'Member', obj: callee, prop: { type: 'Lit', v: ident() } }; } var a = isP('(') ? args() : []; e = { type: 'New', callee: callee, args: a, line: line }; }
      else e = primary();
      for (;;) {
        if (isP('.')) { pos++; var nm = next(); if (nm.t !== 'id') throw new SSCError('Expected a property name', nm.line); e = { type: 'Member', obj: e, prop: { type: 'Lit', v: nm.v }, line: nm.line }; }
        else if (isP('[')) { pos++; var pe = expr(); expectP(']'); e = { type: 'Member', obj: e, prop: pe, computed: true, line: line }; }
        else if (isP('(')) { var ln = peek().line; e = { type: 'Call', callee: e, args: args(), line: ln }; }
        else return e;
      }
    }
    function primary() {
      var t = next();
      if (t.t === 'num') return { type: 'Lit', v: t.v };
      if (t.t === 'str') return { type: 'Lit', v: t.v };
      if (t.t === 'p' && t.v === '(') { var e = expr(); expectP(')'); return e; }
      if (t.t === 'p' && t.v === '[') { var items = []; while (!isP(']')) { items.push(assign()); if (!eatP(',')) break; } expectP(']'); return { type: 'Array', items: items }; }
      if (t.t === 'p' && t.v === '{') {
        var props = [];
        while (!isP('}')) { var k = next(); var key = k.t === 'id' || k.t === 'str' ? k.v : k.t === 'num' ? String(k.v) : null; if (key === null) throw new SSCError('Bad object key', k.line); var val; if (eatP(':')) val = assign(); else val = { type: 'Ident', name: key }; props.push({ key: key, value: val }); if (!eatP(',')) break; }
        expectP('}'); return { type: 'Object', props: props };
      }
      if (t.t === 'id') {
        if (t.v === 'true') return { type: 'Lit', v: true };
        if (t.v === 'false') return { type: 'Lit', v: false };
        if (t.v === 'null') return { type: 'Lit', v: null };
        if (t.v === 'undefined') return { type: 'Lit', v: undefined };
        if (t.v === 'function') { var nm = peek().t === 'id' ? ident() : null; var f = funcRest(nm); f.line = t.line; return f; }
        if (t.v === 'this') return { type: 'Lit', v: undefined };
        return { type: 'Ident', name: t.v, line: t.line };
      }
      throw new SSCError('Unexpected "' + (t.v === null ? 'end of file' : t.v) + '"', t.line);
    }
    return program();
  }

  /* ======================= interpreter (generators, so core.wait can pause the show) ======================= */
  var BLOCKED = { constructor: 1, __proto__: 1, prototype: 1, __defineGetter__: 1, __defineSetter__: 1, __lookupGetter__: 1, __lookupSetter__: 1, call: 1, apply: 1, bind: 1, valueOf: 0 };
  var STR_METHODS = ['charAt', 'charCodeAt', 'indexOf', 'lastIndexOf', 'substring', 'substr', 'slice', 'split', 'replace', 'toUpperCase', 'toLowerCase', 'trim', 'concat', 'toString', 'startsWith', 'endsWith', 'includes', 'padStart', 'padEnd', 'repeat', 'localeCompare'];
  var ARR_METHODS = ['push', 'pop', 'shift', 'unshift', 'concat', 'slice', 'splice', 'indexOf', 'lastIndexOf', 'join', 'reverse', 'sort', 'map', 'forEach', 'filter', 'some', 'every', 'reduce', 'includes', 'find', 'findIndex', 'toString'];
  var NUM_METHODS = ['toFixed', 'toString', 'toPrecision'];
  var DATE_METHODS = /^(get|set)(UTC)?(FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds|Time|TimezoneOffset)$|^to(ISOString|String|UTCString|DateString|TimeString|LocaleDateString|LocaleTimeString|LocaleString|JSON)$/;
  function Fn(node, scope, interp) { this.node = node; this.scope = scope; this.interp = interp; }
  function Host(name, impl, log) { this.__name = name; this.__impl = impl; this.__log = log; }
  function Stub(name) { this.__name = name; }
  function Wait(s, until) { this.s = s; this.until = until; }
  var BREAK = { k: 'break' }, CONTINUE = { k: 'continue' };
  function Ret(v) { this.v = v; }
  function Scope(parent) { this.vars = Object.create(null); this.parent = parent; }
  Scope.prototype.lookup = function (n) { var s = this; while (s) { if (n in s.vars) return s; s = s.parent; } return null; };

  function Interp(globals, opts) {
    this.global = new Scope(null); this.steps = 0; this.budget = (opts && opts.budget) || 4000; this.calls = {}; this.skipped = {}; this.lastCall = ''; this.includes = (opts && opts.includes) || {};
    for (var k in globals) this.global.vars[k] = globals[k];
  }
  Interp.prototype.skip = function (name) { this.skipped[name] = (this.skipped[name] || 0) + 1; };
  Interp.prototype.getProp = function (o, key, line) {
    if (o === null || o === undefined) throw new SSCError('Cannot read "' + key + '" of ' + o, line);
    key = String(key);
    if (BLOCKED[key]) return undefined;
    if (o instanceof Host) {
      if (Object.prototype.hasOwnProperty.call(o.__impl, key)) return { __hostfn: o.__impl[key], name: o.__name + '.' + key };
      return { __hostfn: null, name: o.__name + '.' + key };
    }
    if (o instanceof Stub) return { __hostfn: null, name: o.__name + '.' + key };
    if (typeof o === 'string') { if (key === 'length') return o.length; if (/^\d+$/.test(key)) return o[+key]; if (STR_METHODS.indexOf(key) >= 0) return { __native: String.prototype[key], self: o }; return undefined; }
    if (typeof o === 'number') { if (NUM_METHODS.indexOf(key) >= 0) return { __native: Number.prototype[key], self: o }; return undefined; }
    if (Array.isArray(o)) { if (key === 'length') return o.length; if (/^\d+$/.test(key)) return o[+key]; if (ARR_METHODS.indexOf(key) >= 0) return { __native: Array.prototype[key], self: o, arr: true }; return Object.prototype.hasOwnProperty.call(o, key) ? o[key] : undefined; }
    if (o instanceof Date) { if (DATE_METHODS.test(key)) return { __native: Date.prototype[key], self: o }; return undefined; }
    if (o instanceof Fn) return undefined;
    if (o.__safeStatic) { return Object.prototype.hasOwnProperty.call(o, key) ? o[key] : undefined; }
    if (typeof o === 'function') return undefined;
    if (typeof o === 'object') return Object.prototype.hasOwnProperty.call(o, key) ? o[key] : (key === 'hasOwnProperty' ? { __native: Object.prototype.hasOwnProperty, self: o } : undefined);
    return undefined;
  };
  Interp.prototype.setProp = function (o, key, v, line) {
    key = String(key);
    if (BLOCKED[key]) throw new SSCError('Not allowed: ' + key, line);
    if (o instanceof Host || o instanceof Stub || o === null || o === undefined || typeof o !== 'object' || o.__safeStatic || o instanceof Date) throw new SSCError('Cannot set "' + key + '" here', line);
    if (Array.isArray(o) && ARR_METHODS.indexOf(key) >= 0) throw new SSCError('Cannot set "' + key + '" on a list', line);
    o[key] = v;
  };
  // Run a user function to the end without pausing (for callbacks handed to sort/map/forEach).
  Interp.prototype.syncFn = function (f) {
    var self = this;
    return function () { var g = self.callFn(f, Array.prototype.slice.call(arguments)), r; do { r = g.next(); if (!r.done && r.value instanceof Wait) throw new SSCError('core.wait inside a list callback is not supported'); } while (!r.done); return r.value; };
  };
  Interp.prototype.callFn = function* (f, argv) {
    var sc = new Scope(f.scope), node = f.node;
    node.params.forEach(function (p, i) { sc.vars[p] = argv[i]; });
    sc.vars.arguments = argv;
    this.hoist(node.body.body, sc);
    try { yield* this.execBlock(node.body.body, sc); } catch (e) { if (e instanceof Ret) return e.v; throw e; }
    return undefined;
  };
  Interp.prototype.hoist = function (body, sc) {
    for (var i = 0; i < body.length; i++) { var s = body[i]; if (s.type === 'FuncDecl') sc.vars[s.name] = new Fn(s.fn, sc, this); }
  };
  Interp.prototype.tickStep = function* () { if (++this.steps % this.budget === 0) yield 'tick'; };
  Interp.prototype.run = function* (prog) { this.hoist(prog.body, this.global); yield* this.execBlock(prog.body, this.global); };
  Interp.prototype.execBlock = function* (body, sc) { for (var i = 0; i < body.length; i++) yield* this.exec(body[i], sc); };
  Interp.prototype.declare = function (sc, kind, name, v) { var target = sc; if (kind === 'var') { while (target.parent && !target.fnScope && target !== this.global && target.isBlock) target = target.parent; } target.vars[name] = v; };
  Interp.prototype.exec = function* (s, sc) {
    yield* this.tickStep();
    switch (s.type) {
      case 'Expr': yield* this.ev(s.expr, sc); return;
      case 'Var': for (var i = 0; i < s.decls.length; i++) { var d = s.decls[i], v = d.init ? yield* this.ev(d.init, sc) : undefined; if (d.init || !(d.name in sc.vars)) sc.vars[d.name] = v; } return;
      case 'FuncDecl': return;
      case 'Empty': return;
      case 'Block': var bs = new Scope(sc); bs.isBlock = true; this.hoist(s.body, bs); bs.vars = sc.vars; yield* this.execBlock(s.body, bs); return;
      case 'If': if (yield* this.ev(s.test, sc)) yield* this.exec(s.cons, sc); else if (s.alt) yield* this.exec(s.alt, sc); return;
      case 'While': while (yield* this.ev(s.test, sc)) { try { yield* this.exec(s.body, sc); } catch (e) { if (e === BREAK) break; if (e === CONTINUE) continue; throw e; } } return;
      case 'DoWhile': do { try { yield* this.exec(s.body, sc); } catch (e) { if (e === BREAK) break; if (e !== CONTINUE) throw e; } } while (yield* this.ev(s.test, sc)); return;
      case 'For':
        if (s.init) yield* this.exec(s.init, sc);
        for (; s.test ? yield* this.ev(s.test, sc) : true; s.update && (yield* this.ev(s.update, sc))) {
          try { yield* this.exec(s.body, sc); } catch (e) { if (e === BREAK) break; if (e === CONTINUE) continue; throw e; }
        }
        return;
      case 'ForIn':
        var obj = yield* this.ev(s.obj, sc), keys;
        if (s.of) keys = Array.isArray(obj) ? obj.slice() : typeof obj === 'string' ? obj.split('') : [];
        else keys = Array.isArray(obj) ? obj.map(function (x, k) { return String(k); }) : (obj && typeof obj === 'object' && !(obj instanceof Host) && !(obj instanceof Stub)) ? Object.keys(obj) : [];
        for (var k2 = 0; k2 < keys.length; k2++) { this.assignName(s.name, keys[k2], sc, s.decl); try { yield* this.exec(s.body, sc); } catch (e) { if (e === BREAK) break; if (e === CONTINUE) continue; throw e; } }
        return;
      case 'Return': throw new Ret(s.arg ? yield* this.ev(s.arg, sc) : undefined);
      case 'Break': throw BREAK;
      case 'Continue': throw CONTINUE;
      case 'Throw': throw new SSCError('Script threw: ' + (yield* this.ev(s.arg, sc)), s.line);
      case 'Try':
        try { yield* this.exec(s.block, sc); }
        catch (e) { if (e instanceof Ret || e === BREAK || e === CONTINUE) throw e; if (s.handler) { var cs = new Scope(sc); if (s.param) cs.vars[s.param] = e && e.message ? e.message : e; yield* this.execBlock(s.handler.body, cs); } else throw e; }
        finally { if (s.finalizer) yield* this.exec(s.finalizer, sc); }
        return;
      case 'Switch':
        var dv = yield* this.ev(s.disc, sc), matched = false;
        try {
          for (var c = 0; c < s.cases.length; c++) { var cs2 = s.cases[c]; if (!matched) { if (cs2.test === null) continue; matched = (yield* this.ev(cs2.test, sc)) === dv; } if (matched) yield* this.execBlock(cs2.body, sc); }
          if (!matched) { var di = -1; s.cases.forEach(function (q, i2) { if (q.test === null) di = i2; }); if (di >= 0) for (var c2 = di; c2 < s.cases.length; c2++) yield* this.execBlock(s.cases[c2].body, sc); }
        } catch (e) { if (e !== BREAK) throw e; }
        return;
    }
    throw new SSCError('Unsupported statement ' + s.type, s.line);
  };
  Interp.prototype.assignName = function (name, v, sc, decl) { if (decl) { sc.vars[name] = v; return; } var f = sc.lookup(name); (f || this.global).vars[name] = v; };
  Interp.prototype.lookupName = function (name, sc, line) {
    var f = sc.lookup(name); if (f) return f.vars[name];
    if (/^[A-Z][A-Za-z]*(Mgr|Manager)$|^(MilkyWay|ZodiacalLight|SolarSystem|Satellites|Oculars|Supernovae|Novae|Exoplanets|Quasars|Pulsars|MeteorShowers|Observability|Scenery3d|RemoteSync|StelMainView|StelGui|AngleMeasure|ArchaeoLines|EquationOfTime|TelescopeControl|Calendars|LensDistortionEstimator|NavStars|PointerCoordinates|StelSkyDrawer|StelSkyLayerMgr|StelSkyCultureMgr|StelAudioMgr|StelVideoMgr|ScreenImageMgr|SporadicMeteorMgr|HighlightMgr|MarkerMgr|SpecialMarkersMgr|NomenclatureMgr|ToastMgr|AsterismMgr|CustomObjectMgr|StarMgr|NebulaMgr|LandscapeMgr|GridLinesMgr|ConstellationMgr|LabelMgr|StelMovementMgr|StelObjectMgr|StelPropertyMgr|StelActionMgr)$/.test(name)) return new Stub(name);
    throw new SSCError('"' + name + '" is not defined', line);
  };
  Interp.prototype.ev = function* (e, sc) {
    switch (e.type) {
      case 'Lit': return e.v;
      case 'Ident': return this.lookupName(e.name, sc, e.line);
      case 'Array': var a = []; for (var i = 0; i < e.items.length; i++) a.push(yield* this.ev(e.items[i], sc)); return a;
      case 'Object': var o = {}; for (var j = 0; j < e.props.length; j++) { if (BLOCKED[e.props[j].key]) continue; o[e.props[j].key] = yield* this.ev(e.props[j].value, sc); } return o;
      case 'Function': var fn = new Fn(e, sc, this); if (e.name) { /* named function expression */ } return fn;
      case 'Seq': var r; for (var k = 0; k < e.list.length; k++) r = yield* this.ev(e.list[k], sc); return r;
      case 'Member': var ob = yield* this.ev(e.obj, sc), key = e.computed ? yield* this.ev(e.prop, sc) : e.prop.v; var pv = this.getProp(ob, key, e.line); return (pv && pv.__hostfn !== undefined) ? (pv.__hostfn ? pv : this.stubFn(pv.name)) : pv;
      case 'Cond': return (yield* this.ev(e.test, sc)) ? yield* this.ev(e.cons, sc) : yield* this.ev(e.alt, sc);
      case 'Logical': var l = yield* this.ev(e.left, sc); if (e.op === '&&') return l ? yield* this.ev(e.right, sc) : l; if (e.op === '??') return (l === null || l === undefined) ? yield* this.ev(e.right, sc) : l; return l ? l : yield* this.ev(e.right, sc);
      case 'Unary':
        if (e.op === 'typeof') { var tv; try { tv = yield* this.ev(e.arg, sc); } catch (x) { if (x instanceof SSCError) return 'undefined'; throw x; } return tv instanceof Fn || (tv && (tv.__hostfn || tv.__native)) ? 'function' : tv instanceof Host || tv instanceof Stub ? 'object' : typeof tv; }
        if (e.op === 'delete') { if (e.arg.type === 'Member') { var dob = yield* this.ev(e.arg.obj, sc), dk = e.arg.computed ? yield* this.ev(e.arg.prop, sc) : e.arg.prop.v; if (dob && typeof dob === 'object' && !(dob instanceof Host) && !BLOCKED[dk]) delete dob[dk]; } return true; }
        var u = yield* this.ev(e.arg, sc);
        return e.op === '!' ? !u : e.op === '-' ? -u : e.op === '+' ? +u : e.op === '~' ? ~u : undefined;
      case 'Binary':
        var x1 = yield* this.ev(e.left, sc), x2 = yield* this.ev(e.right, sc);
        switch (e.op) {
          case '+': return x1 + x2; case '-': return x1 - x2; case '*': return x1 * x2; case '/': return x1 / x2; case '%': return x1 % x2; case '**': return Math.pow(x1, x2);
          case '==': return x1 == x2; case '!=': return x1 != x2; case '===': return x1 === x2; case '!==': return x1 !== x2; // eslint-disable-line eqeqeq
          case '<': return x1 < x2; case '>': return x1 > x2; case '<=': return x1 <= x2; case '>=': return x1 >= x2;
          case '&': return x1 & x2; case '|': return x1 | x2; case '^': return x1 ^ x2; case '<<': return x1 << x2; case '>>': return x1 >> x2; case '>>>': return x1 >>> x2;
          case 'in': return x2 && typeof x2 === 'object' && !(x2 instanceof Host) ? Object.prototype.hasOwnProperty.call(x2, x1) : false;
          case 'instanceof': return false;
        }
        throw new SSCError('Unsupported operator ' + e.op, e.line);
      case 'Assign':
        var val = yield* this.ev(e.value, sc);
        if (e.op !== '=') { var cur = yield* this.ev(e.target, sc); val = e.op === '+=' ? cur + val : e.op === '-=' ? cur - val : e.op === '*=' ? cur * val : e.op === '/=' ? cur / val : cur % val; }
        yield* this.store(e.target, val, sc); return val;
      case 'Update':
        var old = Number(yield* this.ev(e.target, sc)), nv = e.op === '++' ? old + 1 : old - 1; yield* this.store(e.target, nv, sc); return e.prefix ? nv : old;
      case 'New':
        var ctor = yield* this.ev(e.callee, sc), cargs = []; for (var q = 0; q < e.args.length; q++) cargs.push(yield* this.ev(e.args[q], sc));
        if (ctor && ctor.__ctor) return ctor.__ctor.apply(null, cargs);
        if (ctor instanceof Fn) { var inst = {}; return inst; }
        throw new SSCError('Cannot use "new" with that', e.line);
      case 'Call': return yield* this.call(e, sc);
    }
    throw new SSCError('Unsupported expression ' + e.type, e.line);
  };
  Interp.prototype.store = function* (t, v, sc) {
    if (t.type === 'Ident') { this.assignName(t.name, v, sc, false); return; }
    var ob = yield* this.ev(t.obj, sc), key = t.computed ? yield* this.ev(t.prop, sc) : t.prop.v; this.setProp(ob, key, v, t.line);
  };
  Interp.prototype.stubFn = function (name) { return { __hostfn: null, name: name }; };
  Interp.prototype.call = function* (e, sc) {
    var f = yield* this.ev(e.callee, sc), argv = [];
    for (var i = 0; i < e.args.length; i++) argv.push(yield* this.ev(e.args[i], sc));
    if (f instanceof Fn) return yield* this.callFn(f, argv);
    if (f && f.__hostfn !== undefined) {
      var name = f.name; this.lastCall = name + '(' + argv.map(function (a) { return typeof a === 'string' ? JSON.stringify(a.length > 40 ? a.slice(0, 40) + '…' : a) : typeof a === 'number' ? +a.toFixed(4) : String(a); }).join(', ') + ')';
      this.calls[name] = (this.calls[name] || 0) + 1;
      if (!f.__hostfn) { this.skip(name); return undefined; }
      var r = f.__hostfn.apply(null, argv);
      if (r instanceof Wait) { yield r; return undefined; }
      if (r && r.__include) { yield* this.runInclude(r.__include, e.line); return undefined; }
      return r;
    }
    if (f && f.__native) {
      var self = this, nargs = argv.map(function (a) { return a instanceof Fn ? self.syncFn(a) : a; });
      if (f.__native === String.prototype.replace && nargs[0] && typeof nargs[0] !== 'string') nargs[0] = String(nargs[0]);
      return f.__native.apply(f.self, nargs);
    }
    if (typeof f === 'function' && f.__safe) { var self2 = this; return f.apply(null, argv.map(function (a) { return a instanceof Fn ? self2.syncFn(a) : a; })); }
    var nm = e.callee.type === 'Member' ? (e.callee.prop.v || '?') : (e.callee.name || '?');
    throw new SSCError('"' + nm + '" is not a function', e.line);
  };
  Interp.prototype.runInclude = function* (file, line) {
    var src = this.includes[file];
    if (src === undefined) { this.skip('include("' + file + '")'); return; }
    var prog; try { prog = parse(src); } catch (err) { throw new SSCError('In ' + file + ': ' + err.message, line); }
    this.hoist(prog.body, this.global); yield* this.execBlock(prog.body, this.global);
  };

  /* ---------- safe built-ins handed to scripts ---------- */
  function safe(f) { f.__safe = true; return f; }
  function builtins() {
    var M = { __safeStatic: true }; Object.getOwnPropertyNames(Math).forEach(function (k) { var v = Math[k]; M[k] = typeof v === 'function' ? safe(v.bind(Math)) : v; });
    var mkArr = function () { if (arguments.length === 1 && typeof arguments[0] === 'number') return new Array(Math.min(arguments[0], 100000)); return Array.prototype.slice.call(arguments); };
    var ArrayC = safe(mkArr); ArrayC.__ctor = mkArr; ArrayC.__safeStatic = true; ArrayC.isArray = safe(function (a) { return Array.isArray(a); });
    var mkDate = function () { var a = arguments; return a.length === 0 ? new Date() : a.length === 1 ? new Date(a[0]) : new Date(Date.UTC.apply(null, a)); };
    var DateC = safe(function () { return new Date().toString(); }); DateC.__ctor = mkDate; DateC.__safeStatic = true; DateC.now = safe(function () { return Date.now(); }); DateC.UTC = safe(function () { return Date.UTC.apply(null, arguments); }); DateC.parse = safe(function (s) { return Date.parse(s); });
    var ObjectC = safe(function () { return {}; }); ObjectC.__ctor = function () { return {}; }; ObjectC.__safeStatic = true; ObjectC.keys = safe(function (o) { return o && typeof o === 'object' && !(o instanceof Host) ? Object.keys(o) : []; });
    var StringC = safe(function (x) { return String(x); }); StringC.__ctor = function (x) { return String(x); }; StringC.fromCharCode = safe(String.fromCharCode);
    var NumberC = safe(function (x) { return Number(x); }); NumberC.__ctor = function (x) { return Number(x); };
    return {
      Math: M, Array: ArrayC, Date: DateC, Object: ObjectC, String: StringC, Number: NumberC, JSON: { __safeStatic: true, stringify: safe(function (v) { try { return JSON.stringify(v); } catch (e) { return ''; } }) },
      parseInt: safe(parseInt), parseFloat: safe(parseFloat), isNaN: safe(isNaN), isFinite: safe(isFinite), Infinity: Infinity, NaN: NaN,
      print: safe(function () {}), console: { __safeStatic: true, log: safe(function () {}) }
    };
  }

  /* ======================= the Stellarium API, mapped onto the theatre ======================= */
  var EXTRA_PLACES = {   // places some classic scripts name, beyond the theatre's city list
    'uraniborg': ['Uraniborg, Denmark', 55.9077, 12.6966, 'Europe/Copenhagen'], 'paris': ['Paris, France', 48.86, 2.35, 'Europe/Paris'],
    'greenwich': ['Greenwich, London', 51.48, 0.0, 'Europe/London'], 'london': ['London, England', 51.51, -0.13, 'Europe/London'],
    'cairo': ['Cairo, Egypt', 30.04, 31.24, 'Africa/Cairo'], 'stonehenge': ['Stonehenge, England', 51.1789, -1.8262, 'Europe/London'],
    'chichen itza': ['Chichén Itzá, Mexico', 20.684, -88.568, 'America/Merida'], 'mauna kea': ['Mauna Kea, Hawaii', 19.82, -155.47, 'Pacific/Honolulu']
  };
  function parseAngle(v, hours) {
    if (typeof v === 'number') return v;
    var s = String(v).trim(), neg = /^-/.test(s), m = s.replace(/^[+-]/, '').match(/[\d.]+/g) || ['0'];
    var val = (+m[0]) + (+(m[1] || 0)) / 60 + (+(m[2] || 0)) / 3600; if (/h/i.test(s) || hours) val *= 15;
    return neg ? -val : val;
  }
  function StellariumAPI(host, player) {
    var H = host, labels = {}, nextLabel = 1, ignored = {};
    function handled(name) { ignored[name] = (ignored[name] || 0) + 1; }
    function noop(name) { return function () { handled(name); }; }
    function feature(name) { return function () { player.interp.skip(name); }; }
    function bool(b) { return !(b === false || b === 0 || b === 'false' || b === undefined && false); }
    var selected = null;
    function setSel(t, line) { selected = t; if (t) H.select(t, line); }
    function parseDate(str, spec) {
      var s = String(str).trim(), now = H.getTime();
      if (s === 'now') return Date.now();
      var rel = s.match(/^([+-])\s*(\d*\.?\d+)\s*(sidereal\s+)?(second|minute|hour|day|week|month|year)s?$/i);
      if (rel) { var nn = (rel[1] === '-' ? -1 : 1) * +rel[2], unit = rel[4].toLowerCase(), side = !!rel[3];
        if (unit === 'month' || unit === 'year') { var p = H.wallParts(now, 'UTC'); if (unit === 'month') p.mo += nn; else p.y += nn; return H.wallToMs(p.y, p.mo, p.d, p.h, p.mi, 'UTC') + p.s * 1000; }
        var sec = { second: 1, minute: 60, hour: 3600, day: side ? 86164.0905 : 86400, week: 604800 }[unit]; return now + nn * sec * 1000; }
      var m = s.match(/^(-?\d{1,6})[-:](\d{1,2})[-:](\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?)?/);
      if (!m) return null;
      var y = +m[1], mo = +m[2], d = +m[3], h = +(m[4] || 0), mi = +(m[5] || 0), se = +(m[6] || 0);
      var tz = (spec === 'local') ? H.tz() : 'UTC';
      return H.wallToMs(y, mo, d, h, mi, tz) + se * 1000;
    }
    function iso(ms, tz) { var p = H.wallParts(ms, tz || 'UTC'), z = function (n) { return (n < 10 ? '0' : '') + n; }; return (p.y < 0 ? '-' : '') + String(Math.abs(p.y)).padStart(4, '0') + '-' + z(p.mo) + '-' + z(p.d) + 'T' + z(p.h) + ':' + z(p.mi) + ':' + z(p.s); }
    function findPlace(name) {
      var low = String(name).toLowerCase(), city = low.split(',')[0].trim();
      var c = H.cities.filter(function (q) { var n = q.name.toLowerCase(); return n === low || n.split(',')[0].split(' (')[0].trim() === city; })[0];
      if (c) return c;
      if (EXTRA_PLACES[city]) { var e = EXTRA_PLACES[city]; return { id: 'x-' + city, name: e[0], lat: e[1], lon: e[2], tz: e[3] }; }
      return null;
    }
    function dumpLabel(id) { var L = labels[id]; if (L && L.mesh) { H.labelGroup().remove(L.mesh); } delete labels[id]; }
    function domeLabel(text, color, size, where) { var m = H.makeLabel(String(text), color || '#ffffff', Math.max(0.6, Math.min(2.2, (size || 14) / 14)), {}); H.labelGroup().add(m); return { text: String(text), color: color, where: where, mesh: m }; }
    var clearPresets = {
      natural: { lines: false, cons: false, names: false, grid: false, eq: false, ecl: false, ground: true, daylight: true, painted: true },
      starchart: { lines: true, cons: true, names: true, grid: false, eq: true, ecl: false, ground: true, daylight: false, painted: true },
      deepspace: { lines: false, cons: false, names: false, grid: false, eq: false, ecl: false, ground: false, daylight: false, painted: true },
      galactic: { lines: false, cons: false, names: false, grid: false, eq: false, ecl: false, ground: false, daylight: false, painted: true },
      supergalactic: { lines: false, cons: false, names: false, grid: false, eq: false, ecl: false, ground: false, daylight: false, painted: true }
    };
    var core = {
      wait: function (s) { return new Wait(Math.max(0, +s || 0)); },
      waitFor: function (dt, spec) { var t = parseDate(dt, spec); return t === null ? new Wait(0) : new Wait(0, t); },
      setDate: function (str, spec) { var t = parseDate(str, spec); if (t === null) { player.interp.skip('core.setDate("' + str + '")'); return; } H.setTime(t); },
      getDate: function (spec) { return iso(H.getTime(), spec === 'local' ? H.tz() : 'UTC'); },
      setJDay: function (jd) { H.setTime((+jd - 2440587.5) * 86400000); }, getJDay: function () { return H.getTime() / 86400000 + 2440587.5; },
      setMJDay: function (mjd) { H.setTime((+mjd + 2400000.5 - 2440587.5) * 86400000); }, getMJDay: function () { return H.getTime() / 86400000 + 2440587.5 - 2400000.5; },
      setTimeRate: function (r) { H.setCustomRate(+r); }, getTimeRate: function () { return H.rate(); },
      setRealTime: function () { H.setTime(Date.now()); H.setCustomRate(1); }, isRealTime: function () { return Math.abs(H.getTime() - Date.now()) < 60000 && H.rate() === 1; },
      setObserverLocation: function (a, b, c, d, e) {
        if (typeof a === 'string') { var p = findPlace(a); if (p) H.setPlaceObj(p); else player.interp.skip('place "' + a + '"'); return; }
        var lon = +a, lat = +b; if (isNaN(lon) || isNaN(lat)) return; H.setLatLon(lat, lon, typeof e === 'string' && e ? e : undefined);
      },
      getObserverLocation: function () { return H.place().name; },
      getObserverLocationInfo: function () { var p = H.place(); return { longitude: p.lon, latitude: p.lat, altitude: 0, location: p.name, planet: 'Earth', 'planet-name': 'Earth' }; },
      goHome: function () { H.setPlaceById(H.cities[0].id); },
      selectObjectByName: function (name, pointer) { var t = H.findObject(name); if (!t) { player.interp.skip('object "' + name + '"'); selected = null; H.unselect(); return; } setSel(t); },
      selectConstellationByName: function (name) { core.selectObjectByName(name); },
      getSelectedObjectInfo: function () { return selected ? H.objectInfo(selected) || {} : {}; },
      getObjectInfo: function (name) { var t = H.findObject(name); return t ? H.objectInfo(t) || {} : {}; },
      getObjectPosition: function (name) { var t = H.findObject(name); return t ? H.objectInfo(t) || {} : {}; },
      moveToAltAzi: function (alt, az) { H.point({ kind: 'altaz', alt: parseAngle(alt), az: parseAngle(az), title: '' }); },
      moveToRaDec: function (ra, dec) { H.point({ kind: 'radec', ra: parseAngle(ra), dec: parseAngle(dec), title: '' }); },
      moveToRaDecJ2000: function (ra, dec) { core.moveToRaDec(ra, dec); },
      moveToSelectedObject: function () { if (selected) H.point(selected); },
      clear: function (state) { var p = clearPresets[String(state || 'natural').toLowerCase()]; if (!p) { player.interp.skip('core.clear("' + state + '")'); return; } for (var k in p) H.layers[k] = p[k]; H.refresh(); },
      getEnv: function () { return ''; }, isModuleLoaded: function () { return false; }, translate: function (s) { return s; },
      getScreenWidth: function () { return 1920; }, getScreenHeight: function () { return 1080; },
      getViewAltitudeAngle: function () { return 30; }, getViewAzimuthAngle: function () { return 180; },
      getSkyCulture: function () { return 'modern'; }, getSkyCultureName: function () { return 'Modern'; }, getSkyCultureNameI18n: function () { return 'Modern'; }, getAllSkyCultureIDs: function () { return ['modern']; },
      setSkyCulture: function (c) { if (String(c) !== 'modern' && String(c) !== 'western') player.interp.skip('core.setSkyCulture("' + c + '")'); },
      getDeltaTAlgorithm: function () { return 'Default'; }, getAppLanguage: function () { return 'en'; }, getVersion: function () { return '0.0'; },
      debug: noop('core.debug'), output: noop('core.output'), resetOutput: noop('core.resetOutput'),
      setGuiVisible: noop('core.setGuiVisible'), setMountMode: noop('core.setMountMode'), setMinFps: noop('core.setMinFps'), setMaxFps: noop('core.setMaxFps'),
      setDiskViewport: noop('core.setDiskViewport'), setSelectedObjectInfo: noop('core.setSelectedObjectInfo'), setDeltaTAlgorithm: noop('core.setDeltaTAlgorithm'),
      setTimezone: noop('core.setTimezone'), setProjectionMode: noop('core.setProjectionMode'), setFlagGravityLabels: noop('core.setFlagGravityLabels'),
      quitStellarium: function () { player.stop(); }, screenshot: feature('core.screenshot'), setBortleScaleIndex: feature('core.setBortleScaleIndex')
    };
    var LabelMgr = {
      labelScreen: function (text, x, y, visible, size, color) { var id = nextLabel++; if (/\b(Ctrl|Alt|Shift)\s*\+|toolbar|keyboard shortcut/i.test(String(text))) { player.interp.skip('screen label about Stellarium\'s own keys or toolbar'); return id; } labels[id] = { screen: true, text: String(text), x: +x || 0, y: +y || 0, visible: !!visible, size: size, color: color || '#ffffff', order: id }; return id; },
      labelObject: function (text, obj, visible, size, color) { var t = H.findObject(obj); if (!t) { player.interp.skip('label on "' + obj + '"'); return -1; } var id = nextLabel++; labels[id] = domeLabel(text, color, size, t); labels[id].visible = !!visible; return id; },
      labelHorizon: function (text, az, alt, visible, size, color) { var id = nextLabel++; labels[id] = domeLabel(text, color, size, { kind: 'altaz', az: parseAngle(az), alt: parseAngle(alt) }); labels[id].visible = !!visible; return id; },
      labelEquatorial: function (text, ra, dec, visible, size, color) { var id = nextLabel++; labels[id] = domeLabel(text, color, size, { kind: 'radec', ra: parseAngle(ra, typeof ra === 'string' && /h/i.test(ra)), dec: parseAngle(dec) }); labels[id].visible = !!visible; return id; },
      setLabelShow: function (id, b) { if (labels[id]) labels[id].visible = !!b; H.refresh(); }, getLabelShow: function (id) { return !!(labels[id] && labels[id].visible); },
      setLabelText: function (id, t) { if (labels[id]) labels[id].text = String(t); },
      deleteLabel: function (id) { dumpLabel(id); H.refresh(); }, deleteAllLabels: function () { Object.keys(labels).forEach(dumpLabel); H.refresh(); return 0; }
    };
    function flag(key) { return function (b) { H.layers[key] = !!b; H.refresh(); }; }
    function getFlag(key) { return function () { return !!H.layers[key]; }; }
    var api = {
      core: core, LabelMgr: LabelMgr,
      ConstellationMgr: { setFlagLines: flag('lines'), getFlagLines: getFlag('lines'), setFlagLabels: flag('cons'), getFlagLabels: getFlag('cons'),
        setFlagArt: function (b) { if (b) player.interp.skip('ConstellationMgr.setFlagArt (no constellation art)'); }, getFlagArt: function () { return false; },
        setFlagBoundaries: function (b) { if (b) player.interp.skip('ConstellationMgr.setFlagBoundaries (no boundaries)'); }, getFlagBoundaries: function () { return false; },
        setFlagIsolateSelected: noop('ConstellationMgr.setFlagIsolateSelected'), setArtIntensity: noop('ConstellationMgr.setArtIntensity'), deselectConstellations: noop('ConstellationMgr.deselectConstellations'),
        selectConstellation: function (n) { core.selectObjectByName(n); },
        getConstellationsEnglishNames: function () { return player.constellationNames(); } },
      GridLinesMgr: { setFlagAzimuthalGrid: flag('grid'), getFlagAzimuthalGrid: getFlag('grid'), setFlagEquatorGrid: flag('eq'), setFlagEquatorLine: flag('eq'), setFlagEquatorJ2000Line: flag('eq'),
        setFlagEclipticLine: flag('ecl'), setFlagEclipticGrid: flag('ecl'), setFlagEclipticJ2000Line: flag('ecl'), getFlagEquatorGrid: getFlag('eq'), getFlagEclipticLine: getFlag('ecl'),
        setFlagGridlines: function (b) { if (!b) { H.layers.grid = H.layers.eq = H.layers.ecl = false; H.refresh(); } } },
      StelMovementMgr: {
        zoomTo: function (fov) { H.zoomPicture(+fov < 25); }, autoZoomIn: function () { H.zoomPicture(true); }, autoZoomOut: function () { H.zoomPicture(false); },
        setFlagTracking: noop('StelMovementMgr.setFlagTracking'), setEquatorialMount: noop('StelMovementMgr.setEquatorialMount'), setFlagEnableZoomKeys: noop('StelMovementMgr.setFlagEnableZoomKeys'),
        setFlagEnableMoveKeys: noop('StelMovementMgr.setFlagEnableMoveKeys'), setFlagLockEquPos: noop('StelMovementMgr.setFlagLockEquPos'), setMaxFov: noop('StelMovementMgr.setMaxFov'),
        getCurrentFov: function () { return 60; }, lookNorth: function () { H.point({ kind: 'altaz', alt: 25, az: 0, title: 'North' }); }, lookSouth: function () { H.point({ kind: 'altaz', alt: 25, az: 180, title: 'South' }); },
        lookEast: function () { H.point({ kind: 'altaz', alt: 25, az: 90, title: 'East' }); }, lookWest: function () { H.point({ kind: 'altaz', alt: 25, az: 270, title: 'West' }); }, lookZenith: function () { H.point({ kind: 'altaz', alt: 89, az: 180, title: 'Overhead' }); }
      },
      LandscapeMgr: { setFlagLandscape: flag('ground'), getFlagLandscape: getFlag('ground'), setFlagAtmosphere: flag('daylight'), getFlagAtmosphere: getFlag('daylight'), setFlagCardinalPoints: flag('compass'), getFlagCardinalPoints: getFlag('compass'),
        setFlagFog: noop('LandscapeMgr.setFlagFog'), getFlagFog: function () { return false; }, getCurrentLandscapeName: function () { return 'Theatre'; }, getCurrentLandscapeID: function () { return 'theatre'; },
        setCurrentLandscapeName: feature('LandscapeMgr.setCurrentLandscapeName (one landscape here)'), setCurrentLandscapeID: feature('LandscapeMgr.setCurrentLandscapeID (one landscape here)'),
        getAllLandscapeIDs: function () { return ['theatre']; }, setFlagLandscapeSetsLocation: noop('LandscapeMgr.setFlagLandscapeSetsLocation'), setFlagIllumination: noop('LandscapeMgr.setFlagIllumination'), setFlagLabels: noop('LandscapeMgr.setFlagLabels') },
      SolarSystem: { setFlagLabels: flag('planets'), getFlagLabels: getFlag('planets'), setFlagPlanets: noop('SolarSystem.setFlagPlanets'), setLabelsAmount: noop('SolarSystem.setLabelsAmount'),
        setFlagOrbits: function (b) { if (b) player.interp.skip('SolarSystem.setFlagOrbits (no orbit lines)'); }, setFlagTrails: function (b) { if (b) player.interp.skip('SolarSystem.setFlagTrails'); }, setFlagMoonScale: noop('SolarSystem.setFlagMoonScale') },
      StarMgr: { setFlagLabels: flag('names'), getFlagLabels: getFlag('names'), setFlagStars: flag('painted'), getFlagStars: getFlag('painted'), setLabelsAmount: noop('StarMgr.setLabelsAmount') },
      NebulaMgr: { setFlagHints: noop('NebulaMgr.setFlagHints'), setFlagShow: noop('NebulaMgr.setFlagShow'), getFlagHints: function () { return true; } },
      MilkyWay: { setFlagShow: function (b) { H.setRealSky(!!b); }, getFlagShow: function () { return H.S.survey.on; }, setIntensity: function (v) { H.S.survey.gain = Math.max(0.4, Math.min(3, +v || 1)); H.refresh(); }, getIntensity: function () { return H.S.survey.gain; } },
      StelSkyDrawer: { setAbsoluteStarScale: noop('StelSkyDrawer.setAbsoluteStarScale'), setRelativeStarScale: noop('StelSkyDrawer.setRelativeStarScale'), getAbsoluteStarScale: function () { return 1; }, getRelativeStarScale: function () { return 1; },
        setFlagStarMagnitudeLimit: noop('StelSkyDrawer.setFlagStarMagnitudeLimit'), setFlagNebulaMagnitudeLimit: noop('StelSkyDrawer.setFlagNebulaMagnitudeLimit'), setCustomStarMagnitudeLimit: noop('StelSkyDrawer.setCustomStarMagnitudeLimit'),
        setCustomNebulaMagnitudeLimit: noop('StelSkyDrawer.setCustomNebulaMagnitudeLimit'), setBortleScaleIndex: noop('StelSkyDrawer.setBortleScaleIndex'), setFlagTwinkle: noop('StelSkyDrawer.setFlagTwinkle') },
      StelSkyCultureMgr: { setScreenLabelStyle: noop('StelSkyCultureMgr.setScreenLabelStyle'), getScreenLabelStyle: function () { return 'Modern'; }, setCurrentSkyCultureID: function (c) { core.setSkyCulture(c); } },
      include: function (file) { return { __include: String(file) }; }
    };
    api.__labels = labels; api.__ignored = ignored;
    api.__placeLabels = function () {
      Object.keys(labels).forEach(function (id) {
        var L = labels[id]; if (!L.mesh) return;
        var g = L.where.kind ? H.target(L.where) : null; if (!g) { L.mesh.visible = false; return; }
        L.mesh.visible = L.visible && (g.alt > -0.5 || !H.layers.ground); if (L.mesh.visible) H.placeLabel(L.mesh, g.dir, -1.1);
      });
    };
    api.__screenLines = function () { return Object.keys(labels).map(function (k) { return labels[k]; }).filter(function (L) { return L.screen && L.visible && L.text.trim(); }).sort(function (a, b) { return a.y - b.y || a.order - b.order; }); };
    api.__reset = function () { Object.keys(labels).forEach(dumpLabel); selected = null; };
    return api;
  }

  /* ======================= the player ======================= */
  var BASE = 'theatre-shows/';
  function Player(host) {
    this.host = host; this.shows = (root.THEATRE_SHOWS || []).slice(); this.selected = this.shows.length ? this.shows[0].id : null;
    this.state = 'idle'; this.speed = 1; this.gen = null; this.wait = 0; this.waitUntil = null; this.current = null; this.error = null; this.interp = null; this.api = null; this.texts = {};
  }
  Player.prototype.constellationNames = function () { return (root.SKY_DATA && root.SKY_DATA.constellations) ? Object.keys(root.SKY_DATA.constellations).map(function (k) { return root.SKY_DATA.constellations[k].name; }) : []; };
  Player.prototype.select = function (id) { if (this.state !== 'idle' && this.state !== 'ended' && this.state !== 'error') this.stop(); this.selected = id; this.state = 'idle'; this.error = null; this.host.refresh(); };
  Player.prototype.addShow = function (title, text) {
    var id = 'mine-' + (this.shows.filter(function (s) { return s.mine; }).length + 1);
    var meta = Player.readHeader(text); this.shows.push({ id: id, title: meta.name || title, byline: meta.author || 'your file', author: meta.author, description: meta.description, credit: 'Loaded from your computer' + (meta.license ? ' · licence: ' + meta.license : ''), mine: true });
    this.texts[id] = text; this.selected = id; this.state = 'idle'; this.host.refresh(); return id;
  };
  Player.readHeader = function (text) { var o = {}; String(text).split('\n').slice(0, 40).forEach(function (l) { var m = l.match(/^\s*\/\/\s*(Name|Author|License|Description|Version)\s*:\s*(.*)$/i); if (m) o[m[1].toLowerCase()] = m[2].trim(); }); return o; };
  Player.prototype.info = function () {
    var s = this.shows.filter(function (q) { return q.id === this.selected; }, this)[0]; if (!s) return null;
    var st = this.state === 'error' ? 'stopped: ' + this.error : this.state === 'playing' ? 'playing' + (this.wait > 0 ? ' (waiting ' + this.wait.toFixed(1) + ' s)' : '') : this.state;
    var sk = this.interp && this.current && this.current.id === s.id ? Object.keys(this.interp.skipped) : [];
    return { title: s.title, author: s.author, description: s.description, credit: s.credit, status: st, lastCall: this.interp && this.current && this.current.id === s.id ? this.interp.lastCall : '', skipped: sk };
  };
  Player.prototype.load = function (show) {
    var self = this, H = this.host;
    var get = function (f) { return self.texts[f] !== undefined ? Promise.resolve(self.texts[f]) : H.fetchText(BASE + f).then(function (t) { self.texts[f] = t; return t; }); };
    var main = show.mine ? Promise.resolve(this.texts[show.id]) : get(show.file);
    return main.then(function (text) {
      var inc = [], re = /include\s*\(\s*["']([^"']+)["']\s*\)/g, m; while ((m = re.exec(text))) inc.push(m[1]);
      return Promise.all(inc.map(function (f) { return get(f).then(function (t) { return [f, t]; }, function () { return [f, undefined]; }); })).then(function (pairs) { var o = {}; pairs.forEach(function (p) { if (p[1] !== undefined) o[p[0]] = p[1]; }); return { text: text, includes: o }; });
    });
  };
  Player.prototype.snapshot = function () { var H = this.host; return { layers: JSON.parse(JSON.stringify(H.layers)), t: H.getTime(), place: H.place(), rate: JSON.parse(JSON.stringify(H.S.rate)), realSky: H.S.survey.on }; };
  Player.prototype.restore = function (snap) { var H = this.host; for (var k in snap.layers) H.layers[k] = snap.layers[k]; H.S.rate.mode = snap.rate.mode; H.S.rate.dir = snap.rate.dir; H.S.rate.custom = snap.rate.custom; H.setRealSky(snap.realSky); H.setTime(snap.t); if (snap.place.id === 'custom') H.setLatLon(snap.place.lat, snap.place.lon); else if (!H.setPlaceById(snap.place.id)) H.setPlaceObj({ id: snap.place.id, name: snap.place.name, lat: snap.place.lat, lon: snap.place.lon, tz: snap.place.tz }); };
  Player.prototype.start = function (show, text, includes, opts) {
    this.api = StellariumAPI(this.host, this);
    var g = builtins(), api = this.api;
    Object.keys(api).forEach(function (k) { if (k.indexOf('__') === 0) return; g[k] = typeof api[k] === 'function' ? { __hostfn: api[k], name: k } : new Host(k, api[k]); });
    this.interp = new Interp(g, { includes: includes, budget: (opts && opts.budget) || 4000 });
    var prog = parse(text);
    this.gen = this.interp.run(prog); this.wait = 0; this.waitUntil = null; this.current = show; this.state = 'playing'; this.error = null;
  };
  Player.prototype.play = function () {
    var self = this, show = this.shows.filter(function (q) { return q.id === self.selected; })[0];
    if (!show) return Promise.resolve(false);
    if (this.state === 'paused') { this.state = 'playing'; this.host.refresh(); return Promise.resolve(true); }
    if (this.state === 'playing') return Promise.resolve(true);
    this.host.stopTour(); this.host.unselect();
    this.snap = this.snapshot(); this.state = 'loading'; this.host.refresh();
    return this.load(show).then(function (src) {
      try { self.start(show, src.text, src.includes); } catch (e) { self.fail(e); return false; }
      self.host.refresh(); return true;
    }, function (e) { self.fail(new SSCError('Could not load the show file: ' + (e && e.message))); return false; });
  };
  Player.prototype.fail = function (e) { this.state = 'error'; this.error = e && e.message ? e.message : String(e); this.gen = null; if (this.api) this.api.__reset(); this.host.refresh(); };
  Player.prototype.pause = function () { if (this.state === 'playing') this.state = 'paused'; else if (this.state === 'paused') this.state = 'playing'; this.host.refresh(); };
  Player.prototype.stop = function () {
    if (this.state === 'idle') return;
    var was = this.state; this.gen = null; this.state = 'idle'; if (this.api) this.api.__reset(); this.host.unselect();
    if (this.snap && (was === 'playing' || was === 'paused' || was === 'loading' || was === 'ended')) this.restore(this.snap);
    this.host.refresh();
  };
  Player.prototype.tick = function (dt) {
    if (this.state !== 'playing' || !this.gen) return;
    if (this.waitUntil !== null) { if (this.host.getTime() < this.waitUntil && this.host.rate() > 0) return; this.waitUntil = null; }
    if (this.wait > 0) { this.wait -= dt / 1000 * this.speed; if (this.wait > 0) return; }
    for (var guard = 0; guard < 50; guard++) {
      var r;
      try { r = this.gen.next(); } catch (e) { this.fail(e instanceof SSCError ? e : new SSCError((e && e.message) || String(e))); return; }
      if (r.done) { this.state = 'ended'; this.gen = null; this.host.refresh(); return; }
      if (r.value === 'tick') return;                         // long loop: let the frame draw, carry on next frame
      if (r.value instanceof Wait) { this.wait = r.value.s; this.waitUntil = r.value.until || null; this.host.refresh(); return; }
    }
  };
  /* Run a script start to finish with no waiting (for the checks): returns what ran and what was skipped. */
  Player.prototype.dryRun = function (show, text, includes) {
    var res = { parsed: false, completed: false, error: null, calls: 0, skipped: {}, ignored: {} };
    var snap = this.snapshot();
    try {
      this.start(show, text, includes, { budget: 1e9 });
      res.parsed = true;
      for (var n = 0; n < 200000; n++) { var r = this.gen.next(); if (r.done) { res.completed = true; break; } if (r.value instanceof Wait && this.host.rate() > 0) this.host.setTime(r.value.until ? Math.max(this.host.getTime(), r.value.until) : this.host.getTime() + r.value.s * 1000 * this.host.rate()); }
      if (!res.completed) res.error = res.error || 'still running after 200000 steps (loops forever or waits on time)';
    } catch (e) { res.error = e && e.message ? e.message : String(e); }
    if (this.interp) { res.skipped = this.interp.skipped; res.calls = Object.keys(this.interp.calls).reduce(function (a, k) { return a + this.interp.calls[k]; }.bind(this), 0); res.distinct = Object.keys(this.interp.calls); }
    if (this.api) { res.ignored = this.api.__ignored; this.api.__reset(); }
    this.gen = null; this.state = 'idle'; this.restore(snap);
    return res;
  };
  Player.prototype.captionLines = function () { return this.api && (this.state === 'playing' || this.state === 'paused') ? this.api.__screenLines() : []; };
  Player.prototype.placeLabels = function () { if (this.api) this.api.__placeLabels(); };

  root.SSCPlayer = Player; root.SSC = { parse: parse, tokenize: tokenize, Interp: Interp, Player: Player };
})(this);
