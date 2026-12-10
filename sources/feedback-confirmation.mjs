// Show the result on the native dismissal card that opened the reason dialog.
export function installFeedbackConfirmation({ document, window, MutationObserver = window.MutationObserver }) {
  const cards = 'notification-multi-action-renderer,ytd-notification-multi-action-renderer';
  const forms = 'ytd-dismissal-follow-up-renderer,ytd-checkbox-survey-renderer';
  const items = 'yt-lockup-view-model,ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer';
  const fallbackText = 'Got it. We’ll tune your recommendations.';
  const shown = new Map();
  let latest = new WeakMap(), dialogs = new WeakMap(), opener = null;

  function model(element) {
    try {
      const value = typeof element?.componentProps?.data === 'function' ? element.componentProps.data() :
        (element?.polymerController || element)?.data;
      return value && typeof value === 'object' ? value : undefined;
    } catch { return undefined; }
  }

  function cardSource(card, button) {
    const actions = card.querySelector(':scope > #buttons,:scope > .ytNotificationMultiActionRendererButtonContainer');
    const label = card.querySelector(':scope > #text,:scope > .ytNotificationMultiActionRendererTextContainer');
    if (!actions?.contains(button) || !label) return null;
    let row = button;
    while (row.parentElement !== actions) row = row.parentElement;
    const walker = document.createTreeWalker(label, window.NodeFilter.SHOW_TEXT);
    let text;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.data.trim()) continue;
      if (text) return null;
      text = node;
    }
    const binding = model(card);
    const index = [...actions.children].indexOf(row);
    const nativeButton = model(button.closest('button-view-model,ytd-button-renderer')) || binding?.buttons?.[index]?.buttonRenderer;
    const command = nativeButton?.rendererContext?.commandContext?.onTap?.innertubeCommand ||
      nativeButton?.command || nativeButton?.navigationEndpoint || nativeButton?.serviceEndpoint;
    const signals = command?.signalServiceEndpoint?.actions;
    const isReason = command?.signalAction?.signal === 'TELL_US_WHY' || Boolean(command?.openPopupAction?.popup?.dismissalFollowUpRenderer) ||
      Array.isArray(signals) && signals.some(action => action?.signalAction?.signal === 'TELL_US_WHY') ||
      [button.getAttribute('aria-label'), button.textContent].some(value => value?.trim().toLowerCase() === 'tell us why');
    const owner = card.closest(items);
    return text && { card, parent: card.parentElement, binding, owner, ownerModel: model(owner),
      actions, label, text, original: text.data, row, button, isReason };
  }

  function sameCard(s) {
    return s.card.isConnected && s.card.parentElement === s.parent && model(s.card) === s.binding &&
      s.card.closest(items) === s.owner && model(s.owner) === s.ownerModel && s.label.parentElement === s.card &&
      s.label.contains(s.text) && s.actions.parentElement === s.card && s.row.parentElement === s.actions && s.row.contains(s.button);
  }

  function clicked(event) {
    if (!event.isTrusted) return;
    opener = null;
    const button = event.target?.closest?.('button,[role="button"]');
    const card = button?.closest(cards);
    if (!card) return;
    latest.delete(card); // Undo or another opening supersedes this card's pending reply.
    for (const [host, restore] of shown) if (!host.isConnected) restore();
    opener = cardSource(card, button);
    if (opener) latest.set(card, opener);
  }

  function opened(event) {
    if (!event.target?.matches?.(forms)) return;
    dialogs.set(event.target, { opener });
    opener = null;
  }

  function nativeSuccessText(actions) {
    if (!Array.isArray(actions)) return;
    for (const action of actions) {
      const value = action?.replaceEnclosingAction?.item?.notificationTextRenderer?.successResponseText;
      if (!value) continue;
      let text = typeof value === 'string' ? value : value.simpleText ?? value.content;
      if (text == null && Array.isArray(value.runs) && value.runs.every(run => typeof run?.text === 'string')) {
        text = value.runs.map(run => run.text).join('');
      }
      if (typeof text === 'string' && text.trim()) return text;
    }
  }

  function sent(event) {
    const form = event.target;
    if (!form?.matches?.(forms) || !form.closest('ytd-popup-container')) return;
    const { endpoint, ajaxPromise } = event.detail || {};
    if (typeof ajaxPromise?.then !== 'function' || !(endpoint?.feedbackEndpoint || endpoint?.multiFeedbackTokenCommand ||
        endpoint?.signalServiceEndpoint && endpoint.commandMetadata?.webCommandMetadata?.apiUrl === '/youtubei/v1/feedback')) return;
    const boxes = form.querySelectorAll('[role="checkbox"]');
    const count = boxes.length ? [...boxes].filter(box => box.getAttribute('aria-checked') === 'true').length :
      form.querySelectorAll('input[type="checkbox"]:checked').length;
    if (!count) return;
    const state = dialogs.get(form) || {};
    const submitText = nativeSuccessText(model(form)?.submitActions);
    // Observe the native request. Its promise stays valid after YouTube closes or reuses the dialog.
    state.receipt = Promise.resolve(ajaxPromise).then(reply => {
      const data = reply?.data ?? reply;
      const rows = data?.feedbackResponses;
      if (reply?.error || data?.error || !Array.isArray(rows) || rows.length !== count || !rows.every(row => row?.isProcessed === true)) return;
      return nativeSuccessText(reply?.actions) || nativeSuccessText(data?.actions) || nativeSuccessText(data?.commands) || submitText || fallbackText;
    }, () => undefined);
    dialogs.set(form, state);
  }

  function show(s, confirmationText) {
    if (latest.get(s.card) !== s || !sameCard(s) || s.text.data !== s.original || shown.has(s.card)) return;
    const display = s.row.style.getPropertyValue('display'), priority = s.row.style.getPropertyPriority('display');
    const addLive = !s.label.hasAttribute('aria-live');
    const hadFocus = s.row.contains(document.activeElement);
    if (addLive) s.label.setAttribute('aria-live', 'polite');
    s.text.data = confirmationText;
    s.row.style.setProperty('display', 'none', 'important');

    // YouTube can restamp either the message or the action in a recycled card.
    // Observe only this acknowledged card. Native replacements keep their own text.
    const observer = new MutationObserver(() => {
      if (!sameCard(s) || s.text.data !== confirmationText) restore();
    });
    function restore() {
      observer.disconnect();
      shown.delete(s.card);
      if (s.label.contains(s.text) && s.text.data === confirmationText) s.text.data = s.original;
      if (s.row.style.getPropertyValue('display') === 'none' && s.row.style.getPropertyPriority('display') === 'important') {
        if (display) s.row.style.setProperty('display', display, priority);
        else s.row.style.removeProperty('display');
      }
      if (addLive && s.label.getAttribute('aria-live') === 'polite') s.label.removeAttribute('aria-live');
    }
    shown.set(s.card, restore);
    observer.observe(s.card, { childList: true, characterData: true, subtree: true });
    if (hadFocus) {
      const remaining = [...s.actions.querySelectorAll('button:not(:disabled)')].find(button =>
        !s.row.contains(button) && button.getClientRects().length);
      remaining?.focus({ preventScroll: true });
    }
  }

  function closed(event) {
    const form = event.detail?.popupRenderer || event.target;
    const state = dialogs.get(form);
    dialogs.delete(form);
    if (!state?.receipt || event.detail?.canceled) return;
    const origin = event.detail?.context?.openingElement;
    if (origin != null && !(origin instanceof window.Element)) return;
    const card = origin?.closest?.(cards);
    const s = state.opener || (card && latest.get(card));
    if (!s || (origin && !s.row.contains(origin) && !origin.contains(s.row))) return;
    // A generic survey or a popup opened by a container cannot identify its button on its own.
    if (!s.isReason && !(form.localName === 'ytd-dismissal-follow-up-renderer' && origin && s.row.contains(origin))) return;
    void state.receipt.then(text => { if (text) show(s, text); });
  }

  function reset() {
    opener = null;
    dialogs = new WeakMap();
    latest = new WeakMap();
    for (const restore of shown.values()) restore();
  }
  const listeners = [['click', clicked], ['yt-popup-opened', opened], ['yt-service-request-sent', sent],
    ['yt-popup-closed', closed], ['yt-navigate-start', reset], ['pagehide', reset]];
  for (const [type, fn] of listeners) window.addEventListener(type, fn, true);
  return () => {
    for (const [type, fn] of listeners) window.removeEventListener(type, fn, true);
    reset();
  };
}
