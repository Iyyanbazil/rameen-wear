import { Component } from '@theme/component';
import { sectionRenderer } from '@theme/section-renderer';

const DEBOUNCE_MS = 400;

/**
 * Searches products while the shopper types and shows the results in place of
 * the collection grid. The result cards are rendered by the collection toolbar
 * section, which marks itself with `data-collection-search-source`.
 *
 * @typedef {object} Refs
 * @property {HTMLInputElement} input - The search field.
 * @property {HTMLElement} status - Live region.
 *
 * @extends Component<Refs>
 */
class CollectionSearchComponent extends Component {
  requiredRefs = ['input', 'status'];

  /** @type {AbortController | undefined} */
  #request;

  /** @type {number | undefined} */
  #timer;

  connectedCallback() {
    super.connectedCallback();
    // The toolbar leaves the marker out when search is turned off.
    this.hidden = !this.#source;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this.#timer);
    this.#request?.abort();
  }

  /** Waits for a pause in typing before searching. */
  handleInput() {
    clearTimeout(this.#timer);
    this.#request?.abort();

    if (!this.refs.input.value.trim()) {
      this.#reset();
      return;
    }

    this.#timer = window.setTimeout(() => this.#search(), DEBOUNCE_MS);
  }

  /**
   * Stops Enter from submitting the surrounding filter form.
   * @param {KeyboardEvent} event
   */
  handleKeyDown(event) {
    if (event.key !== 'Enter') return;

    event.preventDefault();
    this.handleSubmit();
  }

  /** Searches without waiting for the pause. */
  handleSubmit() {
    clearTimeout(this.#timer);
    if (this.refs.input.value.trim()) this.#search();
  }

  get #source() {
    return document.querySelector('[data-collection-search-source]');
  }

  get #wrapper() {
    return this.closest('.collection-wrapper');
  }

  async #search() {
    const source = this.#source;
    const target = this.#wrapper?.querySelector('[data-collection-search-target]');
    if (!(source instanceof HTMLElement) || !(target instanceof HTMLElement)) return;

    this.#request?.abort();
    const request = new AbortController();
    this.#request = request;

    const { input, status } = this.refs;
    const url = new URL(source.dataset.searchUrl ?? '/search', window.location.origin);
    url.searchParams.set('q', input.value.trim());
    url.searchParams.set('type', 'product');
    url.searchParams.set('options[prefix]', 'last');
    url.searchParams.set('options[unavailable_products]', 'last');

    this.setAttribute('aria-busy', 'true');

    try {
      const html = await sectionRenderer.getSectionHTML(
        source.dataset.collectionSearchSource ?? '',
        false,
        url,
        request.signal
      );
      if (request.signal.aborted) return;

      const found = new DOMParser().parseFromString(html, 'text/html').querySelector('[data-search-results]');
      if (!(found instanceof HTMLElement)) throw new Error('Search results missing from the response');

      target.replaceChildren(...found.children);
      target.hidden = false;
      this.#wrapper?.classList.add('is-searching');
      status.textContent = target.querySelector('[data-search-summary]')?.textContent?.trim() ?? '';

      // Judge.me only draws the badges that existed on page load.
      /** @type {any} */ (window).jdgm?.customizeBadges?.();
    } catch (error) {
      if (request.signal.aborted) return;

      console.error(error);
      this.#reset();
      status.textContent = this.dataset.errorText ?? '';
    } finally {
      if (this.#request === request) this.removeAttribute('aria-busy');
    }
  }

  #reset() {
    this.removeAttribute('aria-busy');
    this.refs.status.textContent = '';
    this.#wrapper?.classList.remove('is-searching');

    const target = this.#wrapper?.querySelector('[data-collection-search-target]');
    if (target instanceof HTMLElement) {
      target.replaceChildren();
      target.hidden = true;
    }
  }
}

if (!customElements.get('collection-search-component')) {
  customElements.define('collection-search-component', CollectionSearchComponent);
}
