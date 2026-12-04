// ============================================================================
// 違い図鑑 — メインアプリケーションロジック
// ============================================================================

import { CATEGORIES, ALL_TOPICS, getTopicById } from './data-topics.js';
import { QUIZ_QUESTIONS as BASE_QUIZ_QUESTIONS } from './data-quiz.js';
import { MORE_QUIZ_QUESTIONS } from './data-quiz-more.js';
import { renderTopicDiagramSVG } from './diagrams.js';

const QUIZ_QUESTIONS = [...BASE_QUIZ_QUESTIONS, ...MORE_QUIZ_QUESTIONS];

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

// ============================================================================
// 並び順・非表示の設定（localStorage に保存）
// ============================================================================
const PREFS_KEY = 'chigai-zukan:catalog:v1';
const DEFAULT_ORDER = ALL_TOPICS.map((t) => t.id);

// 保存済みの順番を正規化：知らないIDは捨て、新しく増えたテーマは末尾に足す
function normalizeOrder(saved) {
  const known = new Set(DEFAULT_ORDER);
  const seen = new Set();
  const out = [];
  for (const id of Array.isArray(saved) ? saved : []) {
    if (known.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const id of DEFAULT_ORDER) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function loadPrefs() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
  } catch {
    raw = null;
  }
  const hidden = Array.isArray(raw?.hidden) ? raw.hidden.filter((id) => DEFAULT_ORDER.includes(id)) : [];
  return { order: normalizeOrder(raw?.order), hidden: new Set(hidden) };
}

const prefs = loadPrefs();

function savePrefs() {
  state.quizStale = true;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ order: prefs.order, hidden: [...prefs.hidden] }));
  } catch {
    // 保存できない環境（プライベートモード等）では、このページを開いている間だけ有効
  }
}

const orderedTopics = () => prefs.order.map(getTopicById);
const visibleTopics = () => orderedTopics().filter((t) => !prefs.hidden.has(t.id));
const isCustomOrder = () => prefs.order.some((id, i) => id !== DEFAULT_ORDER[i]);

// 絞り込み中の一部（subsetIds の新しい並び）を、全体の順番の同じ枠にはめ直す
function applySubsetOrder(subsetIds) {
  const subset = new Set(subsetIds);
  let k = 0;
  prefs.order = prefs.order.map((id) => (subset.has(id) ? subsetIds[k++] : id));
  savePrefs();
}

