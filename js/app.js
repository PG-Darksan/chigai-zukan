// ============================================================================
// 違い図鑑 — メインアプリケーションロジック
// ============================================================================

import {
  NETWORK_DEVICES,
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
  activeView: 'catalog',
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
// Top-Level View Switching (catalog / network / quiz)
// ============================================================================
function switchView(viewName, updateHash = true) {
  const valid = ['catalog', 'network', 'quiz'];
  const next = valid.includes(viewName) ? viewName : 'catalog';
  state.activeView = next;

  document.querySelectorAll('.view-tab').forEach((tab) => {
    const active = tab.dataset.view === next;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  document.querySelectorAll('.view-panel').forEach((panel) => {
    const active = panel.id === `view-${next}`;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });

  if (updateHash && !state.activeTopicId) {
    const nextHash = next === 'catalog' ? '' : `#${next}`;
    history.replaceState(null, '', nextHash || location.pathname + location.search);
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ============================================================================
// 1. Network Devices View (Simulator + 2-Col Inspector + Compact Table + Diag)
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
  summaryEl.textContent = `${pattern.summary}（図中の箱をクリックすると下に詳細が出ます）`;

  svgWrap.querySelectorAll('.topo-node[data-device-id]').forEach((node) => {
    const activate = () => {
      state.selectedDeviceId = node.dataset.deviceId;
      renderTopologyStage();
      renderDeviceInspector();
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
    <div class="inspector-top">
      <h4 class="inspector-name">${escapeHtml(dev.name)}</h4>
      <span class="inspector-metaphor">${escapeHtml(dev.metaphor)}</span>
    </div>
    <div class="inspector-cols">
      <div class="inspector-col">
        <strong>役割・スペック</strong>
        ${escapeHtml(dev.summary)}<br />
        信号：${escapeHtml(dev.signal)} ／ 複数台：${escapeHtml(dev.multiDevice)} ／ Wi-Fi：${escapeHtml(dev.wifi)}
      </div>
      <div class="inspector-col">
        <strong>見た目の見分け方・注意点</strong>
        ${escapeHtml(dev.lookClue)}<br />
        注意：${escapeHtml(dev.pitfall)}
      </div>
    </div>
  `;
}

function renderTopologySection() {
  renderTopologyTabs();
  renderTopologyStage();
  renderDeviceInspector();
}

function renderNetworkMatrix() {
  const tbody = document.getElementById('network-matrix-tbody');
  tbody.innerHTML = NETWORK_MATRIX_ROWS.map(
    (row) => `
      <tr>
        <th scope="row">${escapeHtml(row.name)}</th>
        <td>${escapeHtml(row.role)}</td>
        <td>${escapeHtml(row.line)}</td>
        <td>複数台：${row.multi.mark}（${escapeHtml(row.multi.note)}）<br />Wi-Fi：${row.wifi.mark}（${escapeHtml(row.wifi.note)}）</td>
        <td>${escapeHtml(row.get)}</td>
      </tr>
    `
  ).join('');
}

function renderPitfalls() {
  const wrap = document.getElementById('network-pitfalls');
  wrap.innerHTML = NETWORK_PITFALLS.map(
    (p) => `
      <div class="pitfall-row">
        <h4>${escapeHtml(p.title)}</h4>
        <p>${escapeHtml(p.body)}</p>
      </div>
    `
  ).join('');
}

function renderDiagnostic() {
  const currentKey = state.diagHistory[state.diagHistory.length - 1];
  const node = DIAGNOSTIC_TREE[currentKey];
  const badge = document.getElementById('diag-step-badge');
  const content = document.getElementById('diag-content');

  if (node.result) {
    badge.textContent = '診断結果';
    content.innerHTML = `
      <div class="diag-result">
        <h4 class="diag-result-title">${escapeHtml(node.title)}</h4>
        <p class="diag-result-desc">${escapeHtml(node.desc)}</p>
        <p class="diag-result-advice">${escapeHtml(node.advice)}</p>
      </div>
      <div class="diag-controls">
        <button type="button" class="btn-primary" id="diag-show-in-sim">上の接続図で確認する</button>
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
// 2. Clean 25-Topic Catalog View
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
    const active = cat.id === state.activeCategory;
    return `
      <button type="button"
              class="cat-tab ${active ? 'is-active' : ''}"
              role="tab"
              aria-selected="${active}"
              data-cat-id="${cat.id}">
        ${escapeHtml(cat.label)}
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
  const featured = document.getElementById('featured-banner');
  const isFiltering = state.searchQuery.trim().length > 0 || state.activeCategory !== 'all';

  featured.hidden = isFiltering;
  clearBtn.classList.toggle('is-visible', state.searchQuery.trim().length > 0);
  countEl.textContent = isFiltering ? `${list.length} 件` : `全${ALL_TOPICS.length}テーマ`;

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <p style="margin:0 0 12px;">「${escapeHtml(state.searchQuery)}」に一致するテーマが見つかりませんでした。</p>
        <button type="button" class="btn-secondary" id="reset-catalog-filter">絞り込みをリセット</button>
      </div>
    `;
    document.getElementById('reset-catalog-filter').addEventListener('click', () => {
      state.activeCategory = 'all';
      state.searchQuery = '';
      document.getElementById('main-search-input').value = '';
      renderCategoryTabs();
      renderTopicsGrid();
    });
    return;
  }

  grid.innerHTML = list
    .map(
      (t) => `
        <button type="button" class="topic-card" data-open-topic="${t.id}">
          <span class="topic-cat">${escapeHtml(t.categoryLabel)}</span>
          <h3>${escapeHtml(t.title)}</h3>
          <p class="topic-hook">${escapeHtml(t.hook)}</p>
        </button>
      `
    )
    .join('');

  grid.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => openTopicReader(btn.dataset.openTopic));
  });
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

  breadcrumb.textContent = `${topic.categoryLabel}　／　${topic.num} / ${ALL_TOPICS.length}`;

  const networkJump =
    topic.id === 'modem-onu-router'
      ? `<p style="margin:10px 0 0;"><button type="button" class="btn-secondary" id="modal-to-network-sim">接続図シミュレーター・見分け診断を開く →</button></p>`
      : '';

  const diagramHtml = topic.diagram
    ? `
      <div class="reader-diagram-card">
        <p class="reader-diagram-caption">${escapeHtml(topic.diagram.caption)}</p>
        <div class="diagram-scroll">${renderTopicDiagramSVG(topic.diagram)}</div>
      </div>
    `
    : '';

  const itemsHtml = topic.items
    .map(
      (item) => `
        <div class="reader-item-card">
          <h4 class="reader-item-name">${escapeHtml(item.name)}</h4>
          <p class="reader-item-analogy">${escapeHtml(item.analogy)}</p>
          <p class="reader-item-desc">${escapeHtml(item.desc)}</p>
          <p class="reader-item-example">${escapeHtml(item.example)}</p>
        </div>
      `
    )
    .join('');

  const tableHtml = topic.table
    ? `
      <h3 class="reader-section-h">比較表</h3>
      <div class="table-scroll">
        <table class="compare-table" style="min-width:540px;">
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
      ${escapeHtml(topic.tldr)}
      ${networkJump}
    </div>
    ${diagramHtml}
    <h3 class="reader-section-h">それぞれの違い</h3>
    <div class="reader-items-grid">${itemsHtml}</div>
    ${tableHtml}
    <div class="reader-callouts">
      <div class="callout-tip">
        <p class="callout-title">見分け・使い分けのポイント</p>
        <ul>${topic.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      </div>
      <div class="callout-myth">
        <p class="callout-title">よくある勘違い</p>
        <ul>${topic.myths.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>
      </div>
    </div>
  `;

  const simBtn = document.getElementById('modal-to-network-sim');
  if (simBtn) {
    simBtn.addEventListener('click', () => {
      closeTopicReader(false);
      switchView('network');
    });
  }

  const idx = ALL_TOPICS.findIndex((t) => t.id === topic.id);
  const prev = ALL_TOPICS[(idx - 1 + ALL_TOPICS.length) % ALL_TOPICS.length];
  const next = ALL_TOPICS[(idx + 1) % ALL_TOPICS.length];

  footerNav.innerHTML = `
    <button type="button" class="reader-nav-btn" data-nav-topic="${prev.id}">← ${escapeHtml(prev.title)}</button>
    <button type="button" class="reader-nav-btn" data-nav-topic="${next.id}">${escapeHtml(next.title)} →</button>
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

function closeTopicReader(restoreViewHash = true) {
  const backdrop = document.getElementById('reader-backdrop');
  if (!backdrop.classList.contains('is-open')) return;
  backdrop.classList.remove('is-open');
  backdrop.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  state.activeTopicId = null;
  if (restoreViewHash && location.hash.startsWith('#topic=')) {
    const nextHash = state.activeView === 'catalog' ? '' : `#${state.activeView}`;
    history.replaceState(null, '', nextHash || location.pathname + location.search);
  }
}

// ============================================================================
// 4. Quiz Engine
// ============================================================================
function buildQuizPool(mode) {
  if (mode === 'network') {
    return QUIZ_QUESTIONS.filter((q) => q.category === 'network');
  }
  if (mode === 'tech') {
    return QUIZ_QUESTIONS.filter((q) => q.category === 'pc' || q.category === 'web');
  }
  if (mode === 'life') {
    return QUIZ_QUESTIONS.filter(
      (q) => q.category === 'money' || q.category === 'science' || q.category === 'life'
    );
  }
  return [...QUIZ_QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 10);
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
    progressText.textContent = `${state.quizScore} / ${total} 正解`;
    progressFill.style.width = '100%';
    const pct = Math.round((state.quizScore / total) * 100);
    const comment =
      pct === 100
        ? '全問正解です。紛らわしい違いをしっかり整理できています。'
        : pct >= 70
        ? 'よく理解できています。間違えたテーマだけ図解で振り返ってみましょう。'
        : '迷いやすいポイントが見つかりました。下のテーマから図解を確認してみましょう。';

    const reviewHtml =
      state.quizMistakes.length > 0
        ? `
          <div class="quiz-review-list">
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
  progressText.textContent = `${state.quizIndex + 1} / ${total}`;
  progressFill.style.width = `${Math.round(((state.quizIndex + 1) / total) * 100)}%`;

  const letters = ['A', 'B', 'C', 'D'];
  body.innerHTML = `
    <span class="quiz-cat-label">${escapeHtml(q.categoryLabel)}</span>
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
      if (isCorrect) state.quizScore += 1;
      else state.quizMistakes.push(q);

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
            ${isCorrect ? '○ 正解' : `× 不正解（正解：${escapeHtml(q.choices[q.answer])}）`}
          </p>
          <p class="quiz-feedback-body">${escapeHtml(q.explanation)}</p>
          <div class="quiz-feedback-actions">
            <button type="button" class="btn-secondary" id="quiz-open-topic-btn">このテーマの図解を見る</button>
            <button type="button" class="btn-primary" id="quiz-next-btn">
              ${state.quizIndex + 1 < total ? '次の問題へ →' : '結果を見る →'}
            </button>
          </div>
        </div>
      `;

      document.getElementById('quiz-open-topic-btn').addEventListener('click', () => openTopicReader(q.topicId));
      document.getElementById('quiz-next-btn').addEventListener('click', () => {
        state.quizIndex += 1;
        state.quizAnswered = false;
        renderQuizQuestion();
      });
    });
  });
}

// ============================================================================
// 5. Event Bindings & Hash Routing
// ============================================================================
function initEvents() {
  document.querySelectorAll('.view-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  document.querySelectorAll('[data-switch-view]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchView(el.dataset.switchView);
    });
  });

  document.getElementById('open-network-feature-btn').addEventListener('click', () => {
    switchView('network');
  });

  const searchInput = document.getElementById('main-search-input');
  const clearBtn = document.getElementById('clear-search-btn');

  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    if (state.searchQuery.trim()) {
      state.activeCategory = 'all';
      renderCategoryTabs();
    }
    renderTopicsGrid();
  });

  clearBtn.addEventListener('click', () => {
    state.searchQuery = '';
    searchInput.value = '';
    renderTopicsGrid();
    searchInput.focus();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeTopicReader();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !state.activeTopicId) {
      e.preventDefault();
      if (state.activeView !== 'catalog') switchView('catalog');
      searchInput.focus();
    }
  });

  const backdrop = document.getElementById('reader-backdrop');
  document.getElementById('reader-close-btn').addEventListener('click', () => closeTopicReader());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeTopicReader();
  });

  const copyBtn = document.getElementById('reader-copy-link');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyBtn.textContent = 'コピーしました';
      setTimeout(() => {
        copyBtn.textContent = 'リンクをコピー';
      }, 1800);
    } catch {
      copyBtn.textContent = 'URLバーからコピー';
      setTimeout(() => {
        copyBtn.textContent = 'リンクをコピー';
      }, 2000);
    }
  });

  document.querySelectorAll('.quiz-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => startQuiz(btn.dataset.quizMode));
  });

  window.addEventListener('hashchange', handleHashRoute);
}

function handleHashRoute() {
  const h = location.hash;
  if (h.startsWith('#topic=')) {
    const id = decodeURIComponent(h.slice('#topic='.length));
    if (getTopicById(id)) openTopicReader(id, false);
    return;
  }
  if (state.activeTopicId) closeTopicReader(false);
  if (h === '#network' || h === '#network-guide' || h === '#diagnostic') {
    switchView('network', false);
  } else if (h === '#quiz') {
    switchView('quiz', false);
  } else {
    switchView('catalog', false);
  }
}

function bootstrap() {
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
