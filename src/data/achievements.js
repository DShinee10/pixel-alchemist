/**
 * Achievement definitions + pure per-game tracking for Pixel Alchemist.
 * Only games against a bot count; the human is always player 0 there.
 * Storage and display live in src/ui/app.js.
 */

import { GEM_COLORS } from './cards.js';
import { GAME_EVENTS } from '../engine/events.js';

const HUMAN = 0;
const BOT = 1;

export const FAST_WIN_ROUNDS = 23;
export const LANDSLIDE_MARGIN = 6;
export const COMEBACK_DEFICIT = 5;
export const PATRON_GOAL = 3;

/**
 * Facts about the current game that the final state alone cannot tell.
 * `seenEvents` (World Event ids) is the one part that carries over between games.
 */
export function createGameRecord(seenEvents = []) {
  return { reserves: 0, freeCrafts: 0, bestCraft: 0, hintsUsed: 0, worstDeficit: 0, seenEvents: [...seenEvents] };
}

export function recordWorldEvent(record, eventId) {
  if (record.seenEvents.includes(eventId)) return record;
  return { ...record, seenEvents: [...record.seenEvents, eventId] };
}

/** Fold the events of one applied action into the record. */
export function recordEvents(record, state, events) {
  const next = { ...record };
  for (const ev of events) {
    if (ev.playerIndex !== HUMAN) continue;
    if (ev.type === 'RESERVE_MARKET' || ev.type === 'RESERVE_DECK') next.reserves += 1;
    if (ev.type === 'CRAFT') {
      next.bestCraft = Math.max(next.bestCraft, ev.card.points);
      if (Object.values(ev.payment).every(amount => amount === 0)) next.freeCrafts += 1;
    }
  }
  next.worstDeficit = Math.max(next.worstDeficit, state.players[BOT].points - state.players[HUMAN].points);
  return next;
}

const won = state => state.phase === 'GAME_OVER' && state.winnerIndex === HUMAN;
const margin = state => state.players[HUMAN].points - state.players[BOT].points;

/** `icon` is a sprite key resolved by getIconSprite() in pixelSprites.js. */
export const ACHIEVEMENTS = Object.freeze([
  { id: 'first_win', name: 'Mẻ Thuốc Đầu Tay', desc: 'Thắng một ván đấu Bot.', icon: 'trophy', earned: (r, s) => won(s) },
  { id: 'beat_archmage', name: 'Hạ Đại Pháp Sư', desc: 'Thắng Bot Đại Pháp Sư.', icon: 'hat', earned: (r, s) => won(s) && s.difficulty === 'archmage' },
  { id: 'no_hint', name: 'Tự Lực Cánh Sinh', desc: 'Thắng Bot Đại Pháp Sư mà không dùng gợi ý.', icon: 'bulb', earned: (r, s) => won(s) && s.difficulty === 'archmage' && r.hintsUsed === 0 },
  { id: 'no_reserve', name: 'Không Cần Giữ Chỗ', desc: 'Thắng mà không giữ thẻ nào.', icon: 'stall', earned: (r, s) => won(s) && r.reserves === 0 },
  { id: 'fast_win', name: 'Tốc Hành', desc: `Thắng trong ${FAST_WIN_ROUNDS} vòng trở xuống.`, icon: 'bolt', earned: (r, s) => won(s) && s.turnNumber <= FAST_WIN_ROUNDS },
  { id: 'landslide', name: 'Áp Đảo', desc: `Thắng cách biệt từ ${LANDSLIDE_MARGIN} điểm.`, icon: 'scales', earned: (r, s) => won(s) && margin(s) >= LANDSLIDE_MARGIN },
  { id: 'comeback', name: 'Lội Ngược Dòng', desc: `Thắng sau khi từng bị dẫn ${COMEBACK_DEFICIT} điểm.`, icon: 'swap', earned: (r, s) => won(s) && r.worstDeficit >= COMEBACK_DEFICIT },
  { id: 'patrons', name: 'Bạn Của Bậc Thầy', desc: `Mời được ${PATRON_GOAL} Bậc Thầy trong một ván.`, icon: 'crown', earned: (r, s) => s.players[HUMAN].patrons.length >= PATRON_GOAL },
  { id: 'masterpiece', name: 'Kiệt Tác', desc: 'Chế tạo một công thức 5 điểm.', icon: 'star', earned: r => r.bestCraft >= 5 },
  { id: 'free_craft', name: 'Không Tốn Một Viên', desc: 'Chế tạo thẻ hoàn toàn nhờ giảm giá.', icon: 'flask', earned: r => r.freeCrafts > 0 },
  { id: 'rainbow', name: 'Ngũ Hành Hội Tụ', desc: 'Có ít nhất 2 giảm giá vĩnh viễn ở cả 5 màu.', icon: 'rainbow', earned: (r, s) => GEM_COLORS.every(c => s.players[HUMAN].bonuses[c] >= 2) },
  { id: 'all_events', name: 'Nhân Chứng Vạn Biến', desc: `Gặp đủ ${GAME_EVENTS.length} loại sự kiện (cộng dồn các ván).`, icon: 'dice', earned: r => r.seenEvents.length >= GAME_EVENTS.length, progress: r => `${r.seenEvents.length}/${GAME_EVENTS.length}` }
].map(Object.freeze));

/** Ids of every achievement whose condition holds right now. */
export function getEarnedAchievements(record, state) {
  if (state.mode !== 'bot') return [];
  return ACHIEVEMENTS.filter(a => a.earned(record, state)).map(a => a.id);
}
