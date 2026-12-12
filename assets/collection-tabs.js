import { Component } from '@theme/component';
import { sectionRenderer } from '@theme/section-renderer';

/**
 * Filters a product list by collection and loads further pages in place.
 *
 * Each tab and the load more control are real links, so they still work
 * before this module loads.
 *
 * @typedef {object} Refs
 * @property {HTMLElement} grid - Holds the product items and the pagination state.
 * @property {HTMLAnchorElement[]} [tabs] - The collection links.
 * @property {HTMLAnchorElement} loadMore - Link to the next page.
 * @property {HTMLElement} empty - Message for a collection without products.
 * @property {HTMLElement} status - Live region.
 *
 * @extends Component<Refs>
 */
class CollectionTabsComponent extends Component {
  requiredRefs = ['grid', 'loadMore', 'empty', 'status'];

  /** @type {AbortController | undefined} */
  #request;

  /** @type {IntersectionObserver | undefined} */
  #observer;

  connectedCallback() {
    super.connectedCallback();
    this.#observe();
  }

  updatedCallback() {
    super.updatedCallback();
    this.#observe();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#request?.abort();
    this.#observer?.disconnect();
  }

  /**
   * Replaces the grid with the first page of the chosen collection.
   * @param {Event} event
   */
  selectCollection(event) {
    const tab = event.target;
    if (!(tab instanceof HTMLAnchorElement) || this.#isModifiedClick(event)) return;

    event.preventDefault();
    this.#load(new URL(tab.href), { replace: true, tab });
  }

  /**
   * Appends the next page of the current collection.
   * @param {Event} event
   */
  loadMore(event) {
    if (this.#isModifiedClick(event)) return;

    event.preventDefault();
    this.#loadNextPage();
  }

  /** @param {Event} event */
  #isModifiedClick(event) {
    return event instanceof MouseEvent && (event.metaKey || event.ctrlKey || event.shiftKey);
  }

  #loadNextPage() {
    if (this.#request || this.refs.loadMore.hidden) return;

    this.#load(new URL(this.refs.loadMore.href), { replace: false });
  }

  /**
   * @param {URL} url
   * @param {{ replace: boolean, tab?: HTMLAnchorElement }} options
   */
  async #load(url, { replace, tab }) {
    this.#request?.abort();
    const request = new AbortController();
    this.#request = request;

    const { grid, loadMore, empty, status, tabs = [] } = this.refs;

    // Mark the choice immediately so a slow network still gives feedback.
    const previousTab = tabs.find((item) => item.getAttribute('aria-current') === 'true');
    if (tab) this.#setCurrentTab(tab);
    this.setAttribute('aria-busy', 'true');
    status.textContent = this.dataset.loadingText ?? '';

    try {
      const html = await sectionRenderer.getSectionHTML(
        this.dataset.sectionId ?? '',
        false,
        new URL(url),
        request.signal
      );
      if (request.signal.aborted) return;

      const response = new DOMParser().parseFromString(html, 'text/html');
      const nextGrid = response.querySelector('[data-collection-tabs-grid]');
      const nextLoadMore = response.querySelector('[data-collection-tabs-more]');
      if (!(nextGrid instanceof HTMLElement) || !(nextLoadMore instanceof HTMLAnchorElement)) {
        throw new Error('Collection products missing from the response');
      }

      const items = [...nextGrid.children];
      if (replace) {
        grid.replaceChildren(...items);
      } else {
        grid.append(...items);
      }

      loadMore.href = nextLoadMore.getAttribute('href') ?? '';
      loadMore.hidden = nextLoadMore.hidden;
      empty.hidden = grid.children.length > 0;
      status.textContent = empty.hidden ? this.dataset.loadedText ?? '' : empty.textContent;

      // Judge.me only draws the badges that existed on page load.
      /** @type {any} */ (window).jdgm?.customizeBadges?.();
    } catch (error) {
      if (request.signal.aborted) return;

      console.error(error);
      if (previousTab) this.#setCurrentTab(previousTab);
      status.textContent = this.dataset.errorText ?? '';
      // Stop auto loading from retrying in a loop. The link stays clickable.
      this.#observer?.disconnect();
      return;
    } finally {
      if (this.#request === request) {
        this.#request = undefined;
        this.removeAttribute('aria-busy');
      }
    }

    // Observing again fires immediately if the link is still in view.
    this.#observe();
  }

  /** @param {HTMLAnchorElement} current */
  #setCurrentTab(current) {
    for (const tab of this.refs.tabs ?? []) {
      tab.setAttribute('aria-current', String(tab === current));
    }
  }

  #observe() {
    this.#observer?.disconnect();
    if (this.dataset.autoLoad !== 'true') return;

    this.#observer ??= new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.#loadNextPage();
      },
      { rootMargin: '200px' }
    );
    this.#observer.observe(this.refs.loadMore);
  }
}

if (!customElements.get('collection-tabs-component')) {
  customElements.define('collection-tabs-component', CollectionTabsComponent);
}
