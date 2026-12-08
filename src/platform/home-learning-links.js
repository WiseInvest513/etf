import { learningHref } from '../learn/learning-content.js';

const mainSite = 'https://www.wise-invest.org';

export const HOME_LEARNING_SERIES = [
  { slug: 'nasdaq-investing', title: '纳指与标普：从入门到长期持有', topic: '指数基金', tone: 'blue' },
  { slug: 'us-stock-zero-to-one', title: '从 0 到 1，开始购买美股', topic: '美股入门', tone: 'purple' },
  { slug: 'crypto-basics', title: '加密货币从 0 到 1：买币、交易与转账入门', topic: '加密入门', tone: 'teal' },
  { slug: 'overseas', title: '出海教程', topic: '出海', tone: 'amber' },
  { slug: 'ai-reading', title: 'AI 工具与外文阅读', topic: 'AI', tone: 'blue' },
];

export function homeLearningHref(path) {
  return learningHref(mainSite + path);
}
