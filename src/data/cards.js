/**
 * Balanced 2-Player Alchemy Card Dataset (54 Recipes + 6 Patrons).
 * Strictly honors SPEC.md Section 5 contracts.
 */

export const GEM_COLORS = ['R', 'B', 'G', 'W', 'P'];
export const ALL_TOKENS = ['R', 'B', 'G', 'W', 'P', 'Y'];

export const GEM_META = {
  R: { id: 'R', name: 'Hỏa Tinh', short: 'Hỏa', color: '#ef4444' },
  B: { id: 'B', name: 'Giọt Sương', short: 'Sương', color: '#3b82f6' },
  G: { id: 'G', name: 'Thảo Dược', short: 'Thảo', color: '#22c55e' },
  W: { id: 'W', name: 'Bụi Trăng', short: 'Trăng', color: '#cbd5e1' },
  P: { id: 'P', name: 'Đá Cổ', short: 'Đá Cổ', color: '#a855f7' },
  Y: { id: 'Y', name: 'Tinh Chất Vàng', short: 'Vàng', color: '#facc15' }
};

function makeCard(id, tier, name, bonus, points, cost, iconType) {
  return Object.freeze({
    id,
    tier,
    name,
    bonus,
    points,
    cost: Object.freeze({ R: 0, B: 0, G: 0, W: 0, P: 0, ...cost }),
    iconType
  });
}

// 24 Tier-1 Recipes (0-1 Prestige Points, low cost for engine building)
export const TIER1_CARDS = Object.freeze([
  // Red bonus (5)
  makeCard('t1_r1', 1, 'Bình Lửa Nhỏ', 'R', 0, { B: 2, G: 1 }, 'potion'),
  makeCard('t1_r2', 1, 'Tro Phượng Hoàng', 'R', 0, { B: 1, G: 1, W: 1, P: 1 }, 'crystal'),
  makeCard('t1_r3', 1, 'Cuộn Giấy Cháy', 'R', 0, { W: 2, B: 1 }, 'scroll'),
  makeCard('t1_r4', 1, 'Dầu Nóng Lò Rèn', 'R', 0, { G: 3 }, 'elixir'),
  makeCard('t1_r5', 1, 'Huyết Đan Sơ Cấp', 'R', 1, { W: 4 }, 'potion'),
  // Blue bonus (5)
  makeCard('t1_b1', 1, 'Sương Mai Thuần', 'B', 0, { W: 1, P: 2 }, 'potion'),
  makeCard('t1_b2', 1, 'Giọt Băng Lạnh', 'B', 0, { R: 1, G: 2, W: 1 }, 'crystal'),
  makeCard('t1_b3', 1, 'Mực Thủy Triều', 'B', 0, { P: 3 }, 'scroll'),
  makeCard('t1_b4', 1, 'Nhẫn Biển Xanh', 'B', 0, { R: 1, G: 1, W: 1, P: 1 }, 'ring'),
  makeCard('t1_b5', 1, 'Nước Thánh Cổ', 'B', 1, { R: 4 }, 'elixir'),
  // Green bonus (5)
  makeCard('t1_g1', 1, 'Lá Trị Thương', 'G', 0, { R: 1, B: 1, W: 1 }, 'potion'),
  makeCard('t1_g2', 1, 'Rễ Cây Cổ Thụ', 'G', 0, { W: 2, B: 1 }, 'crystal'),
  makeCard('t1_g3', 1, 'Mật Rừng Sâu', 'G', 0, { R: 2, P: 2 }, 'elixir'),
  makeCard('t1_g4', 1, 'Bùa Lá Xanh', 'G', 0, { B: 3 }, 'scroll'),
  makeCard('t1_g5', 1, 'Tinh Dầu Đại Ngàn', 'G', 1, { P: 4 }, 'potion'),
  // White bonus (5)
  makeCard('t1_w1', 1, 'Bột Ánh Trăng', 'W', 0, { G: 2, P: 1 }, 'crystal'),
  makeCard('t1_w2', 1, 'Phấn Tuyết Bạc', 'W', 0, { R: 1, B: 1, G: 1, P: 1 }, 'potion'),
  makeCard('t1_w3', 1, 'Giấy Nguyệt Quang', 'W', 0, { B: 2, P: 2 }, 'scroll'),
  makeCard('t1_w4', 1, 'Hạt Sương Trắng', 'W', 0, { R: 3 }, 'elixir'),
  makeCard('t1_w5', 1, 'Mảnh Sao Băng', 'W', 1, { G: 4 }, 'relic'),
  // Purple bonus (4)
  makeCard('t1_p1', 1, 'Tinh Thể Tím', 'P', 0, { R: 2, G: 1 }, 'crystal'),
  makeCard('t1_p2', 1, 'Hương Hư Vô', 'P', 0, { W: 2, G: 2 }, 'potion'),
  makeCard('t1_p3', 1, 'Nhẫn Huyền Bí', 'P', 0, { R: 1, B: 2, W: 1 }, 'ring'),
  makeCard('t1_p4', 1, 'Hồn Thạch Ngầm', 'P', 1, { B: 4 }, 'relic')
]);

