// Show the result on the native dismissal card that opened the reason dialog.
export function installFeedbackConfirmation({ document, window, MutationObserver = window.MutationObserver }) {
  const cards = 'notification-multi-action-renderer,ytd-notification-multi-action-renderer';
  const forms = 'ytd-dismissal-follow-up-renderer,ytd-checkbox-survey-renderer';
  const items = 'yt-lockup-view-model,ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer';
  const fallbackText = 'Got it. We’ll tune your recommendations.';
  const shown = new Map(), pending = new Set();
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
    if ([...row.querySelectorAll('button,[role="button"],a[href]')].some(control =>
      control !== button && !control.contains(button) && !button.contains(control))) return null;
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
    let identity;
    try {
      identity = JSON.stringify([model(owner)?.videoId, binding?.videoId, command?.signalAction?.signal,
        binding?.buttons?.slice(0,16).map(item => item?.buttonRenderer?.command?.undoFeedbackEndpoint?.undoToken)]);
    } catch { return null; }
    return text && { card, parent: card.parentElement, binding, owner, ownerModel: model(owner),
      identity,
      actions, label, text, original: text.data, row, button, isReason, command,
      name: button.getAttribute('aria-label'), caption: button.textContent };
  }

  function sameCard(s) {
    const current = s.card.isConnected && cardSource(s.card, s.button);
    return current && current.command === s.command && current.isReason === s.isReason &&
      current.identity === s.identity &&
      current.name === s.name && current.caption === s.caption &&
      s.card.parentElement === s.parent && model(s.card) === s.binding &&
      s.card.closest(items) === s.owner && model(s.owner) === s.ownerModel && s.label.parentElement === s.card &&
      s.label.contains(s.text) && s.actions.parentElement === s.card && (s.row.parentElement === s.actions || (s.row.parentElement === s.wrapper && s.wrapper?.parentElement === s.actions)) &&
      s.row.contains(s.button);
  }

  function clicked(event) {
    if (!event.isTrusted) return;
    opener = null;
    const button = event.target?.closest?.('button,[role="button"]');
    const card = button?.closest(cards);
    if (!card) return;
    latest.get(card)?.cancel?.();
    latest.delete(card); // Undo or another opening supersedes this card's pending reply.
    for (const [host, restore] of shown) if (!host.isConnected) restore();
    opener = cardSource(card, button);
    if (opener) latest.set(card, opener);
  }

  function opened(event) {
    if (!event.target?.matches?.(forms)) return;
    // Native popup renderers may be reused without a close event.
    const previous = dialogs.get(event.target);
    if (previous && !opener) return;
    previous?.opener?.cancel?.();
    if (opener && sameCard(opener)) track(opener);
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
    // A normal clone retains the original light DOM text. Only the live
    // wrapper has the non-clonable shadow root with the acknowledgement.
    const message = document.createElement('span');
    const live = message.attachShadow({ mode:'open' });
    const status = document.createElement('span');
    status.setAttribute('role','status');
    live.append(status);
    const hadFocus = s.row.contains(document.activeElement);
    // Only this wrapper has an unassigned light DOM. A native clone keeps
    // its reason action visible even while the original remains confirmed.
    const wrapper = document.createElement('span');
    wrapper.style.display = 'contents';
    wrapper.attachShadow({ mode:'open' });
    s.wrapper = wrapper;
    s.text.replaceWith(message);
    message.append(s.text);
    status.textContent = confirmationText;
    s.row.replaceWith(wrapper);
    wrapper.append(s.row);

    // Watch the card's own content and the direct children of its ancestors.
    // Moving a whole card or removing its feed does not mutate the card itself.
    const ancestors = new Set();
    const observer = new MutationObserver(records => {
      // The native item can move as a unit and keep the same immediate
      // parent. Retire its confirmation before a new feed can recycle it.
      if (records.some(record => [...record.removedNodes].some(node => node === s.card || ancestors.has(node)))) {
        restore();
        return;
      }
      if (records.some(record => record.target === s.card || s.card.contains(record.target)) &&
          (!sameCard(s) || message.childNodes.length !== 1 || s.text.parentNode !== message || s.text.data !== s.original)) restore();
    });
    function restore() {
      observer.disconnect();
      shown.delete(s.card);
      if (wrapper.parentNode) wrapper.replaceWith(...wrapper.childNodes);
      delete s.wrapper;
      if (message.parentNode) message.replaceWith(...message.childNodes);
    }
    shown.set(s.card, restore);
    const targets = new Map([[s.card, { childList: true, characterData: true, subtree: true,
      attributes: true, attributeFilter: ['aria-label', 'role', 'href'] }]]);
    for (let node = s.card.parentElement; node; node = node.parentElement) {
      ancestors.add(node);
      targets.set(node, { childList: true });
    }
    if (observer.replaceRegistrations) observer.replaceRegistrations(targets);
    else for (const [target, options] of targets) observer.observe(target, options);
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
    if (!state?.receipt || event.detail?.canceled) { state?.opener?.cancel?.(); return; }
    const origin = event.detail?.context?.openingElement;
    // Only release the opener owned by this popup. A newer request may own the card.
    const abandon = () => state.opener?.cancel?.();
    if (origin != null && !(origin instanceof window.Element)) return abandon();
    const card = origin?.closest?.(cards);
    const s = state.opener || (card && latest.get(card));
    if (!s || (origin && !s.row.contains(origin) && !origin.contains(s.row))) return abandon();
    // A generic survey or a popup opened by a container cannot identify its button on its own.
    if (!s.isReason && !(form.localName === 'ytd-dismissal-follow-up-renderer' && origin && s.row.contains(origin))) return abandon();
    if (!sameCard(s) || latest.get(s.card) !== s) return abandon();
    if (!s.cancel) track(s);
    void state.receipt.then(text => {
      if (!pending.has(s.cancel)) return;
      s.cancel(true);
      if (text) show(s, text);
    }, () => s.cancel());
  }

  function track(s) {
    // A native card can be recycled while its request is still in flight,
    // including a detach and reinsertion under the same parent.
    const path = new Set();
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.removedNodes].some(node => path.has(node))) || !sameCard(s)) cancel();
    });
    function cancel(completed = false) {
      window.clearTimeout(timeout);
      observer.disconnect();
      pending.delete(cancel);
      if (!completed && latest.get(s.card) === s) latest.delete(s.card);
    }
    const timeout = window.setTimeout(cancel, 120000);
    s.cancel = cancel;
    pending.add(cancel);
    const targets = new Map([[s.card, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['aria-label', 'role', 'href'] }]]);
    for (let node = s.card; node; node = node.parentElement) {
      path.add(node);
      if (node.parentElement) targets.set(node.parentElement, { childList: true });
    }
    if (observer.replaceRegistrations) observer.replaceRegistrations(targets);
    else for (const [target, options] of targets) observer.observe(target, options);
  }

  function reset() {
    opener = null;
    dialogs = new WeakMap();
    latest = new WeakMap();
    for (const cancel of pending) cancel();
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
