// ============================================================================
// 全60テーマ統合（6ジャンル×各10件を均等に並べてエクスポート）
// ============================================================================

import {
  LIFE_FOOD_TOPICS,
  LANGUAGE_MANNER_TOPICS,
  NATURE_SCIENCE_TOPICS,
} from './data-topics-daily.js';
import {
  SOCIETY_LAW_TOPICS,
  MONEY_WORK_TOPICS,
  IT_DIGITAL_TOPICS,
} from './data-topics-society.js';
import { MORE_TOPICS } from './data-topics-more.js';

export const CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'life', label: 'くらし・食' },
  { id: 'language', label: '言葉・マナー' },
  { id: 'science', label: '生き物・科学' },
  { id: 'society', label: '社会・法律' },
  { id: 'money', label: 'お金・仕事' },
  { id: 'it', label: 'IT・デジタル' },
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

// 分野ごとにまとめ（既存5件 → 追加5件の順）、各分野から1件ずつ交互に並べて
// 「すべて」表示でも偏らないようにする。これが「初期の順番」になる。
const moreOf = (cat) => MORE_TOPICS.filter((t) => t.category === cat);
const BUCKETS = [
  [...LIFE_FOOD_TOPICS, ...moreOf('life')],
  [...LANGUAGE_MANNER_TOPICS, ...moreOf('language')],
  [...NATURE_SCIENCE_TOPICS, ...moreOf('science')],
  [...SOCIETY_LAW_TOPICS, ...moreOf('society')],
  [...MONEY_WORK_TOPICS, ...moreOf('money')],
  [...IT_DIGITAL_TOPICS, ...moreOf('it')],
];

const interleaved = [];
const maxLen = Math.max(...BUCKETS.map((b) => b.length));
for (let i = 0; i < maxLen; i += 1) {
  for (const bucket of BUCKETS) {
    if (bucket[i]) interleaved.push(bucket[i]);
  }
}

export const ALL_TOPICS = interleaved.map((topic) => ({
  ...topic,
  categoryLabel: CATEGORY_LABELS[topic.category],
}));

export function getTopicById(id) {
  return ALL_TOPICS.find((t) => t.id === id) || null;
}