// 18 Tier-2 Recipes (1-3 Prestige Points, mid-game engine & points)
export const TIER2_CARDS = Object.freeze([
  makeCard('t2_r1', 2, 'Lò Luyện Hỏa Long', 'R', 1, { W: 2, R: 2, P: 3 }, 'relic'),
  makeCard('t2_r2', 2, 'Bình Nham Thạch', 'R', 2, { W: 3, P: 5 }, 'potion'),
  makeCard('t2_r3', 2, 'Huyết Long Đan', 'R', 3, { R: 6 }, 'elixir'),
  makeCard('t2_r4', 2, 'Nhẫn Phượng Hoàng', 'R', 2, { B: 1, G: 4, W: 2 }, 'ring'),

  makeCard('t2_b1', 2, 'Suối Bất Tử', 'B', 1, { B: 2, G: 2, R: 3 }, 'elixir'),
  makeCard('t2_b2', 2, 'Sách Hải Vương', 'B', 2, { W: 5, B: 3 }, 'scroll'),
  makeCard('t2_b3', 2, 'Ngọc Đại Dương', 'B', 3, { B: 6 }, 'crystal'),
  makeCard('t2_b4', 2, 'Lọ Băng Vĩnh Cửu', 'B', 2, { G: 1, R: 4, W: 2 }, 'potion'),

  makeCard('t2_g1', 2, 'Hạt Giống Thần', 'G', 1, { W: 3, G: 2, R: 3 }, 'relic'),
  makeCard('t2_g2', 2, 'Thuốc Tái Sinh', 'G', 2, { B: 5, G: 3 }, 'potion'),
  makeCard('t2_g3', 2, 'Trái Tim Rừng Già', 'G', 3, { G: 6 }, 'crystal'),
  makeCard('t2_g4', 2, 'Cuộn Chú Mộc Thần', 'G', 2, { W: 4, B: 2, P: 1 }, 'scroll'),

  makeCard('t2_w1', 2, 'Gương Nguyệt Thực', 'W', 1, { G: 3, R: 2, P: 2 }, 'relic'),
  makeCard('t2_w2', 2, 'Chén Nhật Thực', 'W', 2, { R: 5, P: 3 }, 'elixir'),
  makeCard('t2_w3', 2, 'Vương Thạch Bạch', 'W', 3, { W: 6 }, 'crystal'),

  makeCard('t2_p1', 2, 'Lăng Kính Hư Vô', 'P', 1, { W: 3, B: 2, G: 2 }, 'crystal'),
  makeCard('t2_p2', 2, 'Nhẫn Khế Ước Cổ', 'P', 2, { G: 5, R: 3 }, 'ring'),
  makeCard('t2_p3', 2, 'Hắc Tinh Cầu', 'P', 3, { P: 6 }, 'relic')
]);

// 12 Tier-3 Recipes (3-5 Prestige Points, endgame finishers)
export const TIER3_CARDS = Object.freeze([
  makeCard('t3_r1', 3, 'Hòn Đá Triết Gia', 'R', 4, { G: 7 }, 'relic'),
  makeCard('t3_r2', 3, 'Lửa Khởi Nguyên', 'R', 5, { G: 7, R: 3 }, 'elixir'),
  makeCard('t3_r3', 3, 'Cổ Thư Thái Dương', 'R', 3, { W: 3, B: 5, G: 3, P: 3 }, 'scroll'),

  makeCard('t3_b1', 3, 'Thủy Tinh Thời Gian', 'B', 4, { W: 7 }, 'crystal'),
  makeCard('t3_b2', 3, 'Nước Mắt Thần Biển', 'B', 5, { W: 7, B: 3 }, 'potion'),

  makeCard('t3_g1', 3, 'Cây Thế Giới', 'G', 4, { B: 7 }, 'relic'),
  makeCard('t3_g2', 3, 'Mật Trường Sinh', 'G', 5, { B: 7, G: 3 }, 'elixir'),

  makeCard('t3_w1', 3, 'Vương Miện Tinh Vân', 'W', 4, { P: 7 }, 'relic'),
  makeCard('t3_w2', 3, 'Ánh Sáng Vĩnh Hằng', 'W', 5, { P: 7, W: 3 }, 'ring'),
  makeCard('t3_w3', 3, 'Thánh Thư Ngân Hà', 'W', 3, { B: 3, G: 3, R: 5, P: 3 }, 'scroll'),

  makeCard('t3_p1', 3, 'Lõi Vũ Trụ', 'P', 4, { R: 7 }, 'crystal'),
  makeCard('t3_p2', 3, 'Nhẫn Chúa Tể Cổ Đại', 'P', 5, { R: 7, P: 3 }, 'ring')
]);

// 6 Unique Alchemist Patrons (+3 Prestige Points each)
export const PATRONS = Object.freeze([
  Object.freeze({ id: 'p_flame', name: 'Đại Pháp Sư Lửa', accent: 'R', points: 3, req: Object.freeze({ R: 4, G: 4 }) }),
  Object.freeze({ id: 'p_tide', name: 'Nữ Hoàng Thủy Triều', accent: 'B', points: 3, req: Object.freeze({ B: 4, W: 4 }) }),
  Object.freeze({ id: 'p_forest', name: 'Hiền Giả Đại Ngàn', accent: 'G', points: 3, req: Object.freeze({ G: 4, B: 4 }) }),
  Object.freeze({ id: 'p_moon', name: 'Nhà Chiêm Tinh Trăng', accent: 'W', points: 3, req: Object.freeze({ W: 3, B: 3, P: 3 }) }),
  Object.freeze({ id: 'p_void', name: 'Chủ Nhân Hư Vô', accent: 'P', points: 3, req: Object.freeze({ P: 3, R: 3, W: 3 }) }),
  Object.freeze({ id: 'p_tri', name: 'Bậc Thầy Ngũ Hành', accent: 'Y', points: 3, req: Object.freeze({ R: 3, G: 3, B: 3 }) })
]);
