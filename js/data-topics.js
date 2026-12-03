// ============================================================================
// 全25テーマ統合エクスポート・カテゴリ定義
// ============================================================================

import { TECH_TOPICS } from './data-topics-tech.js';
import { LIFE_TOPICS } from './data-topics-life.js';

export const CATEGORIES = [
  { id: 'all', label: 'すべて' },
  { id: 'network', label: 'ネットワーク・通信' },
  { id: 'pc', label: 'PC・ハードウェア' },
  { id: 'web', label: 'Web・開発・AI' },
  { id: 'money', label: 'お金・ビジネス' },
  { id: 'science', label: '科学・自然' },
  { id: 'life', label: 'くらし・食' },
];

export const ALL_TOPICS = [...TECH_TOPICS, ...LIFE_TOPICS];

export function getTopicById(id) {
  return ALL_TOPICS.find((t) => t.id === id) || null;
}
