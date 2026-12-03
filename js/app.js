// ============================================================================
// ちがい図鑑 — メインアプリケーションロジック
// ============================================================================

import {
  NETWORK_DEVICES,
  NETWORK_DEVICE_ORDER,
  TOPOLOGY_PATTERNS,
  NETWORK_MATRIX_ROWS,
  DIAGNOSTIC_TREE,
  NETWORK_PITFALLS,
} from './data-network.js';
import { CATEGORIES, ALL_TOPICS, getTopicById } from './data-topics.js';
import { QUIZ_QUESTIONS } from './data-quiz.js';
import { renderNetworkTopologySVG, renderTopicDiagramSVG } from './diagrams.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================================
// State
// ============================================================================
const state = {
  patternId: TOPOLOGY_PATTERNS[0].id,
  selectedDeviceId: TOPOLOGY_PATTERNS[0].defaultFocus,
  diagHistory: ['start'],
  activeCategory: 'all',
  searchQuery: '',
  activeTopicId: null,
  quizMode: 'all',
  quizPool: [],
  quizIndex: 0,
  quizAnswered: false,
  quizScore: 0,
  quizMistakes: [],
};

// ============================================================================
// 1. Flagship Network Guide: Simulator, Inspector, Cards, Table, Diagnostic
// ============================================================================
function renderTopologyTabs() {
  const container = document.getElementById('topology-pattern-tabs');
  container.innerHTML = TOPOLOGY_PATTERNS.map(
    (p) => `
      <button type="button"
              class="pattern-btn ${p.id === state.patternId ? 'is-active' : ''}"
              role="tab"
              aria-selected="${p.id === state.patternId}"
              data-pattern-id="${p.id}">
        ${escapeHtml(p.label)}
      </button>
    `
  ).join('');

  container.querySelectorAll('.pattern-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextPattern = TOPOLOGY_PATTERNS.find((p) => p.id === btn.dataset.patternId);
      if (!nextPattern) return;
      state.patternId = nextPattern.id;
      state.selectedDeviceId = nextPattern.defaultFocus;
      renderTopologySection();
    });
  });
}

function renderTopologyStage() {
  const pattern = TOPOLOGY_PATTERNS.find((p) => p.id === state.patternId) || TOPOLOGY_PATTERNS[0];
  const svgWrap = document.getElementById('topology-svg-container');
  svgWrap.innerHTML = renderNetworkTopologySVG(pattern, state.selectedDeviceId);

  const summaryEl = document.getElementById('topology-pattern-summary');
  summaryEl.innerHTML = `
    <span class="pattern-badge">${escapeHtml(pattern.badge)}</span>
    <span>${escapeHtml(pattern.summary)}</span>
  `;

  svgWrap.querySelectorAll('.topo-node[data-device-id]').forEach((node) => {
    const activate = () => {
      state.selectedDeviceId = node.dataset.deviceId;
      renderTopologyStage();
      renderDeviceInspector();
      renderDeviceCards();
    };
    node.addEventListener('click', activate);
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });
}

function renderDeviceInspector() {
  const dev = NETWORK_DEVICES[state.selectedDeviceId] || NETWORK_DEVICES.onu;
  const el = document.getElementById('device-inspector');
  el.innerHTML = `
    <div class="inspector-header">
      <div class="inspector-name-group">
        <h4 class="inspector-name">${escapeHtml(dev.name)}</h4>
        <span class="inspector-en">${escapeHtml(dev.en)}</span>
      </div>
      <span class="inspector-analogy">${escapeHtml(dev.metaphor)}</span>
    </div>
    <div class="inspector-grid">
      <div class="inspector-cell">
        <p class="inspector-cell-label">主な役割・扱う信号</p>
        <p class="inspector-cell-val">${escapeHtml(dev.summary)}<br /><small style="color:var(--ink-muted)">変換：${escapeHtml(dev.signal)}</small></p>
      </div>
      <div class="inspector-cell">
        <p class="inspector-cell-label">見た目の見分け方</p>
        <p class="inspector-cell-val">${escapeHtml(dev.lookClue)}</p>
      </div>
      <div class="inspector-cell">
        <p class="inspector-cell-label">複数台・Wi-Fi・入手元</p>
        <p class="inspector-cell-val">
          複数台：${escapeHtml(dev.multiDevice)}<br />
          Wi-Fi：${escapeHtml(dev.wifi)}<br />
          入手：${escapeHtml(dev.source)}
        </p>
      </div>
      <div class="inspector-cell">
        <p class="inspector-cell-label">よくある落とし穴</p>
        <p class="inspector-cell-val">${escapeHtml(dev.pitfall)}</p>
      </div>
    </div>
  `;
}

