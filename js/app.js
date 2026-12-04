// ============================================================================
// 違い図鑑 — メインアプリケーションロジック
// ============================================================================

import { CATEGORIES, ALL_TOPICS, getTopicById } from './data-topics.js';
import { QUIZ_QUESTIONS } from './data-quiz.js';
import { renderTopicDiagramSVG } from './diagrams.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// タイトルを用語ごとのかたまりにし、語の途中で改行されないようにする
function titleHtml(title) {
  return title
    .split(/(?<=[・／])/)
    .map((part) => `<span>${escapeHtml(part)}</span>`)
    .join('');
}

function shuffled(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const state = {
  activeView: 'catalog',
  activeCategory: 'all',
  searchQuery: '',
  activeTopicId: null,
  quizCategory: 'all',
  quizCount: '10',
  quizPool: [],
  quizIndex: 0,
  quizAnswered: false,
  quizScore: 0,
  quizMistakes: [],
};

// ============================================================================
// View Switching (catalog / quiz)
// ============================================================================
function switchView(viewName, updateHash = true) {
  const next = viewName === 'quiz' ? 'quiz' : 'catalog';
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
// Category chips (catalog と quiz で共用)
// ============================================================================
function renderCategoryChips(containerId, activeId, onSelect) {
  const container = document.getElementById(containerId);
  container.innerHTML = CATEGORIES.map((cat) => {
    const active = cat.id === activeId;
    return `<button type="button" class="cat-tab ${active ? 'is-active' : ''}" aria-pressed="${active}" data-cat-id="${cat.id}">${escapeHtml(cat.label)}</button>`;
  }).join('');

  container.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => onSelect(btn.dataset.catId));
  });
}

// ============================================================================
// Catalog: Search, Category Filter & Grid
// ============================================================================
function searchText(topic) {
  const tableText = topic.table ? [...topic.table.headers, ...topic.table.rows.flat()] : [];
  return [topic.title, topic.categoryLabel, topic.point, topic.keywords, ...(topic.terms || []), ...tableText]
    .join(' ')
    .toLowerCase();
}

function getFilteredTopics() {
  const parts = state.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return ALL_TOPICS.filter((topic) => {
    if (state.activeCategory !== 'all' && topic.category !== state.activeCategory) return false;
    if (parts.length === 0) return true;
    const haystack = searchText(topic);
    return parts.every((part) => haystack.includes(part));
  });
}

function renderCatalogCategories() {
  renderCategoryChips('category-tabs', state.activeCategory, (catId) => {
    state.activeCategory = catId;
    renderCatalogCategories();
    renderTopicsGrid();
  });
}

