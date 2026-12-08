/**
 * 月次スケジューラ データ層 (Storage Boundary)
 *
 * データの読み書きをこのモジュールに集約し、将来の Notion Articles DB や
 * ローカルJSONサーバー等への差し替え境界とする。
 *
 * Adapter インターフェース:
 *   {
 *     name: string,
 *     async read(): Promise<object | null>,
 *     async write(state: object): Promise<void>,
 *     async clear(): Promise<void>
 *   }
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'monthly-scheduler:data:v1';
  const SCHEMA_VERSION = 1;
  const DEFAULT_MONTH = '2026-12';
  const GENRES = ['映画', 'ドラマ', 'アニメ', '漫画', 'ゲーム', '本', '連載'];
  const VALID_LISTS = ['pool', 'chain', 'published'];
  const VALID_DENSITIES = ['compact', 'normal'];

  /**
   * file:// 直開き時など fetch('./seed.json') が利用できない環境向けのフォールバックシード。
   * seed.json と同一内容。
   */
  const FALLBACK_SEED = {
    version: 1,
    activeMonth: '2026-12',
    density: 'compact',
    lastAnnouncementAt: null,
    items: [
      // 公開済み (2026年12月アーカイブ)
      { id: 'pub-01', title: '会社員', creator: '', genre: 'ドラマ', list: 'published', order: 0, releaseDate: '', scheduledDate: '2026-12-01', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: '2026-12-01T12:00:00+09:00', publishedMonth: '2026-12' },
      { id: 'pub-02', title: 'VIVANT', creator: '', genre: 'ドラマ', list: 'published', order: 1, releaseDate: '', scheduledDate: '2026-12-04', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: '2026-12-04T12:00:00+09:00', publishedMonth: '2026-12' },
      { id: 'pub-03', title: '模倣犯', creator: '', genre: '映画', list: 'published', order: 2, releaseDate: '', scheduledDate: '2026-12-06', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: '2026-12-06T12:00:00+09:00', publishedMonth: '2026-12' },
      { id: 'pub-04', title: 'プルンギル', creator: 'ハン・ジュニ/江戸川啓視', genre: '映画', list: 'published', order: 3, releaseDate: '', scheduledDate: '2026-12-08', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: '2026-12-08T12:00:00+09:00', publishedMonth: '2026-12' },

      // 書く順番チェーン (14件)
      { id: 'chain-01', title: 'もしもの愛', creator: 'イ・チャンドン', genre: '映画', list: 'chain', order: 0, releaseDate: '', scheduledDate: '2026-12-10', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-02', title: 'ジュインはリンゴが嫌い', creator: 'ユン・ガウン', genre: '映画', list: 'chain', order: 1, releaseDate: '', scheduledDate: '2026-12-11', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-03', title: '豊臣兄弟', creator: '八津弘幸', genre: 'ドラマ', list: 'chain', order: 2, releaseDate: '', scheduledDate: '2026-12-13', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-04', title: 'ポリティカルパン', creator: '野木亜紀子', genre: 'ドラマ', list: 'chain', order: 3, releaseDate: '', scheduledDate: '2026-12-16', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-05', title: 'デューン砂の惑星PART3', creator: 'ドゥニ・ヴィルヌーヴ/フランク・ハーバート', genre: '映画', list: 'chain', order: 4, releaseDate: '2026-12-18', scheduledDate: '2026-12-18', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-06', title: 'LOST10', creator: '奥寺佐渡子', genre: 'ドラマ', list: 'chain', order: 5, releaseDate: '2026-12-18', scheduledDate: '2026-12-18', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-07', title: 'アベンジャーズ/ドゥームズデイ', creator: 'アンソニー・ルッソ/ジョー・ルッソ', genre: '映画', list: 'chain', order: 6, releaseDate: '2026-12-18', scheduledDate: '2026-12-19', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-08', title: 'シークレット・エージェント', creator: 'クレベール・メンドンサ・フィリオ', genre: '映画', list: 'chain', order: 7, releaseDate: '2026-12-18', scheduledDate: '2026-12-20', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-09', title: '『あいアイ薆AI』『海（The Internet）』', creator: '九段理江', genre: '本', list: 'chain', order: 8, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-10', title: 'エッジランナー2', creator: '', genre: 'アニメ', list: 'chain', order: 9, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-11', title: 'フールナイト', creator: '湯川敦之/安田佳澄', genre: '漫画', list: 'chain', order: 10, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-12', title: 'ザ・ファーザー・ミスアドベンチャー・オブ・クリフ・ブース', creator: 'デヴィッド・フィンチャー/クエンティン・タランティーノ', genre: '映画', list: 'chain', order: 11, releaseDate: '', scheduledDate: '2026-12-24', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'chain-13', title: 'ベスト', creator: '', genre: '連載', list: 'chain', order: 12, releaseDate: '', scheduledDate: '2026-12-25', dateLocked: false, announcedDate: null, draftFile: '', memo: 'コンテンツ探偵メタ2026年下半期の10作', publishedAt: null, publishedMonth: null },
      { id: 'chain-14', title: '1月予告', creator: '', genre: '連載', list: 'chain', order: 13, releaseDate: '', scheduledDate: '2026-12-31', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },

      // 未確定プール (38件)
      { id: 'pool-01', title: '孔雀东南飞', creator: '', genre: '本', list: 'pool', order: 0, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-02', title: 'サンキューピッチ', creator: '', genre: '漫画', list: 'pool', order: 1, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-03', title: 'ふつうの軽音部', creator: '', genre: '漫画', list: 'pool', order: 2, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-04', title: 'ファイアーエムブレム万紫千紅', creator: '', genre: 'ゲーム', list: 'pool', order: 3, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-05', title: 'メタファー：リファンタジオ', creator: '', genre: 'ゲーム', list: 'pool', order: 4, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-06', title: 'HADES2', creator: '', genre: 'ゲーム', list: 'pool', order: 5, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-07', title: 'マジカルシークレットツアー', creator: '', genre: '映画', list: 'pool', order: 6, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-08', title: "家族シリーズ『'84夏』『'87初恋』『'89帰郷』『'92巣立ち』", creator: '', genre: '映画', list: 'pool', order: 7, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-09', title: 'チルド', creator: '', genre: '', list: 'pool', order: 8, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '12/17の記載あり', publishedAt: null, publishedMonth: null },
      { id: 'pool-10', title: 'オークストリート', creator: '', genre: '', list: 'pool', order: 9, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-11', title: 'BEEF', creator: '', genre: 'ドラマ', list: 'pool', order: 10, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-12', title: 'インディカ', creator: '', genre: 'ゲーム', list: 'pool', order: 11, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-13', title: 'The Outer Zone『Death Howl』', creator: '', genre: 'ゲーム', list: 'pool', order: 12, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-14', title: 'エクスペリエンス『デモンキルデモン ～1984～』', creator: '', genre: 'ゲーム', list: 'pool', order: 13, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-15', title: 'アイアンクロー', creator: '', genre: '映画', list: 'pool', order: 14, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-16', title: 'WEAPONS', creator: '', genre: '映画', list: 'pool', order: 15, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-17', title: 'ネバーアフターダーク', creator: '', genre: '映画', list: 'pool', order: 16, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-18', title: 'CLOSE', creator: '', genre: '映画', list: 'pool', order: 17, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-19', title: '告白', creator: '', genre: '映画', list: 'pool', order: 18, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-20', title: 'ベネデッタ', creator: '', genre: '映画', list: 'pool', order: 19, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-21', title: 'ミッシング', creator: '', genre: '映画', list: 'pool', order: 20, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-22', title: 'ロングレッグス', creator: '', genre: '映画', list: 'pool', order: 21, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-23', title: '無名の人生', creator: '', genre: '映画', list: 'pool', order: 22, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-24', title: '夜の外側', creator: '', genre: '映画', list: 'pool', order: 23, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-25', title: '羊探偵', creator: '', genre: '映画', list: 'pool', order: 24, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-26', title: '悪魔と夜ふかし', creator: '', genre: '映画', list: 'pool', order: 25, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-27', title: 'シンシン', creator: '', genre: '映画', list: 'pool', order: 26, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-28', title: '愛はステロイド', creator: '', genre: '映画', list: 'pool', order: 27, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-29', title: 'ミーガン2', creator: '', genre: '映画', list: 'pool', order: 28, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-30', title: 'クライム101', creator: '', genre: '映画', list: 'pool', order: 29, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-31', title: 'ノスフェラトゥ', creator: '', genre: '映画', list: 'pool', order: 30, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-32', title: 'マーシー', creator: '', genre: '映画', list: 'pool', order: 31, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-33', title: 'ミスター・ノーバディ', creator: '', genre: '映画', list: 'pool', order: 32, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-34', title: 'ラブインザビッグシティ', creator: '', genre: '映画', list: 'pool', order: 33, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-35', title: 'ゴンドラ', creator: '', genre: '映画', list: 'pool', order: 34, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-36', title: 'スパイダーマン・ノワール', creator: '', genre: '映画', list: 'pool', order: 35, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-37', title: 'ハイパーインフレーション', creator: '', genre: '漫画', list: 'pool', order: 36, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null },
      { id: 'pool-38', title: 'Audible', creator: '', genre: '本', list: 'pool', order: 37, releaseDate: '', scheduledDate: '', dateLocked: false, announcedDate: null, draftFile: '', memo: '', publishedAt: null, publishedMonth: null }
    ]
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return (prefix || 'item') + '-' + Date.now().toString(36) + '-' + rand;
  }

  function normalizeDateString(val) {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
  }

  function normalizeMonthString(val) {
    if (typeof val !== 'string') return DEFAULT_MONTH;
    const trimmed = val.trim();
    return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : DEFAULT_MONTH;
  }

  function normalizeItem(raw, fallbackIndex) {
    const item = raw && typeof raw === 'object' ? raw : {};
    const list = VALID_LISTS.includes(item.list) ? item.list : 'pool';
    const genre = typeof item.genre === 'string' && GENRES.includes(item.genre) ? item.genre : '';
    const scheduledDate = normalizeDateString(item.scheduledDate);
    const releaseDate = normalizeDateString(item.releaseDate);
    const announcedDate = item.announcedDate ? normalizeDateString(item.announcedDate) || null : null;
    let publishedMonth = item.publishedMonth && /^\d{4}-\d{2}$/.test(item.publishedMonth)
      ? item.publishedMonth
      : null;
    if (list === 'published' && !publishedMonth) {
      publishedMonth = scheduledDate ? scheduledDate.slice(0, 7) : DEFAULT_MONTH;
    }

    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId(list),
      title: typeof item.title === 'string' ? item.title.trim() : '',
      creator: typeof item.creator === 'string' ? item.creator.trim() : '',
      genre: genre,
      list: list,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : (fallbackIndex || 0),
      releaseDate: releaseDate,
      scheduledDate: scheduledDate,
      dateLocked: Boolean(item.dateLocked),
      announcedDate: announcedDate,
      draftFile: typeof item.draftFile === 'string' ? item.draftFile.trim() : '',
      memo: typeof item.memo === 'string' ? item.memo.trim() : '',
      publishedAt: typeof item.publishedAt === 'string' ? item.publishedAt : null,
      publishedMonth: publishedMonth
    };
  }

  function normalizeState(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const items = Array.isArray(data.items)
      ? data.items.map((it, idx) => normalizeItem(it, idx)).filter(it => it.title !== '')
      : [];

    return {
      version: SCHEMA_VERSION,
      activeMonth: normalizeMonthString(data.activeMonth),
      density: VALID_DENSITIES.includes(data.density) ? data.density : 'compact',
      lastAnnouncementAt: typeof data.lastAnnouncementAt === 'string' ? data.lastAnnouncementAt : null,
      items: items
    };
  }

  /**
   * ブラウザ単体動作時の既定アダプタ (localStorage)
   */
  function createLocalStorageAdapter(storageKey) {
    let memoryFallback = null;

    return {
      name: 'localStorage',
      async read() {
        try {
          const raw = global.localStorage.getItem(storageKey);
          if (!raw) return null;
          return JSON.parse(raw);
        } catch (err) {
          return memoryFallback ? deepClone(memoryFallback) : null;
        }
      },
      async write(state) {
        const serialized = JSON.stringify(state);
        memoryFallback = deepClone(state);
        try {
          global.localStorage.setItem(storageKey, serialized);
        } catch (err) {
          console.warn('[SchedulerData] localStorage write failed, using memory fallback:', err);
        }
      },
      async clear() {
        memoryFallback = null;
        try {
          global.localStorage.removeItem(storageKey);
        } catch (err) {
          // ignore
        }
      }
    };
  }

  async function loadSeedData() {
    if (typeof global.fetch === 'function' && global.location && global.location.protocol !== 'file:') {
      try {
        const res = await global.fetch('./seed.json', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          return normalizeState(json);
        }
      } catch (err) {
        // Fallback below when offline or file://
      }
    }
    return normalizeState(deepClone(FALLBACK_SEED));
  }

  let currentAdapter = createLocalStorageAdapter(STORAGE_KEY);

  const SchedulerData = {
    GENRES: GENRES,
    STORAGE_KEY: STORAGE_KEY,

    setAdapter(adapter) {
      if (!adapter || typeof adapter.read !== 'function' || typeof adapter.write !== 'function') {
        throw new Error('Invalid storage adapter: read() and write() are required.');
      }
      currentAdapter = adapter;
    },

    getAdapterName() {
      return currentAdapter.name || 'custom';
    },

    createItem(partial) {
      return normalizeItem(Object.assign({ id: generateId(partial && partial.list) }, partial || {}), 0);
    },

    async load() {
      const stored = await currentAdapter.read();
      if (stored && Array.isArray(stored.items)) {
        return normalizeState(stored);
      }
      const seeded = await loadSeedData();
      await currentAdapter.write(seeded);
      return seeded;
    },

    async save(state) {
      const normalized = normalizeState(state);
      await currentAdapter.write(normalized);
      return normalized;
    },

    async resetToSeed() {
      if (typeof currentAdapter.clear === 'function') {
        await currentAdapter.clear();
      }
      const seeded = await loadSeedData();
      await currentAdapter.write(seeded);
      return seeded;
    },

    exportJSON(state) {
      return JSON.stringify(normalizeState(state), null, 2);
    },

    async importJSON(jsonText) {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.items)) {
        throw new Error('JSON形式が不正です（items配列が見つかりません）。');
      }
      const normalized = normalizeState(parsed);
      await currentAdapter.write(normalized);
      return normalized;
    }
  };

  global.SchedulerData = SchedulerData;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SchedulerData;
  }
})(typeof window !== 'undefined' ? window : globalThis);
