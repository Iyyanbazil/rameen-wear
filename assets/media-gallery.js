import { Component } from '@theme/component';
import { SlideshowSelectEvent, ThemeEvents, ZoomMediaSelectedEvent } from '@theme/events';
import { StandardEvents, ProductSelectEvent } from '@shopify/events';

/**
 * A custom element that renders a media gallery.
 *
 * @typedef {object} Refs
 * @property {import('./zoom-dialog').ZoomDialog} [zoomDialogComponent] - The zoom dialog component.
 * @property {import('./slideshow').Slideshow} [slideshow] - The slideshow component.
 * @property {HTMLElement[]} [media] - The media elements.
 * @property {HTMLElement[]} [upcomingMedia] - Previews in the original slide order.
 *
 * @extends Component<Refs>
 */
export class MediaGallery extends Component {
  connectedCallback() {
    super.connectedCallback();

    this.#controller = new AbortController();
    const { signal } = this.#controller;
    const target = this.closest('.shopify-section, dialog');

    target?.addEventListener(StandardEvents.productSelect, this.#handleProductSelect, { signal });
    this.refs.zoomDialogComponent?.addEventListener(ThemeEvents.zoomMediaSelected, this.#handleZoomMediaSelected, {
      signal,
    });
    this.addEventListener(SlideshowSelectEvent.eventName, this.#handleSlideshowSelect, { signal });
    this.#startOpeningVideo(signal);
  }

  #controller = new AbortController();

  get #openingVideo() {
    return /** @type {import('./media').DeferredMedia | null} */ (
      this.querySelector('deferred-media[data-gallery-autoplay]')
    );
  }

  /** @param {AbortSignal} signal */
  async #startOpeningVideo(signal) {
    const video = this.#openingVideo;
    if (!video || this.closest('dialog')) return;

    await customElements.whenDefined('deferred-media');
    if (signal.aborted || !this.contains(video) || (this.slideshow?.current ?? 0) !== 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (video.hasAttribute('data-media-loaded')) return;

    video.startPlayback();
    video.querySelector('iframe')?.addEventListener(
      'load',
      () => {
        if ((this.slideshow?.current ?? 0) !== 0) video.pauseMedia();
      },
      { once: true, signal }
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();

    this.#controller.abort();
    for (const preview of this.refs.upcomingMedia ?? []) {
      for (const animation of preview.getAnimations()) animation.cancel();
    }
  }

  /** @param {Event} event */
  #handleSlideshowSelect = (event) => {
    if (!(event instanceof SlideshowSelectEvent) || event.target !== this.slideshow) return;
    if (event.detail.index !== 0) this.#openingVideo?.pauseMedia?.();

    const previews = this.refs.upcomingMedia;
    if (!previews?.length) return;

    const animate = event.detail.userInitiated && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const previousPositions = new Map();
    if (animate) {
      for (const preview of previews) {
        if (!preview.hidden) previousPositions.set(preview, preview.getBoundingClientRect().left);
      }
    }

    const currentIndex = event.detail.index;
    for (const [index, preview] of previews.entries()) {
      for (const animation of preview.getAnimations()) animation.cancel();
      const distance = (index - currentIndex + previews.length) % previews.length;
      preview.hidden = distance === 0 || distance > 4;
      preview.style.order = String(distance);
    }

    if (!animate) return;
    for (const preview of previews) {
      const previousPosition = previousPositions.get(preview);
      if (preview.hidden || previousPosition === undefined) continue;

      const distance = previousPosition - preview.getBoundingClientRect().left;
      if (!distance) continue;

      preview.animate([{ transform: `translateX(${distance}px)` }, { transform: 'translateX(0)' }], {
        duration: 220,
        easing: 'ease-out',
      });
    }
  };

  /**
   * Handles a product select event by replacing the current media gallery with a new one.
   *
   * @param {ProductSelectEvent} event - The product select event.
   */
  #handleProductSelect = (event) => {
    if (!(event.target instanceof Element) || event.target.closest('product-card')) return;

    event.promise
      .then(({ detail }) => {
        if (!detail?.html) return;

        const { html } = detail;
        const newMediaGallery = html.querySelector('media-gallery');
        if (!newMediaGallery) return;

        this.replaceWith(newMediaGallery);
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') console.warn('[media-gallery] Event promise rejected:', error);
      });
  };

  /**
   * Handles the 'zoom-media:selected' event.
   * @param {ZoomMediaSelectedEvent} event - The zoom-media:selected event.
   */
  #handleZoomMediaSelected = async (event) => {
    this.slideshow?.select(event.detail.index, undefined, { animate: false });
  };

  /**
   * Zooms the media gallery.
   *
   * @param {number} index - The index of the media to zoom.
   * @param {PointerEvent} event - The pointer event.
   */
  zoom(index, event) {
    this.refs.zoomDialogComponent?.open(index, event);
  }

  /**
   * Preloads an image.
   * @param {number} index - The index of the media to preload.
   */
  preloadImage(index) {
    const zoomDialogMedia = this.refs.zoomDialogComponent?.refs.media[index];
    if (!zoomDialogMedia) return;

    this.refs.zoomDialogComponent?.loadHighResolutionImage(zoomDialogMedia);
  }

  get slideshow() {
    return this.refs.slideshow;
  }

  get media() {
    return this.refs.media;
  }

  get presentation() {
    return this.dataset.presentation;
  }
}

if (!customElements.get('media-gallery')) {
  customElements.define('media-gallery', MediaGallery);
}
