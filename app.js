const MAX_CHARS = 2000;
const DAILY_LIMIT = 20;
const HISTORY_LIMIT = 15;

const STORAGE_KEYS = {
  history: 'nani.history',
  historyEnabled: 'nani.historyEnabled',
  usage: 'nani.dailyUsage',
  privacyClosed: 'nani.privacyClosed'
};

const RISK_RULES = [
  { label: '強い断定', patterns: [/絶対/g, /間違いなく/g, /100%/g, /必ず/g] },
  { label: '命令調', patterns: [/しろ/g, /してくださいよ/g, /今すぐ/g, /やってください(?!ね)/g] },
  { label: '圧', patterns: [/至急/g, /早く/g, /いい加減/g, /すぐに/g] },
  { label: '決めつけ', patterns: [/どうせ/g, /いつもそう/g, /君はさ/g] },
  { label: '責め', patterns: [/なんで/g, /なんでできない/g, /ありえない/g] },
  { label: '皮肉っぽい', patterns: [/さすがですね/g, /ご立派/g, /天才ですね/g] },
  { label: '攻撃性', patterns: [/最悪/g, /ふざけるな/g, /無能/g, /バカ/g] },
  { label: '上から目線', patterns: [/教えてあげる/g, /分かってない/g, /当然だよね/g] },
  { label: '曖昧', patterns: [/適当に/g, /いい感じに/g, /なるはや/g] },
  { label: '要求が強い', patterns: [/必須です/g, /対応してください$/g, /今日本/g] }
];

const SOFTENING_TRANSFORMS = [
  { patterns: [/しろ/g], replace: 'していただけると助かります' },
  { patterns: [/してくださいよ/g], replace: 'ご対応いただけると助かります' },
  { patterns: [/今すぐ/g, /すぐに/g], replace: 'できるだけ早めに' },
  { patterns: [/早く/g], replace: 'お手すきで' },
  { patterns: [/至急/g], replace: 'お急ぎで恐縮ですが' },
  { patterns: [/なんでできない/g], replace: '難しい点があれば教えてください' },
  { patterns: [/なんで/g], replace: '差し支えなければ理由を' },
  { patterns: [/絶対/g], replace: 'できれば' },
  { patterns: [/必ず/g], replace: '可能であれば' },
  { patterns: [/ふざけるな/g, /バカ/g, /無能/g], replace: 'ご確認をお願いします' },
  { patterns: [/最悪/g], replace: '懸念があります' },
  { patterns: [/ありえない/g], replace: '気になる点があります' },
  { patterns: [/対応してください$/g], replace: 'ご対応いただけますでしょうか' }
];

const toneConfig = {
  standard: {
    closer: 'ご確認よろしくお願いします。'
  },
  formal: {
    closer: 'お手数をおかけしますが、何卒よろしくお願いいたします。'
  },
  casual: {
    closer: '確認してもらえると助かります。'
  }
};

const state = {
  outputs: null,
  labels: [],
  currentTone: 'standard',
  lastInput: '',
  historyEnabled: true
};

