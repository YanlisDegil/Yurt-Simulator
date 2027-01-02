/**
 * KANTİN / MAĞAZA PANELİ (r22 · Aşama 3-A)
 *
 * Kullanıcı isteği: "pazarlık + Sefa mağaza paneli". Diyalogda tek tuşla simit
 * almak yerine gerçek bir tezgâh var:
 *
 *   • **Al** sekmesi  — menü, liste fiyatı, taban fiyat ("pazarlık payı") ve
 *     tek tek satın alma. 1–9 tuşları hızlı alım yapar.
 *   • **Sat** sekmesi — envanterdeki satılabilir eşyalar ve satıcının teklifi.
 *   • **Pazarlık**   — seçili eşya için tur tur pazarlık: ısrar, kendi fiyatını
 *     söyleme, çekip gitme. Satıcı yumuşar ya da sertleşir; güven kalıcıdır.
 *
 * Mantık `src/game/trade.js` içinde (saf, test edilebilir); burada yalnızca
 * veri → görünüm eşlemesi ve eylem kancaları var. DOM'a bağımlıdır.
 */

import { bargainTurn, createBargain, priceFor, shopFor } from '../game/trade.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createShop({
  root = null,
  state = null,
  vendor = 'sefa',
  clockMinutes = () => 0,
  onBuy = () => ({ ok: false }),
  onSell = () => ({ ok: false }),
  onOpen = () => {},
  onClose = () => {},
  random = Math.random
} = {}) {
  const listEl = root?.querySelector('#shop-list') ?? null;
  const moneyEl = root?.querySelector('#shop-money') ?? null;
  const trustEl = root?.querySelector('#shop-trust') ?? null;
  const titleEl = root?.querySelector('#shop-title') ?? null;
  const bargainEl = root?.querySelector('#shop-bargain') ?? null;
  const bargainText = root?.querySelector('#shop-bargain-text') ?? null;
  const offerInput = root?.querySelector('#shop-offer-input') ?? null;
  const hintEl = root?.querySelector('#shop-hint') ?? null;
  const tabs = root ? Array.from(root.querySelectorAll('[data-shop-tab]')) : [];
  const closeEl = root?.querySelector('[data-shop-close]') ?? null;

  let open = false;
  let tab = 'buy';
  let activeVendor = vendor;
  let session = null;
  let keyHandler = null;
  let lastResult = '';

  function view() {
    return shopFor(activeVendor, { state, minutes: clockMinutes() });
  }

  function setTab(next) {
    tab = next;
    for (const button of tabs) {
      const active = button.dataset.shopTab === next;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    }
    render();
  }

  function startBargain(itemId) {
    if (!state) return null;
    session = createBargain({ itemId, state, vendor: activeVendor, minutes: clockMinutes() });
    tab = 'buy';
    render();
    return session;
  }

  function endBargain() {
    session = null;
    render();
  }

  function turn(move, offer = null) {
    if (!session || !state) return null;
    const result = bargainTurn(session, move, {
      state,
      minutes: clockMinutes(),
      random,
      offer
    });
    lastResult = result.message || lastResult;
    if (move === 'accept' || (result.accepted && result.ok)) {
      const price = result.price;
      if (session.state === 'settled' && Number.isFinite(price)) {
        const done = onBuy(session.itemId, price);
        if (done?.ok) {
          lastResult = `${session.itemId} alındı · ${price} ₺`;
        }
        session = null;
      }
    }
    render();
    return result;
  }

  function itemRow(entry, index) {
    const node = el('article', 'journal-entry shop-entry');
    const head = el('div', 'journal-entry-head');
    head.appendChild(el('h4', null, `${index + 1}. ${entry.name}`));
    head.appendChild(el('span', 'journal-progress', `${entry.price} ₺`));
    node.appendChild(head);
    node.appendChild(el('p', null, entry.note || ''));

    const actions = el('div', 'shop-actions');
    const buyButton = el('button', 'journal-action', 'Al');
    buyButton.type = 'button';
    buyButton.dataset.shopBuy = entry.id;
    buyButton.addEventListener('click', () => {
      const result = onBuy(entry.id, entry.price);
      lastResult = result?.ok ? `${entry.name} alındı · ${result.price ?? entry.price} ₺` : result?.reason === 'para' ? 'Para yetmiyor.' : 'Alınamadı.';
      render();
    });
    actions.appendChild(buyButton);

    const bargainButton = el('button', 'journal-action ghost', `Pazarla (${entry.floor} ₺'ye kadar)`);
    bargainButton.type = 'button';
    bargainButton.dataset.shopBargain = entry.id;
    bargainButton.addEventListener('click', () => startBargain(entry.id));
    actions.appendChild(bargainButton);
    node.appendChild(actions);
    return node;
  }

  function sellRow(entry) {
    const node = el('article', 'journal-entry');
    const head = el('div', 'journal-entry-head');
    head.appendChild(el('h4', null, `${entry.name} × ${entry.count}`));
    head.appendChild(el('span', 'journal-progress', `+${entry.price} ₺`));
    node.appendChild(head);
    const actions = el('div', 'shop-actions');
    const sellButton = el('button', 'journal-action', 'Sat');
    sellButton.type = 'button';
    sellButton.dataset.shopSell = entry.id;
    sellButton.addEventListener('click', () => {
      const result = onSell(entry.id);
      lastResult = result?.ok ? `${entry.name} satıldı · +${result.price} ₺` : 'Satılamadı.';
      render();
    });
    actions.appendChild(sellButton);
    node.appendChild(actions);
    return node;
  }

  function renderBargain() {
    if (!bargainEl) return;
    if (!session) {
      bargainEl.hidden = true;
      if (bargainText) bargainText.textContent = '';
      return;
    }
    bargainEl.hidden = false;
    const name = view()?.items.find((entry) => entry.id === session.itemId)?.name ?? session.itemId;
    if (bargainText) {
      bargainText.textContent = `${name}: satıcı ${session.current} ₺ istiyor (taban ${session.floor} ₺). ${session.lastMessage}`;
    }
    if (offerInput) offerInput.value = String(Math.max(session.floor, Math.round(session.current * 0.85)));
  }

  function render() {
    if (!root) return;
    const data = view();
    if (titleEl) titleEl.textContent = activeVendor === 'sefa' ? 'Sefa’nın Tezgâhı' : `Tezgâh · ${activeVendor}`;
    if (moneyEl && data) moneyEl.textContent = `${data.money} ₺`;
    if (trustEl && data) trustEl.textContent = `Güven ${data.trust}`;
    if (hintEl) hintEl.textContent = lastResult || '1–9 al · Pazarla ile indirim · ESC kapat';

    if (!listEl || !data) return;
    listEl.textContent = '';
    if (tab === 'sell') {
      if (!data.sellables.length) {
        listEl.appendChild(el('p', 'journal-empty', 'Çantanda satılacak bir şey yok.'));
      } else {
        for (const entry of data.sellables) listEl.appendChild(sellRow(entry));
      }
    } else if (!data.items.length) {
      listEl.appendChild(el('p', 'journal-empty', 'Bu tezgâhta satılan bir şey yok.'));
    } else {
      data.items.slice(0, 9).forEach((entry, index) => listEl.appendChild(itemRow(entry, index)));
    }
    renderBargain();
  }

  function openShop(nextVendor = activeVendor) {
    activeVendor = nextVendor || activeVendor;
    session = null;
    lastResult = '';
    open = true;
    if (root) {
      root.hidden = false;
      root.classList.add('is-open');
    }
    document.querySelectorAll?.('[data-shop-tab]');
    setTab('buy');
    onOpen(activeVendor);
    return true;
  }

  function close() {
    if (!open) return;
    open = false;
    session = null;
    if (root) {
      root.hidden = true;
      root.classList.remove('is-open');
    }
    onClose(activeVendor);
  }

  function toggle() {
    if (open) close();
    else openShop();
  }

  for (const button of tabs) {
    button.addEventListener('click', () => setTab(button.dataset.shopTab));
  }
  closeEl?.addEventListener('click', close);

  for (const button of root ? Array.from(root.querySelectorAll('[data-bargain]')) : []) {
    button.addEventListener('click', () => {
      const move = button.dataset.bargain;
      if (move === 'offer') turn('offer', offerInput ? Number(offerInput.value) : null);
      else if (move === 'cancel') endBargain();
      else turn(move);
    });
  }

  function attachKeys() {
    if (typeof window === 'undefined' || keyHandler) return;
    keyHandler = (event) => {
      if (!open || event.defaultPrevented) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (event.code === 'Escape') {
        close();
        event.preventDefault();
        return;
      }
      if (event.code === 'KeyP') {
        const first = view()?.items[0];
        if (first) startBargain(first.id);
        event.preventDefault();
        return;
      }
      const digit = /^Digit([1-9])$/.exec(event.code || '');
      if (digit) {
        const entry = view()?.items[Number(digit[1]) - 1];
        if (entry) {
          const result = onBuy(entry.id, entry.price);
          lastResult = result?.ok ? `${entry.name} alındı · ${entry.price} ₺` : 'Alınamadı.';
          render();
        }
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', keyHandler);
  }

  attachKeys();

  return {
    open: openShop,
    close,
    toggle,
    render,
    startBargain,
    endBargain,
    turn,
    setTab,
    /** Testler ve HUD için: seçili satıcının menüsü. */
    view,
    get isOpen() {
      return open;
    },
    get activeTab() {
      return tab;
    },
    get session() {
      return session;
    },
    get message() {
      return lastResult;
    },
    /** Tek eşyanın güncel liste fiyatı (diyalog metinleri için). */
    priceOf(itemId) {
      return priceFor(itemId, { state, vendor: activeVendor, minutes: clockMinutes() });
    },
    dispose() {
      if (keyHandler) window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
  };
}
