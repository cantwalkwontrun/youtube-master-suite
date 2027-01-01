import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { launchFixtureBrowser, waitForSuiteHealth } from './fixture-browser.mjs';

const suite = readFileSync(new URL('../../youtube-master-suite.user.js', import.meta.url), 'utf8');
let browser;
before(async () => { browser = await launchFixtureBrowser(); });
after(async () => { await browser?.close(); });

async function open(t, { modern = true, survey = false, script = suite } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const errors = [];
  t.after(async () => { try { assert.deepEqual(errors, []); } finally { await context.close(); } });
  await context.route('**/*', route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: 'text/html', body: '<html lang="en-GB"><body><ytd-app><ytd-browse></ytd-browse><ytd-popup-container></ytd-popup-container></ytd-app></body></html>' })
    : route.abort());
  await context.addInitScript({ content: script });
  const page = await context.newPage();
  page.setDefaultTimeout(3500);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://www.youtube.com/');
  await waitForSuiteHealth(page, 8, { timeoutMs: 10000, requireReady: true, errors });
  await page.evaluate(({ modern, survey }) => {
    const form = document.createElement(survey ? 'ytd-checkbox-survey-renderer' : 'ytd-dismissal-follow-up-renderer');
    form.innerHTML = '<label><input type="checkbox">Already watched</label><button>Cancel</button><button>Submit</button>';
    form.hidden = true;
    document.querySelector('ytd-popup-container').append(form);
    const fire = (type, detail) => form.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
    let openingElement;
    const endpoint = { commandMetadata: { webCommandMetadata: { apiUrl: '/youtubei/v1/feedback' } },
      ...(survey ? { feedbackEndpoint: {} } : { signalServiceEndpoint: { signal: 'SUBMIT_FEEDBACK' } }) };
    const requests = [];
    window.feedback = { requests, undo: 0, endpoint, form, close(origin = openingElement) {
      form.hidden = true;
      fire('yt-popup-closed', { context: { openingElement: origin }, popupRenderer: form, canceled: false });
    } };
    for (const name of ['first', 'second']) {
      const item = document.createElement('ytd-rich-item-renderer');
      const card = document.createElement(modern ? 'notification-multi-action-renderer' : 'ytd-notification-multi-action-renderer');
      card.id = name;
      card.innerHTML = modern
        ? '<span aria-live="polite" class="ytNotificationMultiActionRendererTextContainer"><span>Video removed</span></span><div class="ytNotificationMultiActionRendererButtonContainer"><div><button>Undo</button></div><div><button>Tell us why</button></div></div>'
        : '<span id="text">Video removed</span><div id="buttons"><ytd-button-renderer><button>Undo</button></ytd-button-renderer><ytd-button-renderer><button>Tell us why</button></ytd-button-renderer></div>';
      const [undo, why] = card.querySelectorAll('button');
      undo.onclick = () => { window.feedback.undo++; card.remove(); };
      why.onclick = () => {
        openingElement = why.parentElement;
        form.hidden = false;
        form.querySelector('input').checked = false;
        fire('yt-popup-opened', form);
      };
      item.append(card);
      document.querySelector('ytd-browse').append(item);
    }
    const [cancel, submit] = form.querySelectorAll('button');
    cancel.onclick = () => window.feedback.close();
    submit.onclick = () => {
      if (!form.querySelector('input').checked) return;
      const ajaxPromise = new Promise((resolve, reject) => requests.push({ resolve, reject }));
      fire('yt-service-request-sent', { ajaxPromise, endpoint });
      window.feedback.close();
    };
  }, { modern, survey });
  return page;
}