const el = {
  appLayout: document.getElementById('app-layout'),
  historyColumn: document.getElementById('history-column'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyToggle: document.getElementById('history-toggle'),
  sourceText: document.getElementById('source-text'),
  rewriteBtn: document.getElementById('rewrite-btn'),
  clearBtn: document.getElementById('clear-btn'),
  retryBtn: document.getElementById('retry-btn'),
  charCount: document.getElementById('char-count'),
  remainingCount: document.getElementById('remaining-count'),
  inputError: document.getElementById('input-error'),
  toneTabs: document.getElementById('tone-tabs'),
  tabButtons: Array.from(document.querySelectorAll('.tone-tab')),
  copyBtn: document.getElementById('copy-btn'),
  outputState: document.getElementById('output-state'),
  loadingState: document.getElementById('loading-state'),
  errorState: document.getElementById('error-state'),
  resultWrap: document.getElementById('result-wrap'),
  rewrittenText: document.getElementById('rewritten-text'),
  labelChips: document.getElementById('label-chips'),
  privacyBanner: document.getElementById('privacy-banner'),
  privacyClose: document.getElementById('privacy-close')
};

function inferContext(text) {
  const snsLike = /(w|笑|www|#|!!|!?)/.test(text) || text.length < 70;
  return snsLike ? 'sns' : 'message';
}

function detectLabels(text) {
  return RISK_RULES.filter((rule) => rule.patterns.some((pattern) => pattern.test(text))).map((rule) => rule.label);
}

function applyTransforms(text) {
  let updated = text;
  SOFTENING_TRANSFORMS.forEach((rule) => {
    rule.patterns.forEach((pattern) => {
      updated = updated.replace(pattern, rule.replace);
    });
  });
  return updated;
}

function normalizeSentence(text) {
  let t = text.trim();
  t = t.replace(/[!！]+/g, '。');
  t = t.replace(/[?？]+/g, '。');
  t = t.replace(/。{2,}/g, '。');
  t = t.replace(/\s+/g, ' ');
  if (t && !/[。]$/.test(t)) t += '。';
  return t;
}

function toFormal(text) {
  return text
    .replace(/お願いします。/g, 'お願いできますと幸いです。')
    .replace(/助かります。/g, '助かります。')
    .replace(/してもらえる/g, 'していただける')
    .replace(/確認して/g, 'ご確認いただき');
}

function toCasual(text) {
  return text
    .replace(/ご確認よろしくお願いします。/g, '確認お願いします。')
    .replace(/ご対応いただけますでしょうか。/g, '対応をお願いできますか。')
    .replace(/お手数をおかけしますが、/g, '')
    .replace(/何卒/g, 'どうぞ');
}

function buildOutputs(input) {
  const context = inferContext(input);
  const labels = detectLabels(input);
  const softened = normalizeSentence(applyTransforms(input));

  let standard = softened;
  if (context === 'sns') {
    standard = standard.replace(/。/g, '。').replace(/ご対応いただけると助かります。/g, '対応してもらえると助かります。');
  }
  if (!/よろしくお願いします。$/.test(standard)) {
    standard += ` ${toneConfig.standard.closer}`;
  }

  const formal = toFormal(standard).replace(/ご確認よろしくお願いします。/g, toneConfig.formal.closer);
  const casual = `${toCasual(standard).replace(/です。/g, 'です。')}`.replace(
    /ご確認よろしくお願いします。/g,
    toneConfig.casual.closer
  );

  return {
    labels,
    outputs: {
      standard,
      formal,
      casual
    }
  };
}

function updateCounter() {
  const len = el.sourceText.value.length;
  el.charCount.textContent = `${len} / ${MAX_CHARS}`;
  const remaining = Math.max(0, DAILY_LIMIT - getUsage().count);
  el.remainingCount.textContent = `本日の残り: ${remaining} / ${DAILY_LIMIT}`;
  const disabled = len === 0 || len > MAX_CHARS || remaining <= 0;
  el.rewriteBtn.disabled = disabled;
}

function showInitial() {
  el.outputState.classList.remove('hidden');
  el.loadingState.classList.add('hidden');
  el.errorState.classList.add('hidden');
  el.resultWrap.classList.add('hidden');
  el.toneTabs.classList.add('hidden');
  el.copyBtn.classList.add('hidden');
}

function showLoading() {
  el.outputState.classList.add('hidden');
  el.errorState.classList.add('hidden');
  el.resultWrap.classList.add('hidden');
  el.loadingState.classList.remove('hidden');
  el.toneTabs.classList.add('hidden');
  el.copyBtn.classList.add('hidden');
}

function showError() {
  el.loadingState.classList.add('hidden');
  el.errorState.classList.remove('hidden');
}

function renderResult() {
  if (!state.outputs) return;
  el.loadingState.classList.add('hidden');
  el.errorState.classList.add('hidden');
  el.outputState.classList.add('hidden');
  el.resultWrap.classList.remove('hidden');
  el.toneTabs.classList.remove('hidden');
  el.copyBtn.classList.remove('hidden');

  el.rewrittenText.textContent = state.outputs[state.currentTone];
  el.tabButtons.forEach((btn) => {
    const active = btn.dataset.tone === state.currentTone;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  el.labelChips.innerHTML = '';
  const labelsToShow = state.labels.length ? state.labels : ['曖昧'];
  labelsToShow.forEach((label) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = label;
    el.labelChips.appendChild(chip);
  });
}

function formatDateTime(iso) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
  } catch {
    return [];
  }
}

function setHistory(items) {
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(items.slice(0, HISTORY_LIMIT)));
}

function saveHistory() {
  if (!state.historyEnabled || !state.outputs) return;
  const items = getHistory();
  const record = {
    id: crypto.randomUUID(),
    input: state.lastInput,
    output: state.outputs[state.currentTone],
    tone: state.currentTone,
    createdAt: new Date().toISOString()
  };
  items.unshift(record);
  setHistory(items);
  renderHistory();
}

function removeHistory(id) {
  const filtered = getHistory().filter((item) => item.id !== id);
  setHistory(filtered);
  renderHistory();
}