function renderDeviceCards() {
  const grid = document.getElementById('network-device-cards');
  grid.innerHTML = NETWORK_DEVICE_ORDER.map((id) => {
    const dev = NETWORK_DEVICES[id];
    const isHi = id === state.selectedDeviceId;
    return `
      <article class="device-card ${isHi ? 'is-highlighted' : ''}" data-select-device="${dev.id}" tabindex="0" role="button" aria-label="${escapeHtml(dev.name)}を選択">
        <div class="device-card-top">
          <h3>${escapeHtml(dev.shortName)}</h3>
          <span class="device-role-tag ${dev.tagClass}">${escapeHtml(dev.roleTag)}</span>
        </div>
        <p class="device-card-metaphor">${escapeHtml(dev.metaphor)}</p>
        <p class="device-card-desc">${escapeHtml(dev.summary)}</p>
        <div class="device-card-meta">
          <span>複数台：${escapeHtml(dev.multiDevice.split('（')[0])}</span>
          <span>Wi-Fi：${escapeHtml(dev.wifi.split('（')[0])}</span>
        </div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-select-device]').forEach((card) => {
    const select = () => {
      const id = card.dataset.selectDevice;
      state.selectedDeviceId = id;
      // Switch to a topology pattern that contains this device if current doesn't
      const currentPattern = TOPOLOGY_PATTERNS.find((p) => p.id === state.patternId);
      const hasInCurrent = currentPattern?.nodes.some((n) => n.deviceId === id);
      if (!hasInCurrent) {
        const matchPattern = TOPOLOGY_PATTERNS.find((p) => p.nodes.some((n) => n.deviceId === id));
        if (matchPattern) state.patternId = matchPattern.id;
      }
      renderTopologySection();
    };
    card.addEventListener('click', select);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select();
      }
    });
  });
}

function renderTopologySection() {
  renderTopologyTabs();
  renderTopologyStage();
  renderDeviceInspector();
  renderDeviceCards();
}

function renderNetworkMatrix() {
  const tbody = document.getElementById('network-matrix-tbody');
  tbody.innerHTML = NETWORK_MATRIX_ROWS.map(
    (row) => `
      <tr>
        <th scope="row">${escapeHtml(row.name)}</th>
        <td>${escapeHtml(row.role)}</td>
        <td>${escapeHtml(row.line)}</td>
        <td><span class="${row.multi.cls}">${row.multi.mark}</span> ${escapeHtml(row.multi.note)}</td>
        <td><span class="${row.wifi.cls}">${row.wifi.mark}</span> ${escapeHtml(row.wifi.note)}</td>
        <td><span class="${row.phone.cls}">${row.phone.mark}</span> ${escapeHtml(row.phone.note)}</td>
        <td>${escapeHtml(row.get)}</td>
      </tr>
    `
  ).join('');
}

function renderPitfalls() {
  const wrap = document.getElementById('network-pitfalls');
  wrap.innerHTML = NETWORK_PITFALLS.map(
    (p) => `
      <article class="pitfall-card">
        <p class="pitfall-kicker">${escapeHtml(p.kicker)}</p>
        <h4>${escapeHtml(p.title)}</h4>
        <p>${escapeHtml(p.body)}</p>
      </article>
    `
  ).join('');
}

// Diagnostic Wizard
function renderDiagnostic() {
  const currentKey = state.diagHistory[state.diagHistory.length - 1];
  const node = DIAGNOSTIC_TREE[currentKey];
  const badge = document.getElementById('diag-step-badge');
  const content = document.getElementById('diag-content');

  if (node.result) {
    badge.textContent = '診断結果';
    content.innerHTML = `
      <div class="diag-result">
        <p class="diag-result-label">判定された機器</p>
        <h4 class="diag-result-title">${escapeHtml(node.title)}</h4>
        <p class="diag-result-desc">${escapeHtml(node.desc)}</p>
        <p class="diag-result-advice">${escapeHtml(node.advice)}</p>
      </div>
      <div class="diag-controls">
        <button type="button" class="btn-primary" id="diag-show-in-sim">上の接続図でこの機器を見る</button>
        <button type="button" class="btn-secondary" id="diag-back-btn">1つ戻る</button>
        <button type="button" class="btn-secondary" id="diag-reset-btn">最初からやり直す</button>
      </div>
    `;

    document.getElementById('diag-show-in-sim').addEventListener('click', () => {
      const devId = node.deviceId;
      state.selectedDeviceId = devId;
      const pat = TOPOLOGY_PATTERNS.find((p) => p.nodes.some((n) => n.deviceId === devId));
      if (pat) state.patternId = pat.id;
      renderTopologySection();
      document.getElementById('network-guide').scrollIntoView({ behavior: 'smooth' });
    });
  } else {
    badge.textContent = node.step;
    content.innerHTML = `
      <p class="diag-question">${escapeHtml(node.question)}</p>
      <div class="diag-options">
        ${node.options
          .map(
            (opt, idx) => `
              <button type="button" class="diag-option-btn" data-diag-opt="${idx}">
                <span class="diag-option-main">${escapeHtml(opt.label)}</span>
                <span class="diag-option-sub">${escapeHtml(opt.sub)}</span>
              </button>
            `
          )
          .join('')}
      </div>
      ${
        state.diagHistory.length > 1
          ? `<div class="diag-controls">
               <button type="button" class="btn-secondary" id="diag-back-btn">1つ戻る</button>
               <button type="button" class="btn-secondary" id="diag-reset-btn">最初から</button>
             </div>`
          : ''
      }
    `;

    content.querySelectorAll('[data-diag-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opt = node.options[Number(btn.dataset.diagOpt)];
        if (opt?.next) {
          state.diagHistory.push(opt.next);
          renderDiagnostic();
        }
      });
    });
  }

  const backBtn = document.getElementById('diag-back-btn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (state.diagHistory.length > 1) {
        state.diagHistory.pop();
        renderDiagnostic();
      }
    });
  }

  const resetBtn = document.getElementById('diag-reset-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.diagHistory = ['start'];
      renderDiagnostic();
    });
  }
}

// ============================================================================
// 2. Full 25-Topic Catalog: Categories, Search, Grid
// ============================================================================
function getFilteredTopics() {
  const q = state.searchQuery.trim().toLowerCase();
  return ALL_TOPICS.filter((topic) => {
    const matchCat = state.activeCategory === 'all' || topic.category === state.activeCategory;
    if (!matchCat) return false;
    if (!q) return true;
    const haystack = [
      topic.title,
      topic.categoryLabel,
      topic.hook,
      topic.tldr,
      topic.keywords,
      ...(topic.terms || []),
    ]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((part) => haystack.includes(part));
  });
}

function renderCategoryTabs() {
  const container = document.getElementById('category-tabs');
  container.innerHTML = CATEGORIES.map((cat) => {
    const count =
      cat.id === 'all'
        ? ALL_TOPICS.length
        : ALL_TOPICS.filter((t) => t.category === cat.id).length;
    const active = cat.id === state.activeCategory;
    return `
      <button type="button"
              class="cat-tab ${active ? 'is-active' : ''}"
              role="tab"
              aria-selected="${active}"
              data-cat-id="${cat.id}">
        <span>${escapeHtml(cat.label)}</span>
        <span class="cat-count">${count}</span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.catId;
      renderCategoryTabs();
      renderTopicsGrid();
    });
  });
}