function renderTopicsGrid() {
  const list = getFilteredTopics();
  const grid = document.getElementById('topics-grid');
  const countEl = document.getElementById('catalog-result-count');
  const clearBtn = document.getElementById('clear-search-btn');
  const hasQuery = state.searchQuery.trim().length > 0;

  clearBtn.classList.toggle('is-visible', hasQuery);
  countEl.textContent = `${list.length}件`;

  if (list.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <p>「${escapeHtml(state.searchQuery)}」は見つかりませんでした。</p>
        <button type="button" class="btn-secondary" id="reset-catalog-filter">検索をリセット</button>
      </div>
    `;
    document.getElementById('reset-catalog-filter').addEventListener('click', () => {
      state.activeCategory = 'all';
      state.searchQuery = '';
      document.getElementById('main-search-input').value = '';
      renderCatalogCategories();
      renderTopicsGrid();
    });
    return;
  }

  grid.innerHTML = list
    .map(
      (t) => `
        <button type="button" class="topic-card" data-cat="${t.category}" data-open-topic="${t.id}">
          <span class="topic-cat">${escapeHtml(t.categoryLabel)}</span>
          <h2 class="term-title">${titleHtml(t.title)}</h2>
          <p class="topic-point">${escapeHtml(t.point)}</p>
        </button>
      `
    )
    .join('');

  grid.querySelectorAll('[data-open-topic]').forEach((btn) => {
    btn.addEventListener('click', () => openTopicReader(btn.dataset.openTopic));
  });
}

// ============================================================================
// Topic Detail Reader Modal (URL Hash Deep-Linking)
// 構成：要点 → 図解 → 比較表 → ポイント／よくある誤解
// ============================================================================
function renderCompareTable(table) {
  // 4列以上の表は、スマホでは1行＝1カードに積み替える（CSS側で data-label を表示）
  const stack = table.headers.length >= 4 ? ' is-stack' : '';
  const head = table.headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join('');
  const body = table.rows
    .map((row) => {
      const cells = row
        .map((cell, idx) =>
          idx === 0
            ? `<th scope="row">${escapeHtml(cell)}</th>`
            : `<td data-label="${escapeHtml(table.headers[idx])}">${escapeHtml(cell)}</td>`
        )
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  return `
    <div class="table-scroll">
      <table class="compare-table${stack}">
        <thead><tr>${head}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
  `;
}

function openTopicReader(topicId, pushHash = true) {
  const topic = getTopicById(topicId);
  if (!topic) return;

  state.activeTopicId = topic.id;
  if (pushHash) {
    history.replaceState(null, '', `#topic=${encodeURIComponent(topic.id)}`);
  }

  const backdrop = document.getElementById('reader-backdrop');
  const body = document.getElementById('reader-body');
  const footerNav = document.getElementById('reader-footer-nav');

  document.getElementById('reader-breadcrumb').textContent = topic.categoryLabel;

  const diagramHtml = topic.diagram
    ? `
      <figure class="reader-figure">
        <figcaption>${escapeHtml(topic.diagram.caption)}</figcaption>
        <div class="diagram-scroll">${renderTopicDiagramSVG(topic.diagram)}</div>
      </figure>
    `
    : '';

  const [mythWrong, mythRight] = topic.myth;

  body.innerHTML = `
    <h2 class="reader-title term-title" id="reader-title">${titleHtml(topic.title)}</h2>
    <p class="reader-point">${escapeHtml(topic.point)}</p>
    ${diagramHtml}
    ${renderCompareTable(topic.table)}
    <dl class="reader-notes">
      <div class="note note-tip">
        <dt>ポイント</dt>
        <dd>${escapeHtml(topic.tip)}</dd>
      </div>
      <div class="note note-myth">
        <dt>よくある誤解</dt>
        <dd>
          <span class="myth-wrong">${escapeHtml(mythWrong)}</span>
          <span class="myth-right">${escapeHtml(mythRight)}</span>
        </dd>
      </div>
    </dl>
  `;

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
// Quiz Engine（分野と問題数を選び、問題・選択肢ともシャッフルして出題）
// ============================================================================
function buildQuizPool() {
  const candidates = QUIZ_QUESTIONS.filter((q) => {
    if (state.quizCategory === 'all') return true;
    return getTopicById(q.topicId)?.category === state.quizCategory;
  });
  const limit = state.quizCount === 'all' ? candidates.length : Number(state.quizCount);
  return shuffled(candidates)
    .slice(0, limit)
    .map((q) => ({ ...q, order: shuffled(q.choices.map((_, idx) => idx)) }));
}

function renderQuizControls() {
  renderCategoryChips('quiz-category-tabs', state.quizCategory, (catId) => {
    state.quizCategory = catId;
    startQuiz();
  });
  document.querySelectorAll('[data-quiz-count]').forEach((btn) => {
    const active = btn.dataset.quizCount === state.quizCount;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function startQuiz() {
  state.quizPool = buildQuizPool();
  state.quizIndex = 0;
  state.quizAnswered = false;
  state.quizScore = 0;
  state.quizMistakes = [];
  renderQuizControls();
  renderQuizQuestion();
}

function renderQuizSummary() {
  const body = document.getElementById('quiz-body');
  const total = state.quizPool.length;

  const reviewHtml =
    state.quizMistakes.length > 0
      ? `
        <h3 class="quiz-review-h">間違えた問題</h3>
        <ul class="quiz-review-list">
          ${state.quizMistakes
            .map(
              (m) => `
                <li class="quiz-review-item">
                  <div>
                    <p class="quiz-review-q">${escapeHtml(m.q)}</p>
                    <p class="quiz-review-a">${escapeHtml(m.choices[m.answer])}</p>
                  </div>
                  <button type="button" class="btn-secondary" data-review-topic="${m.topicId}">解説</button>
                </li>
              `
            )
            .join('')}
        </ul>
      `
      : '<p class="quiz-perfect">全問正解です。</p>';

  body.innerHTML = `
    <div class="quiz-summary">
      <p class="quiz-score-big">${state.quizScore}<span> / ${total} 問正解</span></p>
      ${reviewHtml}
      <button type="button" class="btn-primary" id="quiz-retry-btn">もう一度</button>
    </div>
  `;

  document.getElementById('quiz-retry-btn').addEventListener('click', () => startQuiz());
  body.querySelectorAll('[data-review-topic]').forEach((btn) => {
    btn.addEventListener('click', () => openTopicReader(btn.dataset.reviewTopic));
  });
}

function answerQuiz(chosen) {
  if (state.quizAnswered) return;
  const q = state.quizPool[state.quizIndex];
  const total = state.quizPool.length;
  const isCorrect = chosen === q.answer;
  state.quizAnswered = true;
  if (isCorrect) state.quizScore += 1;
  else state.quizMistakes.push(q);

  document.querySelectorAll('#quiz-body [data-choice-idx]').forEach((btn) => {
    const idx = Number(btn.dataset.choiceIdx);
    btn.disabled = true;
    if (idx === q.answer) btn.classList.add('is-correct');
    else if (idx === chosen) btn.classList.add('is-wrong');
  });

  document.getElementById('quiz-feedback-slot').innerHTML = `
    <div class="quiz-feedback ${isCorrect ? 'ok' : 'ng'}">
      <p class="quiz-feedback-head">${isCorrect ? '○ 正解' : '× 不正解'}</p>
      <p class="quiz-feedback-body">${escapeHtml(q.why)}</p>
      <div class="quiz-feedback-actions">
        <button type="button" class="btn-secondary" id="quiz-open-topic-btn">解説を見る</button>
        <button type="button" class="btn-primary" id="quiz-next-btn">
          ${state.quizIndex + 1 < total ? '次へ →' : '結果を見る →'}
        </button>
      </div>
    </div>
  `;

  document.getElementById('quiz-open-topic-btn').addEventListener('click', () => openTopicReader(q.topicId));
  const nextBtn = document.getElementById('quiz-next-btn');
  nextBtn.addEventListener('click', () => {
    state.quizIndex += 1;
    state.quizAnswered = false;
    renderQuizQuestion();
  });
  nextBtn.focus({ preventScroll: true });
}

function renderQuizQuestion() {
  const body = document.getElementById('quiz-body');
  const progressText = document.getElementById('quiz-progress-text');
  const progressFill = document.getElementById('quiz-progress-fill');
  const total = state.quizPool.length;

  if (state.quizIndex >= total) {
    progressText.textContent = `${total} / ${total}`;
    progressFill.style.width = '100%';
    renderQuizSummary();
    return;
  }

  const q = state.quizPool[state.quizIndex];
  const topic = getTopicById(q.topicId);
  progressText.textContent = `${state.quizIndex + 1} / ${total}`;
  progressFill.style.width = `${Math.round((state.quizIndex / total) * 100)}%`;

  body.innerHTML = `
    <span class="quiz-cat-label">${escapeHtml(topic.categoryLabel)}</span>
    <h2 class="quiz-question-text">${escapeHtml(q.q)}</h2>
    <div class="quiz-choices">
      ${q.order
        .map(
          (choiceIdx, pos) => `
            <button type="button" class="quiz-choice-btn" data-choice-idx="${choiceIdx}">
              <span class="quiz-choice-letter">${pos + 1}</span>
              <span>${escapeHtml(q.choices[choiceIdx])}</span>
            </button>
          `
        )
        .join('')}
    </div>
    <div id="quiz-feedback-slot"></div>
  `;

  body.querySelectorAll('[data-choice-idx]').forEach((btn) => {
    btn.addEventListener('click', () => answerQuiz(Number(btn.dataset.choiceIdx)));
  });
}

// クイズ中は数字キー 1〜4 で回答できる（次へは Enter：ボタンにフォーカスが移る）
function handleQuizKey(e) {
  if (state.activeView !== 'quiz' || state.activeTopicId || state.quizAnswered) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const pos = Number(e.key) - 1;
  const q = state.quizPool[state.quizIndex];
  if (!q || !Number.isInteger(pos) || pos < 0 || pos >= q.order.length) return;
  e.preventDefault();
  answerQuiz(q.order[pos]);
}

// ============================================================================
// Event Bindings & Hash Routing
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

  const searchInput = document.getElementById('main-search-input');
  const clearBtn = document.getElementById('clear-search-btn');

  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    if (state.searchQuery.trim() && state.activeCategory !== 'all') {
      state.activeCategory = 'all';
      renderCatalogCategories();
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
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === '/' && !state.activeTopicId) {
      e.preventDefault();
      if (state.activeView !== 'catalog') switchView('catalog');
      searchInput.focus();
      return;
    }
    handleQuizKey(e);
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
    } catch {
      copyBtn.textContent = 'URLバーからコピー';
    }
    setTimeout(() => {
      copyBtn.textContent = 'リンクをコピー';
    }, 1800);
  });

  document.querySelectorAll('[data-quiz-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.quizCount = btn.dataset.quizCount;
      startQuiz();
    });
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
  switchView(h === '#quiz' ? 'quiz' : 'catalog', false);
}

function bootstrap() {
  renderCatalogCategories();
  renderTopicsGrid();
  startQuiz();
  initEvents();
  handleHashRoute();
}

bootstrap();
