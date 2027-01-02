/**
 * GÖREV GÜNLÜĞÜ + ENVANTER + TEKLİF PANELİ (r20 · Aşama 2)
 *
 * DOM'a bağımlı arayüz; oyun mantığı yoktur. Yalnızca verilen durumu çizer ve
 * kullanıcı eylemlerini kancalarla yukarı bildirir (`onAccept`, `onDecline`).
 *
 * Sekmeler: Aktif · Teklifler · Bitti · Çanta.
 * Klavye: J (günlük), I (çanta), ESC (kapat). Dokunmatik: sekmeler + kapat.
 */

import { inventoryList, itemName } from '../game/state.js';
import { QUEST_TYPES } from '../data/quests.js';

const TYPE_LABEL = QUEST_TYPES;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createJournal({
  root = null,
  offerRoot = null,
  quests = null,
  state = null,
  onAccept = () => {},
  onDecline = () => {},
  onOpen = () => {},
  onClose = () => {}
} = {}) {
  const listEl = root?.querySelector('#journal-list') ?? null;
  const moneyEl = root?.querySelector('#journal-money') ?? null;
  const tabs = root ? Array.from(root.querySelectorAll('[data-journal-tab]')) : [];
  const closeEl = root?.querySelector('[data-journal-close]') ?? null;

  const offerTitle = offerRoot?.querySelector('[data-offer-title]') ?? null;
  const offerType = offerRoot?.querySelector('[data-offer-type]') ?? null;
  const offerBrief = offerRoot?.querySelector('[data-offer-brief]') ?? null;
  const offerSteps = offerRoot?.querySelector('[data-offer-steps]') ?? null;
  const acceptEl = offerRoot?.querySelector('[data-offer-accept]') ?? null;
  const declineEl = offerRoot?.querySelector('[data-offer-decline]') ?? null;

  let tab = 'active';
  let open = false;
  let offerId = null;
  let keyHandler = null;

  function setTab(next) {
    tab = next;
    for (const button of tabs) {
      const active = button.dataset.journalTab === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    render();
  }

  function entryNode(quest) {
    const node = el('article', 'journal-entry');
    if (quest.type === 'main') node.classList.add('is-main');
    if (quest.type === 'secret') node.classList.add('is-secret');
    // Başlık ve ilerleme KARDEŞ düğümler: gerçek DOM'da da mini DOM taklidinde
    // de metin kaybı olmadan çizilir.
    const head = el('div', 'journal-entry-head');
    head.appendChild(el('h4', null, quest.title));
    head.appendChild(el('span', 'journal-progress', `${quest.step}/${quest.total}`));
    node.appendChild(head);
    node.appendChild(el('p', null, `${TYPE_LABEL[quest.type] ?? quest.type} · Bölüm ${quest.chapter}`));
    if (quest.current?.hint) {
      node.appendChild(el('div', 'journal-step', `Şu an: ${quest.current.hint}`));
    }
    return node;
  }

  function renderBag() {
    if (!listEl || !state) return;
    listEl.textContent = '';
    const items = inventoryList(state);
    if (!items.length) {
      listEl.appendChild(el('p', 'journal-empty', 'Çantan boş. Kantinden bir şeyler alabilirsin.'));
      return;
    }
    for (const item of items) {
      const node = el('article', 'journal-entry');
      const head = el('h4', null, `${item.name} × ${item.count}`);
      node.appendChild(head);
      node.appendChild(el('p', null, item.def?.note ?? ''));
      if (item.def?.sell) {
        node.appendChild(el('p', null, `Satış değeri: ${item.def.sell} ₺`));
      }
      listEl.appendChild(node);
    }
  }

  function render() {
    if (!listEl || !quests) return;
    if (tab === 'bag') {
      renderBag();
      return;
    }
    const all = quests.list();
    const filter = {
      active: (quest) => quest.status === 'active',
      available: (quest) => quest.status === 'available' || quest.status === 'offered',
      done: (quest) => quest.status === 'completed'
    }[tab];
    const entries = all.filter(filter);
    listEl.textContent = '';
    if (!entries.length) {
      const message = {
        active: 'Şu an aktif görev yok. NPC’lerle konuş, teklif gelsin.',
        available: 'Yeni teklif yok. İlişkiler ve saat pencereleri yeni görevler açar.',
        done: 'Henüz tamamlanan görev yok.'
      }[tab];
      listEl.appendChild(el('p', 'journal-empty', message));
      return;
    }
    for (const quest of entries) listEl.appendChild(entryNode(quest));
  }

  function refreshMoney() {
    if (moneyEl && state) moneyEl.textContent = `${state.money} ₺`;
  }

  function openJournal(startTab = tab) {
    if (!root) return false;
    setTab(startTab);
    refreshMoney();
    render();
    root.hidden = false;
    open = true;
    onOpen();
    return true;
  }

  function close() {
    if (!root) return;
    root.hidden = true;
    open = false;
    onClose();
  }

  function toggle(startTab = tab) {
    if (open) {
      close();
      return false;
    }
    openJournal(startTab);
    return true;
  }

  /* -------------------------------------------------------------- teklif */

  function showOffer(id) {
    const definition = quests?.definitionOf(id);
    if (!definition || !offerRoot) return false;
    offerId = id;
    if (offerTitle) offerTitle.textContent = definition.title;
    if (offerType) offerType.textContent = `${TYPE_LABEL[definition.type] ?? definition.type} · Bölüm ${definition.chapter}`;
    if (offerBrief) offerBrief.textContent = definition.brief;
    if (offerSteps) {
      offerSteps.textContent = '';
      for (const step of definition.steps) {
        const li = el('li', null, step.hint ?? step.kind);
        offerSteps.appendChild(li);
      }
    }
    offerRoot.hidden = false;
    onOpen();
    return true;
  }

  function hideOffer() {
    if (!offerRoot) return;
    offerRoot.hidden = true;
    offerId = null;
  }

  function currentOffer() {
    return offerId;
  }

  /* -------------------------------------------------------------- olaylar */

  for (const button of tabs) {
    button.addEventListener('click', () => setTab(button.dataset.journalTab));
  }
  closeEl?.addEventListener('click', close);
  acceptEl?.addEventListener('click', () => {
    const id = offerId;
    hideOffer();
    if (id) onAccept(id);
    render();
  });
  declineEl?.addEventListener('click', () => {
    const id = offerId;
    hideOffer();
    if (id) onDecline(id);
    render();
  });

  function attachKeys() {
    if (typeof window === 'undefined' || keyHandler) return;
    keyHandler = (event) => {
      if (event.defaultPrevented) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.code === 'KeyJ') {
        toggle('active');
        event.preventDefault();
      } else if (event.code === 'KeyI') {
        toggle('bag');
        event.preventDefault();
      } else if (event.code === 'Escape' && open) {
        close();
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', keyHandler);
  }

  attachKeys();

  return {
    openJournal,
    close,
    toggle,
    render,
    refreshMoney,
    showOffer,
    hideOffer,
    currentOffer,
    setTab,
    get isOpen() {
      return open;
    },
    get activeTab() {
      return tab;
    },
    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    },
    /** Testler için: eşya adı çözümü arayüzde de kullanılır. */
    itemName
  };
}
