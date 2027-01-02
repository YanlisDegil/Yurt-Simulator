/**
 * DİYALOG ARAYÜZÜ — NPC konuşma paneli (Tur D).
 *
 * Gerçek düğmeler: her seçenek tıklanabilir **ve** 1/2/3 tuşlarıyla seçilebilir.
 * Panel açıkken oyun girdisi kapanır (`onOpen`/`onClose` kancaları), konuşma
 * sırasında oyuncu yürümez. Metin daktilo efektiyle yazılır; efekt bitmeden
 * seçim yapılırsa metin tamamlanır.
 *
 * DOM'a bağımlıdır; saf diyalog verisi `src/world/npc-spec.js` içinde.
 */

const TYPE_INTERVAL = 0.018; // saniye/karakter

export function createDialogueUi({
  root,
  onOpen = () => {},
  onClose = () => {},
  onChoice = () => {}
} = {}) {
  if (!root) {
    return {
      open() {},
      close() {},
      update() {},
      isOpen: false,
      setNode() {},
      dispose() {},
      get isTyping() {
        return false;
      }
    };
  }

  const nameEl = root.querySelector('[data-dialogue-name]');
  const roleEl = root.querySelector('[data-dialogue-role]');
  const textEl = root.querySelector('[data-dialogue-text]');
  const choicesEl = root.querySelector('[data-dialogue-choices]');
  const closeEl = root.querySelector('[data-dialogue-close]');

  let open = false;
  let node = null;
  let typed = 0;
  let typing = false;
  let onKeyDownRef = null;

  function renderChoices() {
    if (!choicesEl) return;
    choicesEl.textContent = '';
    if (!node) return;
    if (typing) return;
    for (const choice of node.choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dialogue-choice';
      button.dataset.choice = choice.key;
      button.innerHTML = `<span class="dialogue-key">${choice.key}</span><span class="dialogue-choice-text"></span>`;
      button.querySelector('.dialogue-choice-text').textContent = choice.text;
      button.addEventListener('click', () => choose(choice.key));
      choicesEl.appendChild(button);
    }
    if (closeEl) closeEl.hidden = node.choices.length > 0;
  }

  function finishTyping() {
    if (!node) return;
    typed = node.text.length;
    typing = false;
    if (textEl) textEl.textContent = node.text;
    renderChoices();
  }

  function choose(key) {
    if (!open || !node) return;
    if (typing) {
      finishTyping();
      return;
    }
    const choice = node.choices.find((entry) => entry.key === String(key));
    if (!choice) return;
    onChoice(choice, node);
  }

  function setNode(nextNode) {
    node = nextNode;
    typed = 0;
    typing = Boolean(nextNode && nextNode.text);
    if (!nextNode) return;
    if (nameEl) nameEl.textContent = nextNode.speaker;
    if (roleEl) roleEl.textContent = nextNode.role || '';
    if (textEl) textEl.textContent = '';
    renderChoices();
  }

  function openWith(nextNode, { role = '' } = {}) {
    if (nextNode) nextNode = { ...nextNode, role };
    node = nextNode;
    open = true;
    root.hidden = false;
    root.classList.add('is-open');
    setNode(nextNode);
    if (onKeyDownRef) document.addEventListener('keydown', onKeyDownRef);
    onOpen(node);
  }

  function close() {
    if (!open) return;
    open = false;
    node = null;
    typing = false;
    root.hidden = true;
    root.classList.remove('is-open');
    if (choicesEl) choicesEl.textContent = '';
    if (textEl) textEl.textContent = '';
    if (nameEl) nameEl.textContent = '';
    if (roleEl) roleEl.textContent = '';
    if (onKeyDownRef) document.removeEventListener('keydown', onKeyDownRef);
    onClose();
  }

  onKeyDownRef = (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      // Olay window'a yükselmesin: aksi hâlde oyun ESC'yi duraklatma sanıp ana
      // menüyü açıyordu (kullanıcı şikâyeti).
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (typing) finishTyping();
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      choose(event.key);
    }
  };

  const onCloseClick = () => close();
  closeEl?.addEventListener('click', onCloseClick);

  function update(dt) {
    if (!open || !node) return;
    if (!typing) return;
    typed = Math.min(node.text.length, typed + dt / TYPE_INTERVAL);
    if (textEl) textEl.textContent = node.text.slice(0, Math.floor(typed));
    if (typed >= node.text.length) {
      typing = false;
      renderChoices();
    }
  }

  /** Panel görünürken kapanır, kök dinleyiciler kaldırılır (sahne yeniden kurulumu). */
  function dispose() {
    if (open) close();
    closeEl?.removeEventListener('click', onCloseClick);
    if (onKeyDownRef) {
      document.removeEventListener('keydown', onKeyDownRef);
      onKeyDownRef = null;
    }
    node = null;
  }

  return {
    open: openWith,
    close,
    update,
    setNode,
    choose,
    dispose,
    get isOpen() {
      return open;
    },
    get isTyping() {
      return typing;
    },
    get node() {
      return node;
    }
  };
}