function restoreFromHistory(item) {
  el.sourceText.value = item.input;
  const rebuilt = buildOutputs(item.input);
  state.outputs = rebuilt.outputs;
  state.labels = rebuilt.labels;
  state.currentTone = item.tone;
  state.lastInput = item.input;
  renderResult();
  updateCounter();
}

function renderHistory() {
  if (!state.historyEnabled) {
    el.historyColumn.classList.add('hidden');
    el.appLayout.classList.add('history-hidden');
    return;
  }

  el.historyColumn.classList.remove('hidden');
  el.appLayout.classList.remove('history-hidden');

  const items = getHistory();
  el.historyList.innerHTML = '';
  el.historyEmpty.classList.toggle('hidden', items.length > 0);

  items.forEach((item) => {
    const li = document.createElement('li');
    li.className = 'history-item';

    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'history-main';
    main.innerHTML = `<div>${item.output.slice(0, 42)}${item.output.length > 42 ? '…' : ''}</div><div class="history-meta">${item.tone} / ${formatDateTime(item.createdAt)}</div>`;
    main.addEventListener('click', () => restoreFromHistory(item));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'ghost history-delete';
    del.textContent = '削除';
    del.addEventListener('click', () => removeHistory(item.id));

    li.append(main, del);
    el.historyList.appendChild(li);
  });
}

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function getUsage() {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.usage) || '{}');
  const key = todayKey();
  if (stored.date !== key) {
    return { date: key, count: 0 };
  }
  return stored;
}

function incrementUsage() {
  const usage = getUsage();
  const next = { date: usage.date, count: usage.count + 1 };
  localStorage.setItem(STORAGE_KEYS.usage, JSON.stringify(next));
}

async function submitRewrite() {
  const text = el.sourceText.value.trim();
  el.inputError.textContent = '';

  if (!text) {
    el.inputError.textContent = '文章を入力してください。';
    return;
  }

  if (text.length > MAX_CHARS) {
    el.inputError.textContent = '2000文字以内で入力してください。';
    return;
  }

  const usage = getUsage();
  if (usage.count >= DAILY_LIMIT) {
    el.inputError.textContent = '本日の利用上限（20回）に達しました。日付が変わると再開できます。';
    updateCounter();
    return;
  }

  state.lastInput = text;
  showLoading();

  try {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const result = buildOutputs(text);
    state.outputs = result.outputs;
    state.labels = result.labels;
    state.currentTone = 'standard';
    renderResult();
    incrementUsage();
    updateCounter();
    saveHistory();
  } catch (error) {
    console.error(error);
    showError();
  }
}

function initHistoryToggle() {
  const saved = localStorage.getItem(STORAGE_KEYS.historyEnabled);
  state.historyEnabled = saved === null ? true : saved === 'true';
  el.historyToggle.checked = state.historyEnabled;

  el.historyToggle.addEventListener('change', () => {
    state.historyEnabled = el.historyToggle.checked;
    localStorage.setItem(STORAGE_KEYS.historyEnabled, String(state.historyEnabled));
    renderHistory();
  });
}

function initPrivacyNotice() {
  const closed = localStorage.getItem(STORAGE_KEYS.privacyClosed) === 'true';
  if (!closed) {
    el.privacyBanner.classList.remove('hidden');
  }

  el.privacyClose.addEventListener('click', () => {
    localStorage.setItem(STORAGE_KEYS.privacyClosed, 'true');
    el.privacyBanner.classList.add('hidden');
  });
}

function attachEvents() {
  el.sourceText.addEventListener('input', updateCounter);
  el.rewriteBtn.addEventListener('click', submitRewrite);
  el.clearBtn.addEventListener('click', () => {
    el.sourceText.value = '';
    state.lastInput = '';
    el.inputError.textContent = '';
    updateCounter();
  });
  el.retryBtn.addEventListener('click', submitRewrite);

  el.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.outputs) return;
      state.currentTone = btn.dataset.tone;
      renderResult();
    });
  });

  el.copyBtn.addEventListener('click', async () => {
    if (!state.outputs) return;
    await navigator.clipboard.writeText(state.outputs[state.currentTone]);
    const prev = el.copyBtn.textContent;
    el.copyBtn.textContent = 'Copied';
    setTimeout(() => {
      el.copyBtn.textContent = prev;
    }, 1000);
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function init() {
  initHistoryToggle();
  initPrivacyNotice();
  attachEvents();
  updateCounter();
  renderHistory();
  showInitial();
  registerServiceWorker();
}

init();
