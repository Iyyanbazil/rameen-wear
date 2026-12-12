import { Component } from '@theme/component';

const STORAGE_KEY = 'theme:wishlist';
const CHANGE_EVENT = 'theme:wishlist-change';

/** @returns {string[]} Saved product handles. */
function readList() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Saves a product to this browser's wishlist.
 *
 * @typedef {object} Refs
 * @property {HTMLButtonElement} button
 *
 * @extends Component<Refs>
 */
class WishlistButtonComponent extends Component {
  requiredRefs = ['button'];

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener(CHANGE_EVENT, this.#sync);
    this.#sync();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#sync();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener(CHANGE_EVENT, this.#sync);
  }

  /** @param {Event} event */
  toggle(event) {
    event.preventDefault();

    const handle = this.dataset.productHandle;
    if (!handle) return;

    const list = readList();
    const next = list.includes(handle) ? list.filter((item) => item !== handle) : [...list, handle];

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be blocked. The button then stays unpressed.
    }

    document.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }

  #sync = () => {
    const saved = readList().includes(this.dataset.productHandle ?? '');
    this.refs.button.setAttribute('aria-pressed', String(saved));
  };
}

if (!customElements.get('wishlist-button-component')) {
  customElements.define('wishlist-button-component', WishlistButtonComponent);
}