async function submit(page, id = 'first') {
  await page.locator('#' + id).getByRole('button', { name: 'Tell us why' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
}

const receipt = { data: { feedbackResponses: [{ isProcessed: true }] } };
const confirmation = 'Got it. We’ll tune your recommendations.';
const message = (page, id = 'first') => page.locator('#' + id + ' > span');
const why = (page, id = 'first') => page.locator('#' + id).getByRole('button', { name: 'Tell us why' });

test('moving an acknowledged card to a different owner restores its original actions', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, { exact: true }).waitFor();
  await page.evaluate(() => {
    const replacement = document.createElement('ytd-rich-item-renderer');
    document.querySelector('ytd-browse').append(replacement);
    replacement.append(document.querySelector('#first'));
  });
  await page.waitForFunction(() => document.querySelector('#first > span')?.textContent === 'Video removed');
  assert.equal(await why(page).isVisible(), true);
  assert.equal(await page.locator('#first').getByRole('button', { name: 'Undo' }).isVisible(), true);
});

test('removing an ancestor restores an acknowledged card before native reuse', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, { exact: true }).waitFor();
  await page.evaluate(() => {
    window.removedFeedbackOwner = document.querySelector('#first').closest('ytd-rich-item-renderer');
    window.removedFeedbackOwner.remove();
  });
  await page.waitForFunction(() =>
    window.removedFeedbackOwner.querySelector('#first > span')?.textContent === 'Video removed');
  await page.evaluate(() => document.querySelector('ytd-browse').append(window.removedFeedbackOwner));
  assert.equal(await why(page).isVisible(), true);
  assert.equal(await message(page).innerText(), 'Video removed');
});

for (const [layout, modern, survey] of [['modern card and survey', true, true], ['legacy card and follow-up', false, false]]) {
  test(layout + ' shows the recommendation confirmation only after YouTube processes the reason and keeps native Undo', async t => {
    const page = await open(t, { modern, survey });
    await submit(page);
    assert.equal(await message(page).innerText(), 'Video removed');
    assert.equal(await why(page).isVisible(), true);
    await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
    await page.getByText(confirmation, { exact: true }).waitFor();
    assert.equal(await why(page).isVisible(), false);
    assert.equal(await why(page, 'second').isVisible(), true);
    await page.locator('#first').getByRole('button', { name: 'Undo' }).click();
    assert.equal(await page.evaluate(() => feedback.undo), 1);
  });
}

test('uses the native success card wording verbatim after acceptance, preferring the reply over the survey default', async t => {
  const page = await open(t, { survey: true });
  const replacement = successResponseText => ({ replaceEnclosingAction: { item: { notificationTextRenderer: { successResponseText } } } });
  await page.evaluate(action => { feedback.form.data = { submitActions: [action] }; }, replacement({ simpleText: 'Avis enregistré.' }));
  await submit(page);
  const reply = { ...receipt, actions: [replacement({ runs: [{ text: 'Merci' }, { text: ' pour votre avis !' }] })] };
  await page.evaluate(value => feedback.requests[0].resolve(value), reply);
  await page.locator('#first').getByText('Merci pour votre avis !', { exact: true }).waitFor();

  await submit(page, 'second');
  await page.evaluate(value => feedback.requests[1].resolve(value), { data: { feedbackResponses: [{ isProcessed: false }] } });
  assert.equal(await message(page, 'second').innerText(), 'Video removed');
  assert.equal(await why(page, 'second').isVisible(), true);
  await submit(page, 'second');
  await page.evaluate(value => feedback.requests[2].resolve(value), receipt);
  await page.locator('#second').getByText('Avis enregistré.', { exact: true }).waitFor();
});

test('ignores unrelated notices and malformed success text when choosing the confirmation', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(() => feedback.requests[0].resolve({ data: { feedbackResponses: [{ isProcessed: true }], actions: [
    { replaceEnclosingAction: { item: { notificationMultiActionRenderer: { responseText: { simpleText: 'Video removed' } } } } },
    { replaceEnclosingAction: { item: { notificationTextRenderer: { successResponseText: { runs: [{ text: 'Incomplete' }, {}] } } } } }
  ] } }));
  await page.locator('#first').getByText(confirmation, { exact: true }).waitFor();
});

test('preserves punctuation from native commands in an unwrapped reply', async t => {
  const page = await open(t, { modern: false });
  const wording = "Got it. We'll tune your recommendations.";
  for (const [id, value] of [['first', { content: wording }], ['second', wording]]) {
    await submit(page, id);
    await page.evaluate(successResponseText => feedback.requests.at(-1).resolve({
      feedbackResponses: [{ isProcessed: true }],
      commands: [{ replaceEnclosingAction: { item: { notificationTextRenderer: { successResponseText } } } }]
    }), value);
    await page.locator('#' + id).getByText(wording, { exact: true }).waitFor();
  }
});

