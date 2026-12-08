/**
 * 月次スケジューラ アプリケーションロジック & UI
 */
(function (global) {
  'use strict';

  const Data = global.SchedulerData;
  const DRAFT_EDITOR_BASE = '../yuan-gao-edeita/?draft=';
  const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

  // ==================== Pure Domain Logic ====================

  function parseYearMonth(ym) {
    const parts = (ym || '2026-12').split('-');
    const year = parseInt(parts[0], 10) || 2026;
    const month = parseInt(parts[1], 10) || 12;
    return { year, month };
  }

  function formatYearMonthLabel(ym) {
    const { year, month } = parseYearMonth(ym);
    return year + '年' + month + '月';
  }

  function shiftMonth(ym, delta) {
    const { year, month } = parseYearMonth(ym);
    const d = new Date(year, month - 1 + delta, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return y + '-' + m;
  }

  function getDaysInMonth(ym) {
    const { year, month } = parseYearMonth(ym);
    return new Date(year, month, 0).getDate();
  }

  function getWeekdayIndex(dateStr) {
    const parts = dateStr.split('-');
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.getDay();
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return parseInt(parts[1], 10) + '/' + parseInt(parts[2], 10);
  }

  function formatFullDateJa(dateStr) {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const dow = WEEKDAYS_JA[getWeekdayIndex(dateStr)] || '';
    return parseInt(parts[0], 10) + '年' + parseInt(parts[1], 10) + '月' + parseInt(parts[2], 10) + '日（' + dow + '）';
  }

  function formatTimestampShort(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return m + '/' + day + ' ' + hh + ':' + mm;
  }

  function isAnnouncementMismatch(item) {
    if (!item || !item.announcedDate) return false;
    if (item.list === 'published') return false;
    return item.announcedDate !== (item.scheduledDate || '');
  }

  function getItemsByList(items, listName) {
    return items
      .filter(it => it.list === listName)
      .sort((a, b) => a.order - b.order);
  }

  /**
   * 掲載予定日基準での重複カウントマップを作成する（チェーン + 公開済み対象）
   */
  function buildScheduledDateCounts(items) {
    const counts = Object.create(null);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if ((it.list === 'chain' || it.list === 'published') && it.scheduledDate) {
        counts[it.scheduledDate] = (counts[it.scheduledDate] || 0) + 1;
      }
    }
    return counts;
  }

  /**
   * チェーン内並べ替え + 対象区間の掲載予定日の昇順再配分
   *
   * - 対象区間 [min(fromIndex, toIndex), max(fromIndex, toIndex)] にある
   *   「日付ロックされていない かつ 掲載予定日を持つカード」の掲載予定日集合（重複含む）を
   *   昇順に並べて新順序に沿って再配分する。
   * - 公開日 (releaseDate) は一切変更しない。
   * - 日付ロック (dateLocked === true) のカードは再配分の対象外。
   * - 日付なしカードは順序のみ移動し、日付を受け取らない。
   */
  function reorderChainWithRedistribution(chainItems, fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= chainItems.length ||
      toIndex >= chainItems.length
    ) {
      return { items: chainItems, redistributedCount: 0, changed: false };
    }

    const next = chainItems.map(item => Object.assign({}, item));
    const moved = next.splice(fromIndex, 1)[0];
    next.splice(toIndex, 0, moved);

    const rangeStart = Math.min(fromIndex, toIndex);
    const rangeEnd = Math.max(fromIndex, toIndex);

    const eligibleIndices = [];
    const dateMultiset = [];
    const beforeDates = [];

    for (let i = rangeStart; i <= rangeEnd; i++) {
      const card = next[i];
      if (card.scheduledDate && !card.dateLocked) {
        eligibleIndices.push(i);
        dateMultiset.push(card.scheduledDate);
        beforeDates.push(card.scheduledDate);
      }
    }

    dateMultiset.sort((a, b) => a.localeCompare(b));

    let redistributedCount = 0;
    for (let k = 0; k < eligibleIndices.length; k++) {
      const idx = eligibleIndices[k];
      if (beforeDates[k] !== dateMultiset[k]) {
        redistributedCount++;
      }
      next[idx].scheduledDate = dateMultiset[k];
    }

    for (let i = 0; i < next.length; i++) {
      next[i].order = i;
    }

    return { items: next, redistributedCount: redistributedCount, changed: true };
  }

  /**
   * 掲載予定日をもとにチェーン内の適切な挿入位置を計算する
   */
  function findChainInsertIndex(chainItems, scheduledDate) {
    if (!scheduledDate) return chainItems.length;
    for (let i = 0; i < chainItems.length; i++) {
      if (chainItems[i].scheduledDate && chainItems[i].scheduledDate > scheduledDate) {
        return i;
      }
    }
    return chainItems.length;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== App State & UI State ====================

  let state = null;
  const ui = {
    expandedCardId: null,
    poolSearch: '',
    poolGenre: '',
    pickerDate: null,
    pickerSearch: '',
    pickerGenre: '',
    openArchiveMonths: new Set(['2026-12']),
    dragState: null, // { itemId, sourceList, sourceIndex }
    confirmCallback: null
  };

  // ==================== DOM References ====================

  const dom = {};

  function cacheDom() {
    dom.prevMonthBtn = document.getElementById('prevMonthBtn');
    dom.nextMonthBtn = document.getElementById('nextMonthBtn');
    dom.activeMonthLabel = document.getElementById('activeMonthLabel');
    dom.densityCompactBtn = document.getElementById('densityCompactBtn');
    dom.densityNormalBtn = document.getElementById('densityNormalBtn');
    dom.recordAnnounceBtn = document.getElementById('recordAnnounceBtn');
    dom.announceMeta = document.getElementById('announceMeta');
    dom.openAddModalBtn = document.getElementById('openAddModalBtn');
    dom.utilityMenu = document.getElementById('utilityMenu');
    dom.exportJsonBtn = document.getElementById('exportJsonBtn');
    dom.importJsonBtn = document.getElementById('importJsonBtn');
    dom.importFileInput = document.getElementById('importFileInput');
    dom.resetSeedBtn = document.getElementById('resetSeedBtn');

    dom.stripStats = document.getElementById('stripStats');
    dom.fulfillmentStrip = document.getElementById('fulfillmentStrip');

    dom.poolCount = document.getElementById('poolCount');
    dom.chainCount = document.getElementById('chainCount');
    dom.publishedCount = document.getElementById('publishedCount');
    dom.mismatchSummaryBadge = document.getElementById('mismatchSummaryBadge');

    dom.quickAddPoolBtn = document.getElementById('quickAddPoolBtn');
    dom.quickAddChainBtn = document.getElementById('quickAddChainBtn');
    dom.poolSearchInput = document.getElementById('poolSearchInput');
    dom.poolGenreFilter = document.getElementById('poolGenreFilter');

    dom.poolList = document.getElementById('poolList');
    dom.chainList = document.getElementById('chainList');
    dom.publishedArchive = document.getElementById('publishedArchive');

    // Modals
    dom.addModal = document.getElementById('addModal');
    dom.addWorkForm = document.getElementById('addWorkForm');
    dom.addTitle = document.getElementById('addTitle');
    dom.addCreator = document.getElementById('addCreator');
    dom.addGenre = document.getElementById('addGenre');
    dom.addReleaseDate = document.getElementById('addReleaseDate');
    dom.addScheduledDate = document.getElementById('addScheduledDate');
    dom.addDraftFile = document.getElementById('addDraftFile');
    dom.addMemo = document.getElementById('addMemo');

    dom.poolPickerModal = document.getElementById('poolPickerModal');
    dom.poolPickerTitle = document.getElementById('poolPickerTitle');
    dom.poolPickerSubtitle = document.getElementById('poolPickerSubtitle');
    dom.pickerSearchInput = document.getElementById('pickerSearchInput');
    dom.pickerGenreFilter = document.getElementById('pickerGenreFilter');
    dom.pickerList = document.getElementById('pickerList');
    dom.pickerCreateNewBtn = document.getElementById('pickerCreateNewBtn');

    dom.confirmModal = document.getElementById('confirmModal');
    dom.confirmTitle = document.getElementById('confirmTitle');
    dom.confirmMessage = document.getElementById('confirmMessage');
    dom.confirmOkBtn = document.getElementById('confirmOkBtn');

    dom.toastContainer = document.getElementById('toastContainer');
  }

  function populateGenreSelects() {
    const addOptions = ['<option value="">未設定</option>'].concat(
      Data.GENRES.map(g => '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>')
    ).join('');
    dom.addGenre.innerHTML = addOptions;

    const filterOptions = ['<option value="">全ジャンル</option>'].concat(
      Data.GENRES.map(g => '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>'),
      ['<option value="__unset__">未設定</option>']
    ).join('');
    dom.poolGenreFilter.innerHTML = filterOptions;
    dom.pickerGenreFilter.innerHTML = filterOptions;
  }

  // ==================== Persistence Helper ====================

  async function persistState() {
    state = await Data.save(state);
  }

  function reindexList(listName) {
    const listItems = getItemsByList(state.items, listName);
    listItems.forEach((it, idx) => {
      it.order = idx;
    });
  }

  function replaceChainItems(nextChainItems) {
    const others = state.items.filter(it => it.list !== 'chain');
    state.items = others.concat(nextChainItems);
  }

  // ==================== Toast ====================

  function showToast(message, isError) {
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' is-error' : '');
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  // ==================== Rendering ====================

  function renderAll() {
    document.body.dataset.density = state.density || 'compact';
    renderHeader();
    renderFulfillmentStrip();
    renderPoolColumn();
    renderChainColumn();
    renderPublishedColumn();
  }

  function renderHeader() {
    dom.activeMonthLabel.textContent = formatYearMonthLabel(state.activeMonth);
    dom.densityCompactBtn.classList.toggle('is-active', state.density !== 'normal');
    dom.densityNormalBtn.classList.toggle('is-active', state.density === 'normal');

    if (state.lastAnnouncementAt) {
      dom.announceMeta.textContent = '前回 ' + formatTimestampShort(state.lastAnnouncementAt);
    } else {
      dom.announceMeta.textContent = '';
    }
  }

  function renderFulfillmentStrip() {
    const ym = state.activeMonth;
    const days = getDaysInMonth(ym);
    const relevant = state.items.filter(
      it => (it.list === 'chain' || it.list === 'published') && it.scheduledDate && it.scheduledDate.startsWith(ym + '-')
    );

    const byDate = Object.create(null);
    for (let i = 0; i < relevant.length; i++) {
      const it = relevant[i];
      if (!byDate[it.scheduledDate]) byDate[it.scheduledDate] = [];
      byDate[it.scheduledDate].push(it);
    }

    let filledDays = 0;
    let publishedDays = 0;
    let emptyDays = 0;
    let lockedDays = 0;
    let duplicateDays = 0;

    const cellsHtml = [];
    for (let day = 1; day <= days; day++) {
      const dayStr = String(day).padStart(2, '0');
      const dateStr = ym + '-' + dayStr;
      const dowIdx = getWeekdayIndex(dateStr);
      const dowLabel = WEEKDAYS_JA[dowIdx];
      const isWeekend = dowIdx === 0 || dowIdx === 6;
      const dayItems = byDate[dateStr] || [];

      let statusClass = 'is-empty';
      let badgeHtml = '';
      let tooltipLines = [formatFullDateJa(dateStr)];

      if (dayItems.length === 0) {
        emptyDays++;
        tooltipLines.push('空き（クリックでプールから候補を挿入）');
      } else {
        filledDays++;
        const hasLocked = dayItems.some(it => it.dateLocked);
        const allPublished = dayItems.every(it => it.list === 'published');

        if (dayItems.length >= 2) {
          statusClass = 'is-duplicate';
          duplicateDays++;
          badgeHtml = '<span class="strip-cell-badge">' + dayItems.length + '</span>';
          tooltipLines.push('重複（' + dayItems.length + '件）' + (hasLocked ? '・ロック含む' : ''));
        } else if (hasLocked) {
          statusClass = 'is-locked';
          lockedDays++;
          badgeHtml = '<span class="strip-cell-badge">🔒</span>';
          tooltipLines.push('日付ロック中');
        } else if (allPublished) {
          statusClass = 'is-published';
          publishedDays++;
          tooltipLines.push('公開済み');
        } else {
          statusClass = 'is-filled';
          tooltipLines.push('掲載予定あり');
        }

        dayItems.forEach(it => {
          const prefix = it.list === 'published' ? '[公開済] ' : it.dateLocked ? '[🔒] ' : '';
          tooltipLines.push('・' + prefix + it.title);
        });
      }

      cellsHtml.push(
        '<button type="button" class="strip-cell ' + statusClass + (isWeekend ? ' is-weekend' : '') + '"' +
          ' role="listitem"' +
          ' data-date="' + dateStr + '"' +
          ' data-empty="' + (dayItems.length === 0 ? '1' : '0') + '"' +
          ' data-item-ids="' + escapeHtml(dayItems.map(it => it.id).join(',')) + '"' +
          ' title="' + escapeHtml(tooltipLines.join('\n')) + '">' +
          badgeHtml +
          '<span class="strip-cell-day">' + day + '</span>' +
          '<span class="strip-cell-dow">' + dowLabel + '</span>' +
        '</button>'
      );
    }

    dom.fulfillmentStrip.innerHTML = cellsHtml.join('');
    dom.stripStats.textContent =
      '埋まり ' + filledDays + '/' + days + '日' +
      (publishedDays > 0 ? '（公開済 ' + publishedDays + '）' : '') +
      ' ・ 空き ' + emptyDays + '日' +
      (duplicateDays > 0 ? ' ・ 重複 ' + duplicateDays + '日' : '') +
      (lockedDays > 0 ? ' ・ ロック ' + lockedDays + '日' : '');
  }

  function renderPoolColumn() {
    const poolItems = getItemsByList(state.items, 'pool');
    const query = ui.poolSearch.trim().toLowerCase();
    const genre = ui.poolGenre;

    const filtered = poolItems.filter(it => {
      if (genre === '__unset__' && it.genre !== '') return false;
      if (genre && genre !== '__unset__' && it.genre !== genre) return false;
      if (!query) return true;
      return (
        it.title.toLowerCase().includes(query) ||
        it.creator.toLowerCase().includes(query) ||
        it.memo.toLowerCase().includes(query)
      );
    });

    dom.poolCount.textContent =
      filtered.length === poolItems.length
        ? String(poolItems.length)
        : filtered.length + '/' + poolItems.length;

    if (filtered.length === 0) {
      dom.poolList.innerHTML =
        '<div class="empty-state">' +
        (poolItems.length === 0 ? '未確定プールは空です' : '条件に一致する候補がありません') +
        '</div>';
      return;
    }

    const dateCounts = buildScheduledDateCounts(state.items);
    dom.poolList.innerHTML = filtered
      .map((item, idx) => renderCardHtml(item, idx, filtered.length, dateCounts))
      .join('');
  }

  function renderChainColumn() {
    const chainItems = getItemsByList(state.items, 'chain');
    const dateCounts = buildScheduledDateCounts(state.items);

    dom.chainCount.textContent = String(chainItems.length);

    const mismatchCount = chainItems.filter(isAnnouncementMismatch).length;
    if (mismatchCount > 0) {
      dom.mismatchSummaryBadge.hidden = false;
      dom.mismatchSummaryBadge.textContent = '⚠ 告知不一致 ' + mismatchCount + '件';
    } else {
      dom.mismatchSummaryBadge.hidden = true;
    }

    if (chainItems.length === 0) {
      dom.chainList.innerHTML =
        '<div class="empty-state">チェーンに作品がありません。プールから追加するか、充足ストリップの空き日をクリックしてください。</div>';
      return;
    }

    dom.chainList.innerHTML = chainItems
      .map((item, idx) => renderCardHtml(item, idx, chainItems.length, dateCounts))
      .join('');
  }

  function renderPublishedColumn() {
    const publishedItems = getItemsByList(state.items, 'published');
    dom.publishedCount.textContent = String(publishedItems.length);

    if (publishedItems.length === 0) {
      dom.publishedArchive.innerHTML = '<div class="empty-state">公開済みの作品はまだありません</div>';
      return;
    }

    const groupsMap = new Map();
    publishedItems.forEach(it => {
      const monthKey = it.scheduledDate
        ? it.scheduledDate.slice(0, 7)
        : (it.publishedMonth || state.activeMonth);
      if (!groupsMap.has(monthKey)) groupsMap.set(monthKey, []);
      groupsMap.get(monthKey).push(it);
    });

    const sortedMonths = Array.from(groupsMap.keys()).sort((a, b) => b.localeCompare(a));
    const dateCounts = buildScheduledDateCounts(state.items);

    dom.publishedArchive.innerHTML = sortedMonths
      .map(monthKey => {
        const items = groupsMap.get(monthKey).slice().sort((a, b) => {
          if (a.scheduledDate && b.scheduledDate) {
            const cmp = a.scheduledDate.localeCompare(b.scheduledDate);
            if (cmp !== 0) return cmp;
          } else if (a.scheduledDate) {
            return -1;
          } else if (b.scheduledDate) {
            return 1;
          }
          return a.order - b.order;
        });

        const isOpen = ui.openArchiveMonths.has(monthKey);
        const cardsHtml = items
          .map((item, idx) => renderCardHtml(item, idx, items.length, dateCounts))
          .join('');

        return (
          '<details class="archive-group" data-archive-month="' + escapeHtml(monthKey) + '"' + (isOpen ? ' open' : '') + '>' +
            '<summary class="archive-summary">' +
              '<span class="archive-summary-left">' +
                '<span class="archive-chevron">▶</span>' +
                '<span>' + escapeHtml(formatYearMonthLabel(monthKey)) + '</span>' +
              '</span>' +
              '<span class="count-badge">' + items.length + '</span>' +
            '</summary>' +
            '<div class="archive-cards">' + cardsHtml + '</div>' +
          '</details>'
        );
      })
      .join('');
  }

  function getStatusDotInfo(item, isDuplicate, isMismatch) {
    if (item.list === 'published') {
      return { cls: 'is-published', label: '公開済み' };
    }
    if (isMismatch) {
      return { cls: 'is-alert', label: '告知日と不一致' };
    }
    if (isDuplicate) {
      return { cls: 'is-alert', label: '掲載予定日が重複' };
    }
    if (item.dateLocked) {
      return { cls: 'is-locked', label: '日付ロック中' };
    }
    if (item.scheduledDate) {
      return { cls: 'is-scheduled', label: '掲載予定あり' };
    }
    return { cls: 'is-unscheduled', label: item.list === 'pool' ? '未確定プール' : '日付なし' };
  }

  function renderCardHtml(item, index, totalCount, dateCounts) {
    const isExpanded = ui.expandedCardId === item.id;
    const isDraggable = !isExpanded && (item.list === 'chain' || item.list === 'pool');
    const isDuplicate =
      (item.list === 'chain' || item.list === 'published') &&
      Boolean(item.scheduledDate) &&
      (dateCounts[item.scheduledDate] || 0) >= 2;
    const isMismatch = isAnnouncementMismatch(item);
    const dot = getStatusDotInfo(item, isDuplicate, isMismatch);

    const chips = [];

    if (isMismatch) {
      chips.push(
        '<span class="chip chip-mismatch" title="告知時点の掲載予定日 (' +
          escapeHtml(formatShortDate(item.announcedDate)) +
          ') と異なっています">⚠ 告知日と不一致</span>'
      );
    }

    if (item.draftFile) {
      const draftUrl = DRAFT_EDITOR_BASE + encodeURIComponent(item.draftFile);
      chips.push(
        '<a class="chip chip-draft-link" href="' + escapeHtml(draftUrl) +
          '" target="_blank" rel="noopener noreferrer" data-stop-toggle="1" title="原稿エディタで開く: ' +
          escapeHtml(item.draftFile) + '">📝 原稿</a>'
      );
    }

    if (item.releaseDate) {
      chips.push(
        '<span class="chip chip-release" title="公開日（劇場公開日・解禁日）: ' +
          escapeHtml(item.releaseDate) + '">公開 ' + escapeHtml(formatShortDate(item.releaseDate)) + '</span>'
      );
    }

    if (item.scheduledDate) {
      const schedClasses = ['chip', 'chip-scheduled'];
      if (item.list === 'published') schedClasses.push('is-published');
      else if (isDuplicate) schedClasses.push('is-duplicate');
      else if (item.dateLocked) schedClasses.push('is-locked');

      const lockPrefix = item.dateLocked ? '🔒 ' : '';
      const dupSuffix = isDuplicate ? ' 重複' : '';
      chips.push(
        '<span class="' + schedClasses.join(' ') + '" title="掲載予定日: ' +
          escapeHtml(item.scheduledDate) + '">' +
          lockPrefix + escapeHtml(formatShortDate(item.scheduledDate)) + dupSuffix +
        '</span>'
      );
    } else if (item.list === 'chain') {
      chips.push('<span class="chip chip-nodate" title="掲載予定日未設定（順序のみ）">日付なし</span>');
    }

    const subMetaParts = [];
    if (item.creator) {
      subMetaParts.push('<span>' + escapeHtml(item.creator) + '</span>');
    }
    if (item.memo) {
      subMetaParts.push('<span>📝 ' + escapeHtml(item.memo) + '</span>');
    }
    if (item.announcedDate) {
      subMetaParts.push('<span>📢 告知済 ' + escapeHtml(formatShortDate(item.announcedDate)) + '</span>');
    }

    const genreLabel = item.genre || '未設定';
    const dragHandleHtml = item.list === 'chain'
      ? '<span class="drag-handle" title="ドラッグして順序を変更" aria-hidden="true">⋮⋮</span>'
      : '';

    const expandedHtml = isExpanded
      ? renderCardDetailsHtml(item, index, totalCount, isMismatch)
      : '';

    return (
      '<article class="card' + (isExpanded ? ' is-expanded' : '') + '"' +
        ' data-id="' + escapeHtml(item.id) + '"' +
        ' data-list="' + escapeHtml(item.list) + '"' +
        ' data-index="' + index + '"' +
        ' draggable="' + (isDraggable ? 'true' : 'false') + '">' +
        '<div class="card-summary" data-action="toggle-expand" role="button" tabindex="0" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' +
          dragHandleHtml +
          '<span class="status-dot ' + dot.cls + '" title="' + escapeHtml(dot.label) + '"></span>' +
          '<div class="card-main">' +
            '<div class="card-top-line">' +
              '<span class="genre-pill" data-genre="' + escapeHtml(item.genre) + '">' + escapeHtml(genreLabel) + '</span>' +
              '<span class="card-title" data-role="card-title" title="' + escapeHtml(item.title) + '">' + escapeHtml(item.title) + '</span>' +
            '</div>' +
            (subMetaParts.length > 0 ? '<div class="card-sub-meta">' + subMetaParts.join('') + '</div>' : '') +
          '</div>' +
          '<div class="card-chips">' + chips.join('') + '</div>' +
        '</div>' +
        expandedHtml +
      '</article>'
    );
  }

  function renderCardDetailsHtml(item, index, totalCount, isMismatch) {
    const genreOptions = ['<option value="">未設定</option>'].concat(
      Data.GENRES.map(g =>
        '<option value="' + escapeHtml(g) + '"' + (item.genre === g ? ' selected' : '') + '>' + escapeHtml(g) + '</option>'
      )
    ).join('');

    let announcementBanner = '';
    if (isMismatch) {
      announcementBanner =
        '<div class="alert-box">' +
          '<span>⚠ 告知日と不一致（告知時: ' + escapeHtml(item.announcedDate) + ' → 現在: ' + escapeHtml(item.scheduledDate || '日付なし') + '）</span>' +
          '<div class="card-actions">' +
            '<button type="button" class="btn btn-xs btn-secondary" data-action="restore-announced">告知日に戻す</button>' +
            '<button type="button" class="btn btn-xs btn-secondary" data-action="sync-announced">現在日で告知を更新</button>' +
          '</div>' +
        '</div>';
    } else if (item.announcedDate) {
      announcementBanner =
        '<div class="info-box">' +
          '<span>📢 告知済み掲載予定日: ' + escapeHtml(item.announcedDate) + '</span>' +
          '<button type="button" class="btn btn-xs btn-ghost" data-action="clear-announced">告知記録を解除</button>' +
        '</div>';
    }

    const draftLinkHtml =
      '<span data-role="draft-link-slot">' +
      (item.draftFile
        ? '<a class="action-btn is-draft" href="' + escapeHtml(DRAFT_EDITOR_BASE + encodeURIComponent(item.draftFile)) +
          '" target="_blank" rel="noopener noreferrer">📝 原稿を開く</a>'
        : '') +
      '</span>';

    const actions = [];

    if (item.list === 'chain') {
      actions.push(
        '<button type="button" class="action-btn' + (item.dateLocked ? ' is-locked-active' : '') + '" data-action="toggle-lock">' +
          (item.dateLocked ? '🔒 日付ロック中' : '🔓 日付ロック') +
        '</button>'
      );
      actions.push(
        '<button type="button" class="action-btn" data-action="move-up"' + (index === 0 ? ' disabled' : '') + ' title="1つ上へ（再配分あり）">↑</button>'
      );
      actions.push(
        '<button type="button" class="action-btn" data-action="move-down"' + (index >= totalCount - 1 ? ' disabled' : '') + ' title="1つ下へ（再配分あり）">↓</button>'
      );
      actions.push(draftLinkHtml);
      actions.push(
        '<button type="button" class="action-btn" data-action="move-to-pool">← プールへ戻す</button>'
      );
    } else if (item.list === 'pool') {
      actions.push(
        '<button type="button" class="action-btn is-primary" data-action="move-to-chain">→ チェーンへ移動</button>'
      );
      actions.push(draftLinkHtml);
    } else if (item.list === 'published') {
      actions.push(draftLinkHtml);
      actions.push(
        '<button type="button" class="action-btn" data-action="restore-to-chain">← チェーンへ戻す</button>'
      );
    }

    actions.push('<span class="card-actions-spacer"></span>');
    actions.push('<button type="button" class="action-btn is-danger" data-action="delete-card">🗑 削除</button>');

    const manualPublishSection = item.list === 'chain'
      ? (
        '<div class="publish-correction-box">' +
          '<div class="publish-correction-row">' +
            '<p class="publish-correction-note">※ 公開済みへの移行は原則として制作側で自動反映されます。このボタンは手動公開した場合の補正用です。</p>' +
            '<button type="button" class="action-btn" data-action="mark-published">公開済みにする（手動補正）</button>' +
          '</div>' +
        '</div>'
      )
      : '';

    return (
      '<div class="card-details">' +
        announcementBanner +
        '<div class="detail-grid">' +
          '<label class="detail-field is-full">' +
            '<span class="detail-label">作品名</span>' +
            '<input type="text" class="detail-input" data-field="title" value="' + escapeHtml(item.title) + '">' +
          '</label>' +
          '<label class="detail-field">' +
            '<span class="detail-label">作者 / 監督</span>' +
            '<input type="text" class="detail-input" data-field="creator" value="' + escapeHtml(item.creator) + '" placeholder="任意">' +
          '</label>' +
          '<label class="detail-field">' +
            '<span class="detail-label">ジャンル</span>' +
            '<select class="detail-select" data-field="genre">' + genreOptions + '</select>' +
          '</label>' +
          '<div class="detail-field">' +
            '<span class="detail-label">公開日（任意・参照用）</span>' +
            '<div class="detail-input-row">' +
              '<input type="date" class="detail-input" data-field="releaseDate" value="' + escapeHtml(item.releaseDate) + '">' +
              (item.releaseDate ? '<button type="button" class="clear-date-btn" data-action="clear-field" data-target-field="releaseDate" title="公開日をクリア">✕</button>' : '') +
            '</div>' +
          '</div>' +
          '<div class="detail-field">' +
            '<span class="detail-label">掲載予定日（基準日）</span>' +
            '<div class="detail-input-row">' +
              '<input type="date" class="detail-input" data-field="scheduledDate" value="' + escapeHtml(item.scheduledDate) + '">' +
              (item.scheduledDate ? '<button type="button" class="clear-date-btn" data-action="clear-field" data-target-field="scheduledDate" title="掲載予定日をクリア">✕</button>' : '') +
            '</div>' +
          '</div>' +
          '<label class="detail-field">' +
            '<span class="detail-label">原稿ファイル名（任意）</span>' +
            '<input type="text" class="detail-input" data-field="draftFile" value="' + escapeHtml(item.draftFile) + '" placeholder="例: article.md">' +
          '</label>' +
          '<label class="detail-field">' +
            '<span class="detail-label">メモ</span>' +
            '<input type="text" class="detail-input" data-field="memo" value="' + escapeHtml(item.memo) + '" placeholder="任意">' +
          '</label>' +
        '</div>' +
        '<div class="card-actions">' + actions.join('') + '</div>' +
        manualPublishSection +
      '</div>'
    );
  }

  // ==================== Modals ====================

  function openModal(modalEl) {
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    modalEl.hidden = true;
  }

  function openAddModal(options) {
    const opts = options || {};
    dom.addWorkForm.reset();
    dom.addGenre.value = '';
    dom.addScheduledDate.value = opts.scheduledDate || '';
    dom.addReleaseDate.value = '';

    const target = opts.targetList === 'pool' ? 'pool' : 'chain';
    const radio = dom.addWorkForm.querySelector('input[name="targetList"][value="' + target + '"]');
    if (radio) radio.checked = true;

    openModal(dom.addModal);
    setTimeout(() => dom.addTitle.focus(), 20);
  }

  function openPoolPickerModal(dateStr) {
    ui.pickerDate = dateStr;
    ui.pickerSearch = '';
    ui.pickerGenre = '';
    dom.pickerSearchInput.value = '';
    dom.pickerGenreFilter.value = '';
    dom.poolPickerTitle.textContent = formatFullDateJa(dateStr) + ' にチェーンへ挿入';
    dom.poolPickerSubtitle.textContent = '未確定プールから候補を選ぶと、この掲載予定日でチェーンへ挿入されます。';
    renderPoolPickerList();
    openModal(dom.poolPickerModal);
    setTimeout(() => dom.pickerSearchInput.focus(), 20);
  }

  function renderPoolPickerList() {
    const poolItems = getItemsByList(state.items, 'pool');
    const q = ui.pickerSearch.trim().toLowerCase();
    const g = ui.pickerGenre;

    const filtered = poolItems.filter(it => {
      if (g === '__unset__' && it.genre !== '') return false;
      if (g && g !== '__unset__' && it.genre !== g) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.creator.toLowerCase().includes(q) ||
        it.memo.toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      dom.pickerList.innerHTML =
        '<div class="empty-state">' +
        (poolItems.length === 0
          ? '未確定プールに候補がありません。下のボタンから新規作品を追加できます。'
          : '条件に一致する候補がありません') +
        '</div>';
      return;
    }

    dom.pickerList.innerHTML = filtered
      .map(it => {
        const genreLabel = it.genre || '未設定';
        return (
          '<button type="button" class="picker-item" data-pick-id="' + escapeHtml(it.id) + '">' +
            '<span class="picker-item-left">' +
              '<span class="genre-pill" data-genre="' + escapeHtml(it.genre) + '">' + escapeHtml(genreLabel) + '</span>' +
              '<span class="picker-item-title">' + escapeHtml(it.title) + '</span>' +
              (it.memo ? '<span class="picker-item-memo">(' + escapeHtml(it.memo) + ')</span>' : '') +
            '</span>' +
            '<span class="picker-item-action">挿入 →</span>' +
          '</button>'
        );
      })
      .join('');
  }

  function openConfirmModal(options) {
    dom.confirmTitle.textContent = options.title || '確認';
    dom.confirmMessage.textContent = options.message || '';
    dom.confirmOkBtn.textContent = options.okLabel || '実行';
    dom.confirmOkBtn.className = 'btn ' + (options.danger ? 'btn-danger' : 'btn-primary');
    ui.confirmCallback = options.onConfirm || null;
    openModal(dom.confirmModal);
  }

  // ==================== Actions ====================

  async function handleAddWorkSubmit(e) {
    e.preventDefault();
    const title = dom.addTitle.value.trim();
    if (!title) {
      dom.addTitle.focus();
      return;
    }

    const targetList = dom.addWorkForm.querySelector('input[name="targetList"]:checked').value;
    const newItem = Data.createItem({
      title: title,
      creator: dom.addCreator.value.trim(),
      genre: dom.addGenre.value,
      releaseDate: dom.addReleaseDate.value,
      scheduledDate: dom.addScheduledDate.value,
      draftFile: dom.addDraftFile.value.trim(),
      memo: dom.addMemo.value.trim(),
      list: targetList
    });

    if (targetList === 'chain') {
      const chainItems = getItemsByList(state.items, 'chain');
      const insertIdx = findChainInsertIndex(chainItems, newItem.scheduledDate);
      chainItems.splice(insertIdx, 0, newItem);
      chainItems.forEach((it, idx) => { it.order = idx; });
      replaceChainItems(chainItems);
    } else {
      const poolItems = getItemsByList(state.items, 'pool');
      newItem.order = poolItems.length;
      state.items.push(newItem);
    }

    await persistState();
    closeModal(dom.addModal);
    ui.expandedCardId = newItem.id;
    renderAll();
    highlightCard(newItem.id);
    showToast('『' + newItem.title + '』を' + (targetList === 'chain' ? 'チェーン' : 'プール') + 'に追加しました');
  }

  async function insertPoolItemAtDate(itemId, dateStr) {
    const item = state.items.find(it => it.id === itemId);
    if (!item) return;

    item.list = 'chain';
    item.scheduledDate = dateStr;

    const chainItems = getItemsByList(state.items, 'chain').filter(it => it.id !== itemId);
    const insertIdx = findChainInsertIndex(chainItems, dateStr);
    chainItems.splice(insertIdx, 0, item);
    chainItems.forEach((it, idx) => { it.order = idx; });

    const others = state.items.filter(it => it.list !== 'chain' && it.id !== itemId);
    state.items = others.concat(chainItems);
    reindexList('pool');

    await persistState();
    closeModal(dom.poolPickerModal);
    ui.expandedCardId = item.id;
    renderAll();
    highlightCard(item.id);
    showToast('『' + item.title + '』を ' + formatShortDate(dateStr) + ' でチェーンへ挿入しました');
  }

  async function moveChainItem(fromIndex, toIndex) {
    const chainItems = getItemsByList(state.items, 'chain');
    const result = reorderChainWithRedistribution(chainItems, fromIndex, toIndex);
    if (!result.changed) return;

    replaceChainItems(result.items);
    await persistState();
    renderAll();

    if (result.redistributedCount > 0) {
      showToast('順序を変更しました（' + result.redistributedCount + '件の掲載予定日を再配分）');
    } else {
      showToast('順序を変更しました');
    }
  }

  async function movePoolCardToChainAt(itemId, insertIndex) {
    const item = state.items.find(it => it.id === itemId);
    if (!item || item.list !== 'pool') return;

    item.list = 'chain';
    const chainItems = getItemsByList(state.items, 'chain').filter(it => it.id !== itemId);
    const clampedIdx = Math.max(0, Math.min(insertIndex, chainItems.length));
    chainItems.splice(clampedIdx, 0, item);
    chainItems.forEach((it, idx) => { it.order = idx; });

    const others = state.items.filter(it => it.list !== 'chain' && it.id !== itemId);
    state.items = others.concat(chainItems);
    reindexList('pool');

    await persistState();
    renderAll();
    highlightCard(item.id);
    showToast('『' + item.title + '』をチェーンへ移動しました');
  }

  async function recordAnnouncement() {
    const chainDated = getItemsByList(state.items, 'chain').filter(it => Boolean(it.scheduledDate));
    if (chainDated.length === 0) {
      showToast('チェーンに掲載予定日が設定されたカードがありません', true);
      return;
    }

    openConfirmModal({
      title: '告知を記録',
      message:
        'チェーン内で掲載予定日が設定されている ' + chainDated.length + ' 件の現在の日付を告知日として保存します。\n' +
        '今後これらの日付がずれた場合、「告知日と不一致」バッジが表示されます。',
      okLabel: '告知を記録する',
      onConfirm: async () => {
        const nowIso = new Date().toISOString();
        chainDated.forEach(it => {
          it.announcedDate = it.scheduledDate;
        });
        state.lastAnnouncementAt = nowIso;
        await persistState();
        renderAll();
        showToast(chainDated.length + '件の掲載予定日を告知日として記録しました');
      }
    });
  }

  function highlightCards(cardIds) {
    const idList = Array.isArray(cardIds) ? cardIds.filter(Boolean) : [cardIds].filter(Boolean);
    if (idList.length === 0) return;
    const idSet = new Set(idList);

    requestAnimationFrame(() => {
      const cards = document.querySelectorAll('.card');
      let scrolled = false;
      cards.forEach(el => {
        if (!idSet.has(el.dataset.id)) return;
        const parentArchive = el.closest('details.archive-group');
        if (parentArchive) parentArchive.open = true;
        if (!scrolled) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          scrolled = true;
        }
        el.classList.remove('is-highlighted');
        void el.offsetWidth;
        el.classList.add('is-highlighted');
      });
    });
  }

  function highlightCard(cardId) {
    highlightCards([cardId]);
  }

  // ==================== Card Event Delegation ====================

  async function handleCardClick(e) {
    if (e.target.closest('[data-stop-toggle="1"]')) {
      return;
    }

    const cardEl = e.target.closest('.card');
    if (!cardEl) return;
    const itemId = cardEl.dataset.id;
    const item = state.items.find(it => it.id === itemId);
    if (!item) return;

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'toggle-expand') {
      ui.expandedCardId = ui.expandedCardId === itemId ? null : itemId;
      renderAll();
      return;
    }

    if (action === 'toggle-lock') {
      item.dateLocked = !item.dateLocked;
      await persistState();
      renderAll();
      showToast(item.dateLocked ? '日付をロックしました（再配分の対象外）' : '日付ロックを解除しました');
      return;
    }

    if (action === 'move-up' || action === 'move-down') {
      const chainItems = getItemsByList(state.items, 'chain');
      const idx = chainItems.findIndex(it => it.id === itemId);
      const targetIdx = action === 'move-up' ? idx - 1 : idx + 1;
      await moveChainItem(idx, targetIdx);
      return;
    }

    if (action === 'move-to-chain') {
      const chainItems = getItemsByList(state.items, 'chain');
      const insertIdx = findChainInsertIndex(chainItems, item.scheduledDate);
      await movePoolCardToChainAt(itemId, insertIdx);
      return;
    }

    if (action === 'move-to-pool') {
      item.list = 'pool';
      item.dateLocked = false;
      const poolItems = getItemsByList(state.items, 'pool');
      item.order = poolItems.length;
      reindexList('chain');
      await persistState();
      renderAll();
      showToast('『' + item.title + '』を未確定プールへ戻しました');
      return;
    }

    if (action === 'mark-published') {
      const monthKey = item.scheduledDate ? item.scheduledDate.slice(0, 7) : state.activeMonth;
      item.list = 'published';
      item.dateLocked = false;
      item.publishedAt = new Date().toISOString();
      item.publishedMonth = monthKey;
      ui.openArchiveMonths.add(monthKey);
      reindexList('chain');
      reindexList('published');
      await persistState();
      ui.expandedCardId = null;
      renderAll();
      highlightCard(item.id);
      showToast('『' + item.title + '』を公開済みに移行しました（手動補正）');
      return;
    }

    if (action === 'restore-to-chain') {
      item.list = 'chain';
      item.publishedAt = null;
      item.publishedMonth = null;
      const chainItems = getItemsByList(state.items, 'chain').filter(it => it.id !== item.id);
      const insertIdx = findChainInsertIndex(chainItems, item.scheduledDate);
      chainItems.splice(insertIdx, 0, item);
      chainItems.forEach((it, idx) => { it.order = idx; });
      const others = state.items.filter(it => it.list !== 'chain' && it.id !== item.id);
      state.items = others.concat(chainItems);
      reindexList('published');
      await persistState();
      renderAll();
      highlightCard(item.id);
      showToast('『' + item.title + '』をチェーンへ戻しました');
      return;
    }

    if (action === 'clear-field') {
      const field = actionEl.dataset.targetField;
      if (field === 'releaseDate' || field === 'scheduledDate') {
        item[field] = '';
        await persistState();
        renderAll();
      }
      return;
    }

    if (action === 'restore-announced') {
      if (item.announcedDate) {
        item.scheduledDate = item.announcedDate;
        await persistState();
        renderAll();
        showToast('掲載予定日を告知日（' + formatShortDate(item.announcedDate) + '）に戻しました');
      }
      return;
    }

    if (action === 'sync-announced') {
      item.announcedDate = item.scheduledDate || null;
      await persistState();
      renderAll();
      showToast('告知日を現在の掲載予定日に更新しました');
      return;
    }

    if (action === 'clear-announced') {
      item.announcedDate = null;
      await persistState();
      renderAll();
      showToast('告知記録を解除しました');
      return;
    }

    if (action === 'delete-card') {
      openConfirmModal({
        title: 'カードを削除',
        message: '『' + item.title + '』を削除しますか？\nこの操作は取り消せません。',
        okLabel: '削除する',
        danger: true,
        onConfirm: async () => {
          const listName = item.list;
          state.items = state.items.filter(it => it.id !== itemId);
          reindexList(listName);
          if (ui.expandedCardId === itemId) ui.expandedCardId = null;
          await persistState();
          renderAll();
          showToast('『' + item.title + '』を削除しました');
        }
      });
    }
  }

  function handleCardKeydown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      const summary = e.target.closest('.card-summary');
      if (summary && e.target === summary) {
        e.preventDefault();
        summary.click();
      }
    }
    if (e.key === 'Enter' && e.target.matches('.detail-input')) {
      e.target.blur();
    }
  }

  async function handleCardInput(e) {
    const fieldEl = e.target.closest('[data-field]');
    if (!fieldEl) return;
    const cardEl = fieldEl.closest('.card');
    if (!cardEl) return;
    const item = state.items.find(it => it.id === cardEl.dataset.id);
    if (!item) return;

    const field = fieldEl.dataset.field;
    if (field === 'title' || field === 'creator' || field === 'draftFile' || field === 'memo') {
      const val = fieldEl.value;
      if (field === 'title') {
        if (val.trim()) {
          item.title = val.trim();
          const titleNode = cardEl.querySelector('[data-role="card-title"]');
          if (titleNode) titleNode.textContent = item.title;
        }
      } else {
        item[field] = val.trim();
        if (field === 'draftFile') {
          const slot = cardEl.querySelector('[data-role="draft-link-slot"]');
          if (slot) {
            slot.innerHTML = item.draftFile
              ? '<a class="action-btn is-draft" href="' + escapeHtml(DRAFT_EDITOR_BASE + encodeURIComponent(item.draftFile)) +
                '" target="_blank" rel="noopener noreferrer">📝 原稿を開く</a>'
              : '';
          }
        }
      }
      await persistState();
    }
  }

  async function handleCardChange(e) {
    const fieldEl = e.target.closest('[data-field]');
    if (!fieldEl) return;
    const cardEl = fieldEl.closest('.card');
    if (!cardEl) return;
    const item = state.items.find(it => it.id === cardEl.dataset.id);
    if (!item) return;

    const field = fieldEl.dataset.field;
    const val = fieldEl.value.trim();

    if (field === 'title') {
      if (!val) {
        fieldEl.value = item.title;
        showToast('作品名は空にできません', true);
        return;
      }
      item.title = val;
    } else if (field === 'genre' || field === 'releaseDate' || field === 'scheduledDate' || field === 'creator' || field === 'draftFile' || field === 'memo') {
      item[field] = val;
      if (field === 'scheduledDate' && item.list === 'published' && val) {
        item.publishedMonth = val.slice(0, 7);
      }
    }

    await persistState();
    renderAll();
  }

  // ==================== Drag and Drop ====================

  function clearDropIndicators() {
    document.querySelectorAll('.is-drop-before, .is-drop-after, .is-drag-over-list').forEach(el => {
      el.classList.remove('is-drop-before', 'is-drop-after', 'is-drag-over-list');
    });
  }

  function bindDragAndDrop() {
    document.addEventListener('dragstart', e => {
      if (e.target.closest('a, input, select, button')) return;
      const cardEl = e.target.closest('.card');
      if (!cardEl || cardEl.getAttribute('draggable') !== 'true') return;

      const sourceList = cardEl.dataset.list;
      if (sourceList !== 'chain' && sourceList !== 'pool') return;

      ui.dragState = {
        itemId: cardEl.dataset.id,
        sourceList: sourceList,
        sourceIndex: parseInt(cardEl.dataset.index, 10)
      };

      cardEl.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', cardEl.dataset.id);
      }
    });

    document.addEventListener('dragend', () => {
      document.querySelectorAll('.card.is-dragging').forEach(el => el.classList.remove('is-dragging'));
      clearDropIndicators();
      ui.dragState = null;
    });

    dom.chainList.addEventListener('dragover', e => {
      if (!ui.dragState) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

      clearDropIndicators();

      const targetCard = e.target.closest('.card[data-list="chain"]');
      if (targetCard) {
        if (targetCard.dataset.id === ui.dragState.itemId) return;
        const rect = targetCard.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        targetCard.classList.add(isAfter ? 'is-drop-after' : 'is-drop-before');
      } else {
        dom.chainList.classList.add('is-drag-over-list');
      }
    });

    dom.chainList.addEventListener('dragleave', e => {
      if (!dom.chainList.contains(e.relatedTarget)) {
        clearDropIndicators();
      }
    });

    dom.chainList.addEventListener('drop', async e => {
      if (!ui.dragState) return;
      e.preventDefault();

      const drag = ui.dragState;
      const targetCard = e.target.closest('.card[data-list="chain"]');
      const chainItems = getItemsByList(state.items, 'chain');

      let insertPos = chainItems.length;
      if (targetCard) {
        const targetIndex = parseInt(targetCard.dataset.index, 10);
        const rect = targetCard.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        insertPos = isAfter ? targetIndex + 1 : targetIndex;
      }

      clearDropIndicators();
      ui.dragState = null;

      if (drag.sourceList === 'chain') {
        const fromIndex = chainItems.findIndex(it => it.id === drag.itemId);
        if (fromIndex === -1) return;
        const toIndex = fromIndex < insertPos ? insertPos - 1 : insertPos;
        await moveChainItem(fromIndex, toIndex);
      } else if (drag.sourceList === 'pool') {
        await movePoolCardToChainAt(drag.itemId, insertPos);
      }
    });
  }

  // ==================== Event Wiring ====================

  function bindEvents() {
    // Month navigation
    dom.prevMonthBtn.addEventListener('click', async () => {
      state.activeMonth = shiftMonth(state.activeMonth, -1);
      ui.openArchiveMonths.add(state.activeMonth);
      await persistState();
      renderAll();
    });

    dom.nextMonthBtn.addEventListener('click', async () => {
      state.activeMonth = shiftMonth(state.activeMonth, 1);
      ui.openArchiveMonths.add(state.activeMonth);
      await persistState();
      renderAll();
    });

    // Density toggle
    [dom.densityCompactBtn, dom.densityNormalBtn].forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextDensity = btn.dataset.density;
        if (state.density === nextDensity) return;
        state.density = nextDensity;
        await persistState();
        renderAll();
      });
    });

    // Record announcement
    dom.recordAnnounceBtn.addEventListener('click', recordAnnouncement);

    // Add work modal triggers
    dom.openAddModalBtn.addEventListener('click', () => openAddModal({ targetList: 'chain' }));
    dom.quickAddChainBtn.addEventListener('click', () => openAddModal({ targetList: 'chain' }));
    dom.quickAddPoolBtn.addEventListener('click', () => openAddModal({ targetList: 'pool' }));
    dom.addWorkForm.addEventListener('submit', handleAddWorkSubmit);

    // Utility menu: Export / Import / Reset
    dom.exportJsonBtn.addEventListener('click', () => {
      dom.utilityMenu.open = false;
      const jsonText = Data.exportJSON(state);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'monthly-scheduler-' + state.activeMonth + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('JSONファイルを書き出しました');
    });

    dom.importJsonBtn.addEventListener('click', () => {
      dom.utilityMenu.open = false;
      dom.importFileInput.value = '';
      dom.importFileInput.click();
    });

    dom.importFileInput.addEventListener('change', async () => {
      const file = dom.importFileInput.files && dom.importFileInput.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        state = await Data.importJSON(text);
        ui.expandedCardId = null;
        ui.openArchiveMonths.add(state.activeMonth);
        renderAll();
        showToast('JSONデータを読み込みました');
      } catch (err) {
        showToast('JSONの読み込みに失敗しました: ' + (err && err.message ? err.message : ''), true);
      }
    });

    dom.resetSeedBtn.addEventListener('click', () => {
      dom.utilityMenu.open = false;
      openConfirmModal({
        title: '初期データに戻す',
        message: '現在の保存データを破棄し、2026年12月のシードデータへ初期化します。よろしいですか？',
        okLabel: '初期化する',
        danger: true,
        onConfirm: async () => {
          state = await Data.resetToSeed();
          ui.expandedCardId = null;
          ui.openArchiveMonths = new Set([state.activeMonth]);
          renderAll();
          showToast('初期データに戻しました');
        }
      });
    });

    // Fulfillment strip clicks
    dom.fulfillmentStrip.addEventListener('click', e => {
      const cell = e.target.closest('.strip-cell');
      if (!cell) return;
      const dateStr = cell.dataset.date;
      if (cell.dataset.empty === '1') {
        openPoolPickerModal(dateStr);
      } else if (cell.dataset.itemIds) {
        highlightCards(cell.dataset.itemIds.split(','));
      }
    });

    // Pool filter controls
    dom.poolSearchInput.addEventListener('input', () => {
      ui.poolSearch = dom.poolSearchInput.value;
      renderPoolColumn();
    });

    dom.poolGenreFilter.addEventListener('change', () => {
      ui.poolGenre = dom.poolGenreFilter.value;
      renderPoolColumn();
    });

    // Pool picker modal controls
    dom.pickerSearchInput.addEventListener('input', () => {
      ui.pickerSearch = dom.pickerSearchInput.value;
      renderPoolPickerList();
    });

    dom.pickerGenreFilter.addEventListener('change', () => {
      ui.pickerGenre = dom.pickerGenreFilter.value;
      renderPoolPickerList();
    });

    dom.pickerList.addEventListener('click', async e => {
      const btn = e.target.closest('.picker-item');
      if (!btn || !ui.pickerDate) return;
      await insertPoolItemAtDate(btn.dataset.pickId, ui.pickerDate);
    });

    dom.pickerCreateNewBtn.addEventListener('click', () => {
      const targetDate = ui.pickerDate;
      closeModal(dom.poolPickerModal);
      openAddModal({ targetList: 'chain', scheduledDate: targetDate });
    });

    // Archive accordion state tracking
    dom.publishedArchive.addEventListener('toggle', e => {
      const details = e.target.closest('details[data-archive-month]');
      if (!details) return;
      const mk = details.dataset.archiveMonth;
      if (details.open) ui.openArchiveMonths.add(mk);
      else ui.openArchiveMonths.delete(mk);
    }, true);

    // Card delegation across all 3 columns
    [dom.poolList, dom.chainList, dom.publishedArchive].forEach(container => {
      container.addEventListener('click', handleCardClick);
      container.addEventListener('keydown', handleCardKeydown);
      container.addEventListener('input', handleCardInput);
      container.addEventListener('change', handleCardChange);
    });

    // Confirm modal button
    dom.confirmOkBtn.addEventListener('click', async () => {
      const cb = ui.confirmCallback;
      ui.confirmCallback = null;
      closeModal(dom.confirmModal);
      if (typeof cb === 'function') {
        await cb();
      }
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = document.getElementById(btn.dataset.closeModal);
        if (modal) closeModal(modal);
      });
    });

    [dom.addModal, dom.poolPickerModal, dom.confirmModal].forEach(backdrop => {
      backdrop.addEventListener('click', e => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // Escape key closes modals and utility menu
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        [dom.confirmModal, dom.poolPickerModal, dom.addModal].forEach(m => {
          if (!m.hidden) closeModal(m);
        });
        if (dom.utilityMenu.open) dom.utilityMenu.open = false;
      }
    });

    // Click outside closes utility menu
    document.addEventListener('click', e => {
      if (dom.utilityMenu.open && !dom.utilityMenu.contains(e.target)) {
        dom.utilityMenu.open = false;
      }
    });

    bindDragAndDrop();
  }

  // ==================== Bootstrap ====================

  async function init() {
    cacheDom();
    populateGenreSelects();
    bindEvents();
    state = await Data.load();
    ui.openArchiveMonths.add(state.activeMonth);
    renderAll();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', init);
  }

  // テストやデバッグ用に純粋ロジックを公開
  global.SchedulerLogic = {
    reorderChainWithRedistribution: reorderChainWithRedistribution,
    findChainInsertIndex: findChainInsertIndex,
    buildScheduledDateCounts: buildScheduledDateCounts,
    isAnnouncementMismatch: isAnnouncementMismatch
  };
})(typeof window !== 'undefined' ? window : globalThis);
