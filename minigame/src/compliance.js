// Single place for the in-game age rating. Keep this the same as the
// rating submitted in 微信公众平台 → 设置 → 基础设置 → 基本信息 → 适龄提示.
// Official bands are 8+, 12+ and 16+. This game adapts historical events
// in a cartoon style, which the official 12+ notes describe.
export const AGE_RATING = '12+';

export const AGE_NOTICE = {
  rating: AGE_RATING,
  title: '适龄提示',
  summary: '适龄提示：' + AGE_RATING,
  detail: '根据《网络游戏适龄提示》团体标准，本游戏适合 ' + AGE_RATING + ' 用户。请合理安排游戏时间，注意保护视力。未成年人应在监护人指导下使用。'
};

export const PRIVACY_AGREE_BUTTON_ID = 'agree-btn';