test('cancelling, failed, partial and missing acknowledgements leave the native retry available', async t => {
  const page = await open(t);
  await why(page).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await page.evaluate(() => feedback.requests.length), 0);
  for (const result of ['reject', {}, { data: { feedbackResponses: [] } },
    { data: { feedbackResponses: [{ isProcessed: true }, { isProcessed: false }] } }]) {
    await submit(page);
    await page.evaluate(value => {
      const request = feedback.requests.at(-1);
      if (value === 'reject') request.reject(new Error('Simulated network failure'));
      else request.resolve(value);
    }, result);
    assert.equal(await why(page).isVisible(), true);
    assert.equal(await message(page).innerText(), 'Video removed');
  }
});

test('out-of-order acknowledgements remain attached to their own card and retry', async t => {
  const page = await open(t);
  await submit(page);
  await submit(page, 'second');
  await submit(page);
  await page.evaluate(value => { feedback.requests[1].resolve(value); feedback.requests[0].resolve(value); }, receipt);
  await page.locator('#second').getByText(confirmation, { exact: true }).waitFor();
  assert.equal(await message(page).innerText(), 'Video removed');
  await page.evaluate(value => feedback.requests[2].resolve(value), receipt);
  await page.locator('#first').getByText(confirmation, { exact: true }).waitFor();
});

test('recycling, navigation and YouTube’s own confirmation take precedence over a delayed reply', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => {
    const first = document.getElementById('first');
    first.replaceWith(first.cloneNode(true));
    feedback.requests[0].resolve(value);
  }, receipt);
  await submit(page, 'second');
  await page.evaluate(value => {
    document.querySelector('#second > span').textContent = 'Native confirmation';
    feedback.requests[1].resolve(value);
  }, receipt);
  assert.equal(await message(page).innerText(), 'Video removed');
  assert.equal(await message(page, 'second').innerText(), 'Native confirmation');
  await submit(page, 'second');
  await page.evaluate(value => {
    document.dispatchEvent(new Event('yt-navigate-start', { bubbles: true }));
    feedback.requests[2].resolve(value);
  }, receipt);
  assert.equal(await why(page, 'second').isVisible(), true);
});

test('a native restamp after confirmation makes the new reason button usable', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, { exact: true }).waitFor();
  await page.evaluate(() => { document.querySelector('#first > span').textContent = 'Video removed'; });
  await why(page).waitFor();
  await why(page).click();
  assert.equal(await page.getByRole('checkbox').isVisible(), true);
});

test('a partial receipt for two checked reasons keeps the reason available until a complete retry', async t => {
  const page = await open(t, { survey: true });
  await page.evaluate(() => { feedback.form.querySelector('label').after(feedback.form.querySelector('label').cloneNode(true)); });
  for (const count of [1, 2]) {
    await why(page).click();
    for (const box of await page.getByRole('checkbox').all()) await box.check();
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.evaluate(number => feedback.requests.at(-1).resolve({
      feedbackResponses: Array.from({ length: number }, () => ({ isProcessed: true }))
    }), count);
    if (count === 1) assert.equal(await why(page).isVisible(), true);
  }
  await page.getByText(confirmation, { exact: true }).waitFor();
});

test('a reply from a different opener cannot change the card or disable its Undo button', async t => {
  const page = await open(t, { survey: true });
  await page.evaluate(() => {
    const close = feedback.close;
    feedback.close = () => close(document.querySelector('#second button'));
  });
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  assert.equal(await message(page).innerText(), 'Video removed');
  assert.equal(await why(page).isVisible(), true);
  assert.equal(await page.locator('#second').getByRole('button', { name: 'Undo' }).isVisible(), true);
});