const state = {
  activeView: 'catalog',
  activeCategory: 'all',
  searchQuery: '',
  activeTopicId: null,
  editMode: false,
  quizStale: false,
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

  // 非表示の設定を変えたあとは、クイズを作り直す
  if (next === 'quiz' && state.quizStale) startQuiz();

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

function getFilteredTopics(source = state.editMode ? orderedTopics() : visibleTopics()) {
  const parts = state.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return source.filter((topic) => {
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

function renderCatalogToolbar(list) {
  const countEl = document.getElementById('catalog-result-count');
  const editBtn = document.getElementById('catalog-edit-btn');
  const editBar = document.getElementById('catalog-edit-bar');
  const hiddenCount = prefs.hidden.size;

  countEl.textContent =
    !state.editMode && hiddenCount > 0 ? `${list.length}件（非表示 ${hiddenCount}件）` : `${list.length}件`;
  editBtn.hidden = state.editMode; // 編集中は編集バーの「完了」で閉じる
  editBar.hidden = !state.editMode;
  document.getElementById('topics-grid').classList.toggle('is-editing', state.editMode);

  if (state.editMode) {
    const filtered = state.activeCategory !== 'all' || state.searchQuery.trim().length > 0;
    const showAll = document.getElementById('edit-show-all');
    const hideAll = document.getElementById('edit-hide-all');
    showAll.textContent = filtered ? `この${list.length}件を表示` : 'すべて表示';
    hideAll.textContent = filtered ? `この${list.length}件を非表示` : 'すべて非表示';
    showAll.disabled = list.every((t) => !prefs.hidden.has(t.id));
    hideAll.disabled = list.every((t) => prefs.hidden.has(t.id));
    document.getElementById('edit-reset-order').disabled = !isCustomOrder();
  }
}

function renderEmptyState(grid) {
  const hasQuery = state.searchQuery.trim().length > 0;
  const allHidden = !hasQuery && !state.editMode && prefs.hidden.size > 0;
  let message = `「${escapeHtml(state.searchQuery)}」は見つかりませんでした。`;
  if (allHidden) {
    message = state.activeCategory === 'all' ? 'すべてのテーマが非表示です。' : 'この分野のテーマはすべて非表示です。';
  } else if (hasQuery && !state.editMode && prefs.hidden.size > 0) {
    // 非表示のテーマにだけ一致した場合は、そのことを伝える
    const hiddenHits = getFilteredTopics(orderedTopics()).length;
    if (hiddenHits > 0) message += `（非表示のテーマに${hiddenHits}件あります）`;
  }
  grid.innerHTML = `
    <div class="empty-state">
      <p>${message}</p>
      <button type="button" class="btn-secondary" id="reset-catalog-filter">${allHidden ? '表示するテーマを選ぶ' : '検索をリセット'}</button>
    </div>
  `;
  document.getElementById('reset-catalog-filter').addEventListener('click', () => {
    if (allHidden) {
      setEditMode(true);
      return;
    }
    state.activeCategory = 'all';
    state.searchQuery = '';
    document.getElementById('main-search-input').value = '';
    renderCatalogCategories();
    renderTopicsGrid();
  });
}

const DRAG_ICON =
  '<svg viewBox="0 0 12 18" width="12" height="18" aria-hidden="true">' +
  [3, 9, 15].map((y) => `<circle cx="3" cy="${y}" r="1.6"/><circle cx="9" cy="${y}" r="1.6"/>`).join('') +
  '</svg>';

function renderEditList(grid, list) {
  grid.innerHTML = list
    .map((t, i) => {
      const hidden = prefs.hidden.has(t.id);
      return `
        <div class="edit-item${hidden ? ' is-hidden' : ''}" data-cat="${t.category}" data-topic-id="${t.id}">
          <button type="button" class="drag-handle" aria-label="${escapeHtml(t.title)} をドラッグして移動" title="ドラッグで並び替え">${DRAG_ICON}</button>
          <div class="edit-item-main">
            <span class="topic-cat">${escapeHtml(t.categoryLabel)}</span>
            <span class="edit-item-title term-title">${titleHtml(t.title)}</span>
          </div>
          <div class="edit-item-actions">
            <button type="button" class="icon-btn" data-move="up" aria-label="上へ" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="icon-btn" data-move="down" aria-label="下へ" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="vis-toggle" role="switch" aria-checked="${!hidden}" data-toggle-visible aria-label="${escapeHtml(t.title)} を表示">
              <span class="vis-track" aria-hidden="true"></span>${hidden ? '非表示' : '表示'}
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  const ids = list.map((t) => t.id);
  grid.querySelectorAll('.edit-item').forEach((item) => {
    const id = item.dataset.topicId;
    item.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', () => moveTopic(ids, id, btn.dataset.move));
    });
    item.querySelector('[data-toggle-visible]').addEventListener('click', () => {
      if (prefs.hidden.has(id)) prefs.hidden.delete(id);
      else prefs.hidden.add(id);
      savePrefs();
      renderTopicsGrid();
      grid.querySelector(`[data-topic-id="${id}"] [data-toggle-visible]`)?.focus();
    });
    item.querySelector('.drag-handle').addEventListener('pointerdown', startDrag);
  });
}

function moveTopic(ids, id, dir) {
  const from = ids.indexOf(id);
  const to = dir === 'up' ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= ids.length) return;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  applySubsetOrder(next);
  renderTopicsGrid();
  const grid = document.getElementById('topics-grid');
  const btn = grid.querySelector(`[data-topic-id="${id}"] [data-move="${dir}"]`);
  const fallback = grid.querySelector(`[data-topic-id="${id}"] [data-move="${dir === 'up' ? 'down' : 'up'}"]`);
  (btn && !btn.disabled ? btn : fallback)?.focus();
}

// ---- ドラッグで並び替え（マウス・タッチ共通。画面の端に近づくと自動でスクロール）
// 行をDOM上で動かすとポインターキャプチャが外れるため、移動・終了は window で受ける
let drag = null;

function startDrag(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (drag) return;
  const item = e.currentTarget.closest('.edit-item');
  e.preventDefault();
  drag = {
    item,
    list: item.parentElement,
    pointerId: e.pointerId,
    y: e.clientY,
    raf: 0,
    startOrder: [...item.parentElement.children].map((el) => el.dataset.topicId).join(','),
  };
  item.classList.add('is-dragging');
  document.body.classList.add('is-sorting');
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  drag.raf = requestAnimationFrame(dragTick);
}

function onDragMove(e) {
  if (drag && e.pointerId === drag.pointerId) drag.y = e.clientY;
}

function dragTick() {
  if (!drag) return;
  const edge = 72;
  const vh = window.innerHeight;
  if (drag.y < edge) window.scrollBy(0, -Math.ceil((edge - drag.y) / 6));
  else if (drag.y > vh - edge) window.scrollBy(0, Math.ceil((drag.y - (vh - edge)) / 6));

  for (const other of drag.list.children) {
    if (other === drag.item) continue;
    const r = other.getBoundingClientRect();
    if (drag.y < r.top || drag.y > r.bottom) continue;
    const before = drag.y < r.top + r.height / 2;
    // すでにその位置なら動かさない（動かすたびにレイアウトが揺れるのを防ぐ）
    if (before && other.previousElementSibling !== drag.item) drag.list.insertBefore(drag.item, other);
    if (!before && other.nextElementSibling !== drag.item) drag.list.insertBefore(drag.item, other.nextSibling);
    break;
  }
  drag.raf = requestAnimationFrame(dragTick);
}

function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.pointerId)) return;
  const { item, list, raf, startOrder } = drag;
  cancelAnimationFrame(raf);
  window.removeEventListener('pointermove', onDragMove);
  window.removeEventListener('pointerup', endDrag);
  window.removeEventListener('pointercancel', endDrag);
  item.classList.remove('is-dragging');
  document.body.classList.remove('is-sorting');
  drag = null;
  if (!list.isConnected) return;

  const ids = [...list.children].map((el) => el.dataset.topicId);
  if (ids.join(',') === startOrder) return;
  applySubsetOrder(ids);
  renderTopicsGrid();
}

function setEditMode(on) {
  state.editMode = on;
  renderTopicsGrid();
}

function renderTopicsGrid() {
  const list = getFilteredTopics();
  const grid = document.getElementById('topics-grid');
  const clearBtn = document.getElementById('clear-search-btn');

  clearBtn.classList.toggle('is-visible', state.searchQuery.trim().length > 0);
  renderCatalogToolbar(list);

  if (list.length === 0) {
    renderEmptyState(grid);
    return;
  }

  if (state.editMode) {
    renderEditList(grid, list);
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

  // 前後のテーマは、自分で決めた並び順（非表示は飛ばす）でたどる
  let navList = visibleTopics();
  if (!navList.some((t) => t.id === topic.id)) navList = orderedTopics();
  const idx = navList.findIndex((t) => t.id === topic.id);
  const prev = navList[(idx - 1 + navList.length) % navList.length];
  const next = navList[(idx + 1) % navList.length];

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
  // 非表示にしたテーマの問題は出さない
  const candidates = QUIZ_QUESTIONS.filter((q) => {
    if (prefs.hidden.has(q.topicId)) return false;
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
  const note = document.getElementById('quiz-note');
  note.hidden = prefs.hidden.size === 0;
  note.textContent = `非表示にしたテーマ（${prefs.hidden.size}件）は出題しません。`;
}

function startQuiz() {
  state.quizStale = false;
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

  if (total === 0) {
    progressText.textContent = '0 / 0';
    progressFill.style.width = '0%';
    body.innerHTML = `
      <div class="empty-state">
        <p>出題できる問題がありません。この分野のテーマがすべて非表示になっています。</p>
        <button type="button" class="btn-secondary" id="quiz-open-settings">表示するテーマを選ぶ</button>
      </div>
    `;
    document.getElementById('quiz-open-settings').addEventListener('click', () => {
      switchView('catalog');
      setEditMode(true);
    });
    return;
  }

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

  document.getElementById('catalog-edit-btn').addEventListener('click', () => {
    setEditMode(true);
    document.getElementById('edit-done').focus({ preventScroll: true });
  });
  document.getElementById('edit-done').addEventListener('click', () => {
    setEditMode(false);
    document.getElementById('catalog-edit-btn').focus();
  });
  document.getElementById('edit-show-all').addEventListener('click', () => {
    getFilteredTopics().forEach((t) => prefs.hidden.delete(t.id));
    savePrefs();
    renderTopicsGrid();
  });
  document.getElementById('edit-hide-all').addEventListener('click', () => {
    getFilteredTopics().forEach((t) => prefs.hidden.add(t.id));
    savePrefs();
    renderTopicsGrid();
  });
  document.getElementById('edit-reset-order').addEventListener('click', () => {
    if (!window.confirm('並び順を元に戻しますか？（表示・非表示はそのままです）')) return;
    prefs.order = [...DEFAULT_ORDER];
    savePrefs();
    renderTopicsGrid();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.activeTopicId) closeTopicReader();
      else if (state.editMode) setEditMode(false);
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
