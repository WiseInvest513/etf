import { CRYPTO_LEARNING_PAGE } from './crypto-learning-course.js';
import { ETF_LEARNING_PAGE } from './etf-learning-course.js';
import { OPTIONS_LEARNING_COURSE } from './options-learning-course.js';
import { STOCK_COURSE_APPROACH, STOCK_COURSE_FOLLOW_UP, STOCK_COURSE_INTRO, STOCK_COURSE_PRACTICE, STOCK_COURSE_STAGES } from './stock-learning-course.js';
import { STOCKS_LEARNING_META } from './learning-route-meta.js';

export const LEARN_INDEX_PAGES = [
  ETF_LEARNING_PAGE,
  {
    ...STOCKS_LEARNING_META,
    seriesHref: 'https://www.wise-invest.org/articles/series/us-stock-zero-to-one',
    course: {
      theme: 'stocks',
      heroSrc: '/wiseticks/learning/stock-course-hero.webp',
      routeHeading: '你的美股学习路线',
      intro: STOCK_COURSE_INTRO,
      approach: STOCK_COURSE_APPROACH,
      practice: STOCK_COURSE_PRACTICE,
      followUp: STOCK_COURSE_FOLLOW_UP,
    },
    stages: STOCK_COURSE_STAGES,
  },
  CRYPTO_LEARNING_PAGE,
  OPTIONS_LEARNING_COURSE,
];