function renderTopicsGrid() {
  const list = getFilteredTopics();
  const grid = document.getElementById('topics-grid');
  const countEl = document.getElementById('catalog-result-count');
  const clearBtn = document.getElementById('clear-search-btn');

  clearBtn.classList.toggle('is-visible', state.searchQuery.trim().length > 0);
  countEl.textContent =
    state.searchQuery.trim() || state.activeCategory !== 'all'
      ? `${list.length} 件ヒット（全${ALL_TOPICS.length}テーマ中）`
      : `全 ${ALL_TOPICS.length} テーマを表示中`;

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <p style="margin:0 0 10px;font-weight:700;">「${escapeHtml(state.searchQuery)}」に一致するテーマが見つかりませんでした。</p>
        <p style="margin:0 0 16px;font-size:13.5px;">別のキーワード（例：ルーター、USB、控除、ウイルス、コーヒー）またはカテゴリ「すべて」でお試しください。</p>
        <button type="button" class="btn-secondary" id="reset-catalog-filter">絞り込みをリセット</button>
      </div>
    `;
    document.getElementById('reset-catalog-filter').addEventListener('click', () => {
      state.activeCategory = 'all';
      syncSearchInputs('');
      renderCategoryTabs();
      renderTopicsGrid();
    });
    return;
  }

  grid.innerHTML = list
    .map(
      (t) => `
        <button type="button" class="topic-card" data-open-topic="${t.id}">
          <div class="topic-card-meta">
            <span class="topic-cat-badge" data-cat="${t.category}">${escapeHtml(t.categoryLabel)}</span>
            <span class="topic-index-num">#${escapeHtml(t.num)}</span>
          </div>
          <h3>${escapeHtml(t.title)}</h3>
          <div class="topic-terms">
            ${t.terms.map((term) => `<span class="term-pill">${escapeHtml(term)}</span>`).join('')}
          </div>
          <p class="topic-hook">${escapeHtml(t.hook)}</p>
          <div class="topic-card-cta">
            <span>図解と比較表を見る</span>
            <span aria-hidden="true">→</span>
          </div>
        </button>
      `
    )
    .join('');

  grid.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => openTopicReader(btn.dataset.openTopic));
  });
}

function syncSearchInputs(value) {
  state.searchQuery = value;
  const headerIn = document.getElementById('header-search-input');
  const catalogIn = document.getElementById('catalog-search-input');
  if (headerIn && headerIn.value !== value) headerIn.value = value;
  if (catalogIn && catalogIn.value !== value) catalogIn.value = value;
}

// ============================================================================
// 3. Topic Detail Reader Modal (with URL Hash Deep-Linking)
// ============================================================================
function openTopicReader(topicId, pushHash = true) {
  const topic = getTopicById(topicId);
  if (!topic) return;

  state.activeTopicId = topic.id;
  if (pushHash) {
    history.replaceState(null, '', `#topic=${encodeURIComponent(topic.id)}`);
  }

  const backdrop = document.getElementById('reader-backdrop');
  const breadcrumb = document.getElementById('reader-breadcrumb');
  const body = document.getElementById('reader-body');
  const footerNav = document.getElementById('reader-footer-nav');

  breadcrumb.innerHTML = `
    <span class="topic-cat-badge" data-cat="${topic.category}">${escapeHtml(topic.categoryLabel)}</span>
    <span>テーマ #${escapeHtml(topic.num)} / ${ALL_TOPICS.length}</span>
  `;

  const diagramHtml = topic.diagram
    ? `
      <div class="reader-diagram-card">
        <p class="reader-diagram-caption">
          <span>図解：${escapeHtml(topic.diagram.caption)}</span>
        </p>
        <div class="diagram-scroll">
          ${renderTopicDiagramSVG(topic.diagram)}
        </div>
      </div>
    `
    : '';

  const itemsHtml = topic.items
    .map(
      (item) => `
        <div class="reader-item-card">
          <div class="reader-item-top">
            <h4 class="reader-item-name">${escapeHtml(item.name)}</h4>
            <span class="reader-item-badge">${escapeHtml(item.badge)}</span>
          </div>
          <p class="reader-item-analogy">${escapeHtml(item.analogy)}</p>
          <p class="reader-item-desc">${escapeHtml(item.desc)}</p>
          <p class="reader-item-example">${escapeHtml(item.example)}</p>
        </div>
      `
    )
    .join('');

  const tableHtml = topic.table
    ? `
      <h3 class="reader-section-h">比較表で整理</h3>
      <div class="table-scroll">
        <table class="compare-table" style="min-width:560px;">
          <thead>
            <tr>${topic.table.headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${topic.table.rows
              .map(
                (r) =>
                  `<tr>${r
                    .map((cell, idx) =>
                      idx === 0
                        ? `<th scope="row">${escapeHtml(cell)}</th>`
                        : `<td>${escapeHtml(cell)}</td>`
                    )
                    .join('')}</tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `
    : '';

  body.innerHTML = `
    <h2 class="reader-title" id="reader-title">${escapeHtml(topic.title)}</h2>
    <div class="reader-tldr">
      <p class="reader-tldr-label">ひと目でわかる結論</p>
      <p>${escapeHtml(topic.tldr)}</p>
    </div>
    ${diagramHtml}
    <h3 class="reader-section-h">それぞれの役割とたとえ話</h3>
    <div class="reader-items-grid">${itemsHtml}</div>
    ${tableHtml}
    <div class="reader-callouts">
      <div class="callout-tip">
        <p class="callout-title">使い分け・見分けのポイント</p>
        <ul>${topic.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      </div>
      <div class="callout-myth">
        <p class="callout-title">よくある勘違い</p>
        <ul>${topic.myths.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>
      </div>
    </div>
  `;

  const idx = ALL_TOPICS.findIndex((t) => t.id === topic.id);
  const prev = ALL_TOPICS[(idx - 1 + ALL_TOPICS.length) % ALL_TOPICS.length];
  const next = ALL_TOPICS[(idx + 1) % ALL_TOPICS.length];

  footerNav.innerHTML = `
    <button type="button" class="reader-nav-btn" data-nav-topic="${prev.id}">← #${escapeHtml(prev.num)} ${escapeHtml(prev.title)}</button>
    <button type="button" class="reader-nav-btn" data-nav-topic="${next.id}">#${escapeHtml(next.num)} ${escapeHtml(next.title)} →</button>
  `;

  footerNav.querySelectorAll('[data-nav-topic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openTopicReader(btn.dataset.navTopic);
      backdrop.scrollTop = 0;
    });
  });

  backdrop.classList.add('is-open');
  backdrop.setAttribute('aria-hidden', 'false');
  backdrop.scrollTop = 0;
  document.body.classList.add('modal-open');
  document.getElementById('reader-close-btn').focus();
}

function closeTopicReader(clearHash = true) {
  const backdrop = document.getElementById('reader-backdrop');
  if (!backdrop.classList.contains('is-open')) return;
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  state.activeTopicId = null;
  if (clearHash && location.hash.startsWith('#topic=')) {
    history.replaceState(null, '', location.pathname + location.search);
  }
}

// ============================================================================
// 4. Interactive Knowledge Quiz Engine
// ============================================================================
function buildQuizPool(mode) {
  let pool = [];
  if (mode === 'network') {
    pool = QUIZ_QUESTIONS.filter((q) => q.category === 'network');
  } else if (mode === 'tech') {
    pool = QUIZ_QUESTIONS.filter((q) => q.category === 'pc' || q.category === 'web');
  } else if (mode === 'life') {
    pool = QUIZ_QUESTIONS.filter(
      (q) => q.category === 'money' || q.category === 'science' || q.category === 'life'
    );
  } else {
    // 'all': start with key network questions + mix of others (10 questions)
    const shuffled = [...QUIZ_QUESTIONS].sort(() => Math.random() - 0.5);
    pool = shuffled.slice(0, 10);
  }
  return pool;
}

function startQuiz(mode = state.quizMode) {
  state.quizMode = mode;
  state.quizPool = buildQuizPool(mode);
  state.quizIndex = 0;
  state.quizAnswered = false;
  state.quizScore = 0;
  state.quizMistakes = [];

  document.querySelectorAll('.quiz-mode-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.quizMode === mode);
  });

  renderQuizQuestion();
}

function renderQuizQuestion() {
  const body = document.getElementById('quiz-body');
  const progressText = document.getElementById('quiz-progress-text');
  const progressFill = document.getElementById('quiz-progress-fill');
  const total = state.quizPool.length;

  if (state.quizIndex >= total) {
    progressText.textContent = `完了（${state.quizScore} / ${total} 問正解）`;
    progressFill.style.width = '100%';
    const pct = Math.round((state.quizScore / total) * 100);
    const comment =
      pct === 100
        ? '全問正解！違いマスターです。'
        : pct >= 70
        ? 'よく整理できています！間違えたテーマだけ図解で復習してみましょう。'
        : '紛らわしいポイントが見えてきました。気になるテーマを図鑑で振り返りましょう。';

    const reviewHtml =
      state.quizMistakes.length > 0
        ? `
          <div class="quiz-review-list">
            <p style="font-size:13px;font-weight:700;color:var(--ink-muted);margin:0 0 4px;">間違えた問題の復習テーマ：</p>
            ${state.quizMistakes
              .map((m) => {
                const topic = getTopicById(m.topicId);
                return `
                  <div class="quiz-review-item">
                    <span>${escapeHtml(topic ? topic.title : m.categoryLabel)}</span>
                    <button type="button" class="btn-secondary" data-review-topic="${m.topicId}">図解を見る</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        : '';

    body.innerHTML = `
      <div class="quiz-summary">
        <p style="font-size:13px;font-weight:700;color:var(--ink-muted);margin:0;">クイズ結果</p>
        <div class="quiz-score-big">${state.quizScore} / ${total}</div>
        <p style="margin:0 0 16px;color:var(--ink-secondary);">${escapeHtml(comment)}</p>
        ${reviewHtml}
        <button type="button" class="btn-primary" id="quiz-retry-btn">もう一度挑戦する</button>
      </div>
    `;

    document.getElementById('quiz-retry-btn').addEventListener('click', () => startQuiz(state.quizMode));
    body.querySelectorAll('[data-review-topic]').forEach((btn) => {
      btn.addEventListener('click', () => openTopicReader(btn.dataset.reviewTopic));
    });
    return;
  }

  const q = state.quizPool[state.quizIndex];
  progressText.textContent = `第 ${state.quizIndex + 1} 問 / ${total} 問（正解数：${state.quizScore}）`;
  progressFill.style.width = `${Math.round(((state.quizIndex + 1) / total) * 100)}%`;

  const letters = ['A', 'B', 'C', 'D'];
  body.innerHTML = `
    <span class="quiz-category-tag">${escapeHtml(q.categoryLabel)}</span>
    <h3 class="quiz-question-text">${escapeHtml(q.question)}</h3>
    <div class="quiz-choices">
      ${q.choices
        .map(
          (ch, idx) => `
            <button type="button" class="quiz-choice-btn" data-choice-idx="${idx}">
              <span class="quiz-choice-letter">${letters[idx]}</span>
              <span>${escapeHtml(ch)}</span>
            </button>
          `
        )
        .join('')}
    </div>
    <div id="quiz-feedback-slot"></div>
  `;

  body.querySelectorAll('[data-choice-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.quizAnswered) return;
      state.quizAnswered = true;
      const chosen = Number(btn.dataset.choiceIdx);
      const isCorrect = chosen === q.answer;
      if (isCorrect) {
        state.quizScore += 1;
      } else {
        state.quizMistakes.push(q);
      }

      body.querySelectorAll('[data-choice-idx]').forEach((b) => {
        const idx = Number(b.dataset.choiceIdx);
        b.disabled = true;
        if (idx === q.answer) b.classList.add('is-correct');
        else if (idx === chosen) b.classList.add('is-wrong');
      });

      const slot = document.getElementById('quiz-feedback-slot');
      slot.innerHTML = `
        <div class="quiz-feedback">
          <p class="quiz-feedback-head ${isCorrect ? 'ok' : 'ng'}">
            ${isCorrect ? '○ 正解！' : `× 惜しい！ 正解は「${escapeHtml(q.choices[q.answer])}」`}
          </p>
          <p class="quiz-feedback-body">${escapeHtml(q.explanation)}</p>
          <div class="quiz-feedback-actions">
            <button type="button" class="btn-secondary" id="quiz-open-topic-btn">このテーマの図解を開く</button>
            <button type="button" class="btn-primary" id="quiz-next-btn">
              ${state.quizIndex + 1 < total ? '次の問題へ →' : '結果を見る →'}
            </button>
          </div>
        </div>
      `;

      document.getElementById('quiz-open-topic-btn').addEventListener('click', () => {
        openTopicReader(q.topicId);
      });
      document.getElementById('quiz-next-btn').addEventListener('click', () => {
        state.quizIndex += 1;
        state.quizAnswered = false;
        renderQuizQuestion();
      });
    });
  });
}

// ============================================================================
// 5. Global Event Bindings & Bootstrap
// ============================================================================
function initEvents() {
  // Hero quick chips
  document.querySelectorAll('.quick-chip[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => openTopicReader(btn.dataset.openTopic));
  });
  document.querySelectorAll('.quick-chip[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.querySelector(btn.dataset.jump);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // Synced live search (header & catalog inline)
  const headerSearch = document.getElementById('header-search-input');
  const catalogSearch = document.getElementById('catalog-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');

  const handleSearchInput = (val, shouldScroll = false) => {
    syncSearchInputs(val);
    if (val.trim()) {
      state.activeCategory = 'all';
      renderCategoryTabs();
    }
    renderTopicsGrid();
    if (shouldScroll && val.trim().length === 1) {
      document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
    }
  };

  headerSearch.addEventListener('input', (e) => handleSearchInput(e.target.value, false));
  headerSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
    }
  });
  catalogSearch.addEventListener('input', (e) => handleSearchInput(e.target.value, false));
  clearSearchBtn.addEventListener('click', () => {
    syncSearchInputs('');
    renderTopicsGrid();
    catalogSearch.focus();
  });

  // Keyboard shortcuts: '/' for search, 'Escape' to close reader
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeTopicReader();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !state.activeTopicId) {
      e.preventDefault();
      headerSearch.focus();
    }
  });

  // Reader modal close & copy share link
  const backdrop = document.getElementById('reader-backdrop');
  document.getElementById('reader-close-btn').addEventListener('click', () => closeTopicReader());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeTopicReader();
  });

  const copyBtn = document.getElementById('reader-copy-link');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyBtn.textContent = 'コピーしました！';
      setTimeout(() => {
        copyBtn.textContent = 'リンクをコピー';
      }, 1800);
    } catch {
      copyBtn.textContent = 'URLバーからコピーしてください';
      setTimeout(() => {
        copyBtn.textContent = 'リンクをコピー';
      }, 2000);
    }
  });

  // Quiz mode buttons
  document.querySelectorAll('.quiz-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => startQuiz(btn.dataset.quizMode));
  });

  // Hash deep link listener
  window.addEventListener('hashchange', handleHashRoute);
}

function handleHashRoute() {
  if (location.hash.startsWith('#topic=')) {
    const id = decodeURIComponent(location.hash.slice('#topic='.length));
    if (getTopicById(id)) {
      openTopicReader(id, false);
    }
  } else if (state.activeTopicId) {
    closeTopicReader(false);
  }
}

function bootstrap() {
  document.getElementById('stat-topic-count').textContent = String(ALL_TOPICS.length);
  document.getElementById('stat-quiz-count').textContent = String(QUIZ_QUESTIONS.length);

  renderTopologySection();
  renderNetworkMatrix();
  renderPitfalls();
  renderDiagnostic();
  renderCategoryTabs();
  renderTopicsGrid();
  startQuiz('all');
  initEvents();
  handleHashRoute();
}

bootstrap();
