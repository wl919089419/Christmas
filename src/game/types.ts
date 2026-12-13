export type GameId = 'whack' | 'klotski' | 'slash';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type AgeTier = '幼儿启蒙 · 3-6岁' | '小学低龄 · 6-9岁' | '小学高龄 · 9-12岁';

export type VisionMode = 'camera' | 'pointer';

export type VisionSensitivity = 'low' | 'medium' | 'high';

export interface GameCatalogItem {
  id: GameId;
  title: string;
  englishTitle: string;
  ageTier: AgeTier;
  shortDesc: string;
  controlHint: string;
  accentColor: string;
  accentBorder: string;
}

export interface RunResult {
  gameId: GameId;
  score: number;
  victory: boolean;
  stars: 1 | 2 | 3;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  elapsedSeconds: number;
  selfieDataUrl: string | null;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  gameId: GameId;
  ageTier: AgeTier;
  score: number;
  stars: 1 | 2 | 3;
  detailText: string;
  timestamp: number;
  avatarDataUrl?: string | null;
  avatarColor: string;
}

export const POSTER_IMAGE_PATH =
  '/assets/aistudio/Gemini_Generated_Image_8rdjt48rdjt48rdj_b8395ddf.jpeg';

export const KLOTSKI_SQUARE_ART =
  '/src/assets/images/cool_klotski_square_1797138422549.jpg';

export const MASCOT_BANNER_ART =
  '/src/assets/images/cool_mascot_banner_1797138423736.jpg';

export const MASCOT_AVATAR_ART =
  '/src/assets/images/cool_avatar_portrait_1797138425811.jpg';

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'whack',
    title: '圣诞机甲打地鼠',
    englishTitle: 'ROBO-POP XMAS',
    ageTier: '幼儿启蒙 · 3-6岁',
    shortDesc: '对着摄像头挥动双手，拍打戴圣诞帽的酷宝机器人与黄金十周年礼盒！',
    controlHint: '隔空挥手拍打能量舱 · 避开红警冰霜炸弹',
    accentColor: '#00A8E8',
    accentBorder: 'rgba(0, 168, 232, 0.55)',
  },
  {
    id: 'klotski',
    title: '玛酷拼图华容道',
    englishTitle: 'COOL KLOTSKI',
    ageTier: '小学低龄 · 6-9岁',
    shortDesc: '手势隔空悬停滑动拼块，拼出专属 1:1 圣诞十周年 COOL 吉祥物！',
    controlHint: '手势悬停相邻拼块平滑滑入 · 支持 3×3 / 4×4',
    accentColor: '#FBBF24',
    accentBorder: 'rgba(251, 191, 36, 0.55)',
  },
  {
    id: 'slash',
    title: '极客光刃代码风暴',
    englishTitle: 'NEON CODE SLASH',
    ageTier: '小学高龄 · 9-12岁',
    shortDesc: '高速挥手划出量子激光刃，切碎代码芯片与圣诞金星触发超频狂潮！',
    controlHint: '隔空挥手划切能量芯 · 躲避红警病毒弹',
    accentColor: '#EF3E4A',
    accentBorder: 'rgba(239, 62, 74, 0.55)',
  },
];