test('same-node reuse by a different native video discards the previous receipt', async t => {
  const page = await open(t);
  await page.evaluate(() => { document.getElementById('first').parentElement.data = { id: 1 }; });
  await submit(page);
  await page.evaluate(value => {
    document.getElementById('first').parentElement.data = { id: 2 };
    feedback.requests[0].resolve(value);
  }, receipt);
  assert.equal(await why(page).isVisible(), true);
  assert.equal(await message(page).innerText(), 'Video removed');
});

test('translated native feedback signals work with a container opener; a generic survey on Undo stays native', async t => {
  const page = await open(t, { survey: true });
  await page.evaluate(() => {
    const card = document.getElementById('first'), [undo, why] = card.querySelectorAll('button');
    const close = feedback.close;
    feedback.close = () => close(card.parentElement);
    why.textContent = 'Dites-nous pourquoi';
    card.data = { buttons: [{ buttonRenderer: { command: { undoFeedbackEndpoint: {} } } },
      { buttonRenderer: { command: { signalAction: { signal: 'TELL_US_WHY' } } } }] };
    undo.onclick = why.onclick;
  });
  for (const name of ['Undo', 'Dites-nous pourquoi']) {
    await page.locator('#first').getByRole('button', { name, exact: true }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.evaluate(value => feedback.requests.at(-1).resolve(value), receipt);
    assert.equal(await page.locator('#first').getByRole('button', { name: 'Undo' }).isVisible(), true);
    if (name === 'Undo') assert.equal(await message(page).innerText(), 'Video removed');
  }
  await page.getByText(confirmation, { exact: true }).waitFor();
});

test('a confirmed item moved to a new section loses its receipt before reuse', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, { exact: true }).waitFor();
  await page.evaluate(async () => {
    const owner = document.querySelector('#first').closest('ytd-rich-item-renderer');
    const wrapper = document.createElement('section');
    document.querySelector('ytd-browse').append(wrapper); wrapper.append(owner);
    await new Promise(requestAnimationFrame);
    owner.remove();
    await new Promise(requestAnimationFrame);
    wrapper.append(owner);
  });
  assert.equal(await why(page).isVisible(), true);
  assert.equal(await message(page).innerText(), 'Video removed');
});

for (const move of [true, false]) test(`late receipt keeps a reused Share action visible (move ${move})`, async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(move => {
    const item = document.querySelector('#first').closest('ytd-rich-item-renderer');
    if (move) {
      const parent = document.createElement('section');
      document.querySelector('ytd-browse').append(parent);
      parent.append(item);
    } else {
      const action = item.querySelectorAll('button')[1];
      action.textContent = 'Share'; action.setAttribute('aria-label', 'Share');
    }
  }, move);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.locator('#first > span').first().textContent(), 'Video removed');
  assert.equal(await page.locator('#first button').nth(1).isVisible(), true);
});

test('moving an item before Submit cancels its confirmation', async t => {
  const page = await open(t);
  await why(page).click();
  await page.evaluate(() => {
    const parent = document.createElement('section');
    document.querySelector('ytd-browse').append(parent);
    parent.append(document.querySelector('#first').closest('ytd-rich-item-renderer'));
  });
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Submit'}).click();
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  assert.equal(await message(page).textContent(), 'Video removed');
  assert.equal(await why(page).isVisible(), true);
});

test('an extra action in a confirmed row stays usable', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, {exact:true}).waitFor();
  await page.evaluate(() => {
    const button = document.createElement('button'); button.textContent = 'Share';
    document.querySelectorAll('#first button')[1].after(button);
  });
  await page.getByRole('button',{name:'Share'}).waitFor();
});

test('only the latest unresolved response keeps a feedback observer', async t => {
  const script = suite.replace('pending.add(cancel);', 'pending.add(cancel); window.pendingFeedback = pending;');
  const page = await open(t, {script});
  for (let i = 0; i < 5; i++) await submit(page);
  assert.equal(await page.evaluate(() => window.pendingFeedback.size), 1);
  await page.evaluate(value => feedback.requests[4].resolve(value), receipt);
  await page.getByText(confirmation, {exact:true}).waitFor();
  assert.equal(await page.evaluate(() => window.pendingFeedback.size), 0);
});

