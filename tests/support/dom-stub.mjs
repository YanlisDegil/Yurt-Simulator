/**
 * MİNİK DOM TAKLİDİ — `src/ui/dialogue.js` gibi saf DOM modüllerini Node'da
 * sınamak için. Tarayıcı değildir: düzen (layout), CSS, olay kabarcıklanması
 * ve gerçek tuş olayları yoktur. Yalnızca modülün kullandığı API yüzeyi vardır:
 * `createElement`, `appendChild`, `textContent`, `innerHTML` (sınırlı),
 * `classList`, `dataset`, `addEventListener`, `querySelector(All)`, `hidden`.
 */

class StubClassList {
  constructor() {
    this.set = new Set();
  }
  add(...names) {
    for (const name of names) this.set.add(name);
  }
  remove(...names) {
    for (const name of names) this.set.delete(name);
  }
  contains(name) {
    return this.set.has(name);
  }
  toggle(name, force) {
    const next = force === undefined ? !this.set.has(name) : force;
    if (next) this.set.add(name);
    else this.set.delete(name);
    return next;
  }
  toString() {
    return [...this.set].join(' ');
  }
}

class StubElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentNode = null;
    this.classList = new StubClassList();
    this.dataset = {};
    this.attributes = {};
    this.listeners = new Map();
    this.hidden = false;
    this._text = '';
    this.disabled = false;
    this.type = '';
    this.id = '';
  }

  get className() {
    return this.classList.toString();
  }
  set className(value) {
    this.classList = new StubClassList();
    for (const name of String(value).split(/\s+/).filter(Boolean)) this.classList.add(name);
  }

  get textContent() {
    if (this.children.length === 0) return this._text;
    return this.children.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    this._text = value === null || value === undefined ? '' : String(value);
    for (const child of this.children) child.parentNode = null;
    this.children = [];
  }

  get innerHTML() {
    return this._html || this.textContent;
  }
  /** Sınırlı: `span`/`b`/`strong` etiketlerini iç içe olmadan ayrıştırır. */
  set innerHTML(value) {
    this._html = String(value);
    this.children = [];
    this._text = '';
    const pattern = /<(\w+)([^>]*)>([\s\S]*?)<\/\1>/g;
    let match;
    let consumed = 0;
    while ((match = pattern.exec(this._html))) {
      const before = this._html.slice(consumed, match.index);
      if (before) this._text += before;
      const el = this.ownerDocument.createElement(match[1]);
      const classMatch = match[2].match(/class="([^"]*)"/);
      if (classMatch) el.className = classMatch[1];
      el.textContent = match[3];
      this.children.push(el);
      el.parentNode = this;
      consumed = match.index + match[0].length;
    }
    this._text += this._html.slice(consumed);
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'class') this.className = value;
    if (name === 'id') this.id = value;
  }
  getAttribute(name) {
    return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }
  removeEventListener(type, handler) {
    this.listeners.get(type)?.delete(handler);
  }
  dispatch(type, event = {}) {
    let stopped = false;
    const payload = {
      type,
      target: this,
      currentTarget: this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        stopped = true;
      },
      ...event
    };
    for (const handler of this.listeners.get(type) || []) handler(payload);
    if (!stopped) this.parentNode?.dispatch?.(type, payload);
    return payload;
  }
  click() {
    this.dispatch('click');
  }

  matches(selector) {
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    if (selector.startsWith('[')) {
      const match = selector.match(/^\[([\w-]+)(?:="([^"]*)")?\]$/);
      if (!match) return false;
      const [, name, expected] = match;
      const camel = name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      const actual = Object.hasOwn(this.dataset, camel) ? this.dataset[camel] : this.attributes[name];
      if (actual === undefined) return false;
      return expected === undefined ? true : String(actual) === expected;
    }
    return this.tagName === selector.toUpperCase();
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

class StubDocument extends StubElement {
  constructor() {
    super('#document', null);
    this.ownerDocument = this;
    this.hidden = false;
  }
  createElement(tagName) {
    return new StubElement(tagName, this);
  }
  getElementById(id) {
    return this.querySelector(`#${id}`);
  }
}

export function createDocument() {
  return new StubDocument();
}

/** Basit `<div id="...">` ağacı kurar: { id: { tag, className, attrs } } */
export function mountFixture(document, tree) {
  const build = (spec, owner) => {
    const el = document.createElement(spec.tag || 'div');
    if (spec.id) el.id = spec.id;
    if (spec.className) el.className = spec.className;
    for (const [name, value] of Object.entries(spec.attrs || {})) el.setAttribute(name, value);
    for (const [name, value] of Object.entries(spec.dataset || {})) el.dataset[name] = value;
    owner.appendChild(el);
    for (const child of spec.children || []) build(child, el);
    return el;
  };
  for (const spec of tree) build(spec, document);
  return document;
}
