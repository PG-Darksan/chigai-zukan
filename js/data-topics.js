// ============================================================================
// 全30テーマ統合（6ジャンル×各5件を均等に並べてエクスポート）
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

// 各ジャンルから1件ずつ交互に並べることで「すべて」表示も偏りなくする
const BUCKETS = [
  LIFE_FOOD_TOPICS,
  LANGUAGE_MANNER_TOPICS,
  NATURE_SCIENCE_TOPICS,
  SOCIETY_LAW_TOPICS,
  MONEY_WORK_TOPICS,
  IT_DIGITAL_TOPICS,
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