for (const attr of ['role','href']) test('confirmed feedback reveals a late interactive control with ' + attr, async t => {
  const page=await open(t);
  await submit(page);
  await page.evaluate(value=>feedback.requests[0].resolve(value),receipt);
  await page.getByText(confirmation,{exact:true}).waitFor();
  await page.evaluate(async attr=>{
    const node=document.createElement(attr==='role'?'span':'a');
    node.textContent='Share';
    document.querySelectorAll('#first button')[1].after(node);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    node.setAttribute(attr,attr==='role'?'button':'#share');
  },attr);
  await page.getByText('Share',{exact:true}).waitFor({timeout:3500});
});

for(const delay of [0,8]) test('a cloned confirmation releases the reason and message after frames '+delay,async t=>{
  const page=await open(t);
  await submit(page);
  await page.evaluate(value=>feedback.requests[0].resolve(value),receipt);
  await page.getByText(confirmation,{exact:true}).waitFor();
  await page.evaluate(async frames=>{
    const card=document.querySelector('#first'), copy=card.cloneNode(true), anchor=document.createElement('div');
    card.replaceWith(anchor);
    for(let i=0;i<frames;i++) await new Promise(requestAnimationFrame);
    anchor.replaceWith(copy);
  },delay);
  await why(page).waitFor({state:'visible',timeout:3500});
  assert.equal(await message(page).innerText(),'Video removed');
});

test('a second copy of a confirmed card retains its own reason action', async t => {
  const page = await open(t);
  await submit(page);
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation,{exact:true}).waitFor();
  await page.evaluate(() => {
    const card = document.querySelector('#first'), copy = card.cloneNode(true);
    copy.id = 'additional';
    card.after(copy);
  });
  await why(page,'additional').waitFor({state:'visible',timeout:3500});
  assert.equal(await message(page,'additional').innerText(),'Video removed');
  assert.equal(await why(page).isVisible(),false);
});

for (const modern of [true,false]) test('replacing text inside a confirmed '+(modern?'modern':'legacy')+' message preserves the new native text', async t => {
  const page = await open(t,{modern});
  await submit(page);
  await page.evaluate(value=>feedback.requests[0].resolve(value),receipt);
  const status = page.getByText(confirmation,{exact:true});
  await status.waitFor();
  await status.evaluate(node=>{
    const message = node.getRootNode().host;
    const native = document.createElement('strong');
    native.textContent = 'Updated native message';
    message.replaceChildren(native);
  });
  await why(page).waitFor();
  assert.equal(await status.count(),0);
  assert.equal(await page.locator('#first strong').innerText(),'Updated native message');
});

test('mismatched popup origin releases the tracked feedback request immediately', async t => {
  const script = suite.replace('pending.add(cancel);', 'pending.add(cancel); window.pendingFeedback = pending;');
  const page = await open(t, { script });
  await page.evaluate(() => {
    const close = feedback.close;
    feedback.close = () => close(document.querySelector('#second'));
  });
  await submit(page);
  assert.equal(await page.evaluate(() => window.pendingFeedback.size), 0);
});

test('reusing a feedback popup releases the abandoned opener', async t => {
  const script = suite.replace('pending.add(cancel);', 'pending.add(cancel); window.pendingFeedback = pending;');
  const page = await open(t, {script});
  for (const id of ['first', 'second']) {
    await page.locator('#' + id + ' button').last().click();
    assert.equal(await page.evaluate(() => window.pendingFeedback.size), 1);
  }
  await page.evaluate(() => feedback.close());
  assert.equal(await page.evaluate(() => window.pendingFeedback.size), 0);
});

test('a duplicate popup-opened event preserves the pending feedback request', async t => {
  const page = await open(t);
  await page.locator('#first').getByRole('button', {name:'Tell us why'}).click();
  await page.evaluate(() => feedback.form.dispatchEvent(new Event('yt-popup-opened', { bubbles:true })));
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name:'Submit', exact:true }).click();
  await page.evaluate(value => feedback.requests[0].resolve(value), receipt);
  await page.getByText(confirmation, {exact:true}).waitFor({timeout:3000});
});
