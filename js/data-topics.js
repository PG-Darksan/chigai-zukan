// ============================================================================
// 全25テーマ統合エクスポート・カテゴリ定義
// ============================================================================

import { TECH_TOPICS } from './data-topics-tech.js';
import { LIFE_TOPICS } from './data-topics-life.js';

export const CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'network', label: 'ネットワーク' },
  { id: 'pc', label: 'PC・機器' },
  { id: 'web', label: 'Web・AI' },
  { id: 'money', label: 'お金・仕事' },
  { id: 'science', label: '科学・自然' },
  { id: 'life', label: 'くらし・食' },
];

export const ALL_TOPICS = [...TECH_TOPICS, ...LIFE_TOPICS];

export function getTopicById(id) {
  return ALL_TOPICS.find((t) => t.id === id) || null;
}
