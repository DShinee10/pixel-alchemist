/**
 * Procedural 2D Pixel Art Sprite Renderer for Pixel Alchemist.
 * Generates crisp data-URL sprites (16x16 and 24x24) with zero external assets.
 */

const _spriteCache = new Map();

function renderMatrixToDataURL(matrix, palette, scale = 4) {
  const h = matrix.length;
  const w = matrix[0].length;
  // Always render onto a square canvas (art centred) so that non-square
  // matrices are never stretched by square <img> boxes.
  const size = Math.max(w, h);
  const offsetX = Math.floor((size - w) / 2);
  const offsetY = Math.floor((size - h) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = matrix[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect((x + offsetX) * scale, (y + offsetY) * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

export const GEM_PALETTES = {
  R: { '1': '#450a0a', '2': '#b91c1c', '3': '#ef4444', '4': '#fca5a5', '5': '#fff1f2' },
  B: { '1': '#172554', '2': '#1d4ed8', '3': '#3b82f6', '4': '#93c5fd', '5': '#eff6ff' },
  G: { '1': '#052e16', '2': '#15803d', '3': '#22c55e', '4': '#86efac', '5': '#f0fdf4' },
  W: { '1': '#334155', '2': '#94a3b8', '3': '#cbd5e1', '4': '#f1f5f9', '5': '#ffffff' },
  P: { '1': '#3b0764', '2': '#7e22ce', '3': '#a855f7', '4': '#d8b4fe', '5': '#faf5ff' },
  Y: { '1': '#713f12', '2': '#ca8a04', '3': '#facc15', '4': '#fef08a', '5': '#ffffff' }
};

const GEM_MATRICES = {
  // Fire Ember (flame crystal)
  R: [
    '......11........',
    '.....1331.......',
    '....134431......',
    '...13455431.....',
    '..1234554321....',
    '..1234444321....',
    '.122334433221...',
    '.122333333221...',
    '.122233332221...',
    '..1222332221....',
    '...12222221.....',
    '....112211......',
    '......11........'
  ],
  // Aqua Dew (teardrop)
  B: [
    '.......1........',
    '......131.......',
    '.....13431......',
    '....1345431.....',
    '...123454321....',
    '..12344333221...',
    '..12343333221...',
    '.1223333332221..',
    '.1223333332221..',
    '..12223332221...',
    '...122222221....',
    '....1122211.....',
    '......111.......'
  ],
  // Forest Herb (leaf)
  G: [
    '..........111...',
    '........113431..',
    '......11345431..',
    '.....134443321..',
    '....134333221...',
    '...134332221....',
    '..133322221.....',
    '..12322211......',
    '.1222211........',
    '.12211..........',
    '1211............',
    '11..............',
    '................'
  ],
  // Moon Dust (crescent gem)
  W: [
    '.....11111......',
    '...113454311....',
    '..134554321.....',
    '.134543211......',
    '.1344321........',
    '1234321.........',
    '1234321.........',
    '12344321........',
    '.123443211......',
    '.1223443211.....',
    '..12233332211...',
    '...112222211....',
    '.....11111......'
  ],
  // Arcane Crystal (hexagonal shard)
  P: [
    '......111.......',
    '.....13431......',
    '....1345431.....',
    '...134554321....',
    '..12344433221...',
    '..12333333221...',
    '..12333333221...',
    '..12233332221...',
    '...122332221....',
    '....1222221.....',
    '.....12221......',
    '......121.......',
    '.......1........'
  ],
  // Gold Wild (alchemist star coin)
  Y: [
    '....1111111.....',
    '..11344444311...',
    '.1345544433321..',
    '.1345433332221..',
    '134433454322221.',
    '134334555432221.',
    '134334555432221.',
    '134333454322221.',
    '123333333322221.',
    '.1233333322221..',
    '.1222222222221..',
    '..11222222211...',
    '....1111111.....'
  ]
};

const ICON_MATRICES = {
  potion: [
    '.....111111.....',
    '.....1cccc1.....',
    '......1111......',
    '......1gg1......',
    '.....1g55g1.....',
    '....1g3443g1....',
    '...1g345433g1...',
    '..1g33443332g1..',
    '..1g33333322g1..',
    '..1g23333222g1..',
    '...1g222222g1...',
    '....11222211....',
    '......1111......'
  ],
  crystal: [
    '.......11.......',
    '......1451......',
    '.....134531.....',
    '....13454321....',
    '...1344433221...',
    '..123433332221..',
    '..123333332221..',
    '...1233332221...',
    '....12232221....',
    '.....122221.....',
    '......1221......',
    '.......11.......',
    '................'
  ],
  scroll: [
    '...1111111111...',
    '..1ccppppppcc1..',
    '..111pppppp111..',
    '....1p3333p1....',
    '....1pppppp1....',
    '....1p2222p1....',
    '....1pppppp1....',
    '....1p3333p1....',
    '....1pppppp1....',
    '..111pppppp111..',
    '..1ccppppppcc1..',
    '...1111111111...',
    '................'
  ],
  elixir: [
    '......1111......',
    '......1cc1......',
    '.....11gg11.....',
    '....1g3443g1....',
    '...1g345432g1...',
    '...1g344332g1...',
    '....1g3332g1....',
    '...1g333322g1...',
    '..1g33443322g1..',
    '..1g23333222g1..',
    '...1g222222g1...',
    '....11222211....',
    '......1111......'
  ],
  relic: [
    '.......11.......',
    '......1yy1......',
    '....11y44y11....',
    '...1y345432y1...',
    '..1y34554322y1..',
    '..1y34443322y1..',
    '...1y233322y1...',
    '....11y22y11....',
    '......1yy1......',
    '.....1yyyy1.....',
    '....1yccccy1....',
    '....11111111....',
    '................'
  ],
  ring: [
    '......1111......',
    '.....134531.....',
    '.....123421.....',
    '....11y22y11....',
    '...1yy1111yy1...',
    '..1y5y....1yy1..',
    '..1yy1....1yy1..',
    '..1yy1....1yy1..',
    '..1yy1....1yy1..',
    '...1yy1111yy1...',
    '....11yyyy11....',
    '......1111......',
    '................'
  ]
};

// =========================================================================
// PATRON PORTRAITS (24x24)
// Each portrait is authored as a 12-column left half (mirrored at runtime)
// plus asymmetric overlays (staffs, tridents, orbs): [x, y, 'pixels'].
// =========================================================================
const PORTRAIT_PALETTE = {
  k: '#150f24', // outline
  s: '#fcd9b6', S: '#dfa477', c: '#f59a9a', m: '#b4455a', e: '#1e1b2e',
  w: '#f8fafc', W: '#b9c4d6',
  y: '#facc15', Y: '#b7791f', h: '#fef9c3',
  n: '#a16b3a', N: '#6b4320',
  o: '#f97316', O: '#c2410c', f: '#fbbf24',
  u: '#a5f3ec', t: '#2dd4bf', T: '#0f8478',
  d: '#1e2a4a', D: '#2f4374', q: '#5470b8',
  H: '#2f2440', J: '#5a4a75',
  v: '#07040f',
  // Fixed elemental colors for the Five-Elements master's orbiting orbs
  a: '#ef4444', b: '#3b82f6', g: '#22c55e', l: '#e2e8f0', p: '#a855f7'
};

/** Repeat one overlay strip down a column range (used for staff shafts). */
function shaft(x, fromY, toY, pixels) {
  const strips = [];
  for (let y = fromY; y <= toY; y++) strips.push([x, y, pixels]);
  return strips;
}

const PATRON_PORTRAITS = {
  // Đại Pháp Sư Lửa — pointed ember hat, blazing beard, flame staff
  R: {
    half: [
      '............',
      '...........4',
      '..........k3',
      '.........k34',
      '.........k23',
      '........k233',
      '........k233',
      '.......k2333',
      '.......kYyyh',
      '....kkkkYyyy',
      '...k22233333',
      '....kkkkkkkk',
      '......kOOOss',
      '......kssess',
      '......kOssSS',
      '......kooooo',
      '.....kkoofoo',
      '...kk2koofof',
      '..k332koooff',
      '.k3332kOooof',
      '.k33322kOoof',
      'k333322kOooo',
      'k3333222kOoo',
      'k33332222kOo'
    ],
    overlay: [
      [9, 0, '4'], [9, 1, '54'], [10, 2, '4'],
      [21, 0, 'o'], [20, 1, 'of'], [20, 2, 'ffo'], [19, 3, 'offho'], [19, 4, 'ofhfo'], [20, 5, 'off'],
      [20, 6, 'YyY'], ...shaft(20, 7, 23, 'knk')
    ]
  },
  // Nữ Hoàng Thủy Triều — pearl crown, long tidal hair, golden trident
  B: {
    half: [
      '...........5',
      '.......y...y',
      '.......yy.yy',
      '.......y3yy5',
      '.......YYYYY',
      '......kuuttt',
      '.....kuttttt',
      '....kutttttt',
      '....kuttTTss',
      '....kutTssss',
      '....kutTsess',
      '....kutTsess',
      '...kuttTcsss',
      '...kutTTsssm',
      '...kutttTsss',
      '..kuttTkkkSS',
      '..kuttTk5y5y',
      '..kutTk2y5yy',
      '.kuttTk33443',
      '.kutTk343334',
      '.kutTk333433',
      'kuttTk334333',
      'kuttk3333343',
      'kutTk3343333'
    ],
    overlay: [
      [19, 1, 'h.h.h'], [19, 2, 'y.y.y'], [19, 3, 'y.y.y'], [19, 4, 'yyyyy'], [20, 5, 'YyY'],
      ...shaft(20, 6, 23, 'kyk')
    ]
  },
  // Hiền Giả Đại Ngàn — antlered leaf hood, waist-long white beard, living staff
  G: {
    half: [
      '..n...n.....',
      '..n..nn.....',
      '..nn.n......',
      '...nnn......',
      '....Nnn.....',
      '......Nkkkkk',
      '.....kk34434',
      '....k3434343',
      '....k3322222',
      '...k332kkkkk',
      '...k32kWWsss',
      '...k32kssess',
      '...k32kSssSS',
      '...k32kwwwww',
      '...k32kwwWww',
      '..k332kwwwww',
      '..k332kwWwww',
      '.k3332kwwwWw',
      '.k3342kWwwww',
      'k33332kwwWww',
      'k334322kwwww',
      'k3333222kwWw',
      'k33433222kww',
      'k333332222kw'
    ],
    overlay: [
      [20, 6, '.44'], [19, 7, 'n453n'], [19, 8, 'n.3.n'], [20, 9, 'n.n'], ...shaft(20, 10, 23, 'knk'), [19, 14, '4'], [23, 18, '4']
    ]
  },
  // Nhà Chiêm Tinh Trăng — crescent turban, round spectacles, star wand
  W: {
    half: [
      '............',
      '............',
      '............',
      '............',
      '........kkkk',
      '......kkqqDD',
      '.....kqqDDqq',
      '....kqDDqqDD',
      '....kDDqqDDy',
      '....kkDDDDyh',
      '.....kkkkkky',
      '......kyyyys',
      '......kyseyy',
      '......kyyyys',
      '......kssssS',
      '......kswwww',
      '......kkssmm',
      '....kkqkkwww',
      '...kDDqqkkww',
      '..kDD5DDqkkw',
      '.kDDDDDDDqkk',
      '.kD5DDDqDDDq',
      'kDDDDDqDD5DD',
      'kDDDDDDDDDDD'
    ],
    overlay: [
      [10, 0, '.55'], [9, 1, '.45'], [9, 2, '.45..5'], [9, 3, '.455.4'], [10, 4, '.4554'],
      [21, 6, 'y'], [20, 7, 'yhy'], [19, 8, 'yhhhy'], [20, 9, 'yhy'], [20, 10, 'y.y'],
      ...shaft(20, 11, 23, 'kWk')
    ]
  },
  // Chủ Nhân Hư Vô — horned hood with no face, only burning eyes; void scepter
  P: {
    palette: { '1': '#1f0b3d', '2': '#3f177a', '3': '#6d28d9', '4': '#e9d5ff', '5': '#ffffff' },
    half: [
      '...k........',
      '..k3k.......',
      '..k32k.....k',
      '..k322k...k3',
      '...k322kkk32',
      '....k3222233',
      '.....k322223',
      '.....k321111',
      '....k321vvvv',
      '....k32vvvvv',
      '....k32v4vvv',
      '....k32v554v',
      '....k32vv4vv',
      '....k321vvvv',
      '....k3321vvv',
      '.....k3321vv',
      '...kkk33221y',
      '..k332k3322h',
      '.k33222k332y',
      '.k322122k321',
      'k32211222k32',
      'k322111222k3',
      'k3221111222k',
      'k3221111122k'
    ],
    overlay: [
      [21, 4, 'p'], [20, 5, 'p4p'], [20, 6, '454'], [20, 7, 'p4p'], [21, 8, 'p'],
      [19, 9, 'Y.p.Y'], [20, 10, 'YYY'], ...shaft(20, 11, 23, 'kYk'),
      [0, 9, '.4'], [0, 10, 'p4'], [1, 11, 'p']
    ]
  },
  // Bậc Thầy Ngũ Hành — topknot sage in meditation, five orbiting elements
  Y: {
    palette: { '1': '#713f12', '2': '#b45309', '3': '#eab308', '4': '#fde68a', '5': '#ffffff' },
    half: [
      '............',
      '............',
      '..........kk',
      '.........kJH',
      '.......yyyyh',
      '........kkHH',
      '.......kJJHH',
      '......kJHHHH',
      '......kHHsss',
      '......kHssss',
      '......kwwsss',
      '......kseess',
      '......ksssSS',
      '......kcwwww',
      '......kwwsmm',
      '.......kwwww',
      '....kkkwkwww',
      '..kk32kwkwww',
      '.k3322kkk4ww',
      '.k33223k43kw',
      'k322223k433k',
      'k3222223k433',
      'k3222222k433',
      'k32222222k43'
    ],
    overlay: [
      [11, 0, 'lw'], [11, 1, 'Wl'],
      [3, 4, 'ub'], [3, 5, 'bb'],
      [19, 4, 'ug'], [19, 5, 'gg'],
      [1, 11, 'ca'], [1, 12, 'aa'],
      [21, 11, 'wp'], [21, 12, 'pp']
    ]
  }
};

function composePortrait({ half, overlay = [] }) {
  const grid = half.map(row => [...row, ...[...row].reverse()]);
  for (const [x, y, pixels] of overlay) {
    [...pixels].forEach((ch, i) => {
      if (ch !== '.' && grid[y] && x + i < grid[y].length) grid[y][x + i] = ch;
    });
  }
  return grid;
}

// =========================================================================
// EVENT + ACHIEVEMENT ICONS (16x16, same half + overlay format as portraits)
// =========================================================================
const ICONS = {
  star: {
    half: ['........', '.......k', '......ky', '......ky', '.....kyh', 'kkkkkkyh', 'kyyyyyhh', '.kyyyyhh', '..kyyyyh', '...kyyyy', '...kyyyy', '..kyyyyY', '..kyyYYk', '.kyYYkk.', '.kkkk...', '........'],
    overlay: [[1, 1, 'h'], [13, 2, 'h'], [0, 11, 'f'], [14, 12, 'f']]
  },
  stall: {
    half: ['........', '..kkkkkk', '.kaawwaa', '.kaawwaa', 'kaaawwaa', 'kaaawwaa', 'kOOkWWkO', '.kkNkkkk', '..kN....', '..kN....', '..kN....', '.kkkkkkk', '.knnnnnn', '.kNNNNNN', '.kNNNNNN', '.kkkkkkk'],
    overlay: [[5, 9, 'bb'], [5, 10, 'bb'], [7, 10, 'gg'], [9, 9, 'yy'], [9, 10, 'yy']]
  },
  crown: {
    half: ['........', '........', '.......k', 'kk....ky', 'kyk..kyh', 'kyyk.kyh', 'kyyykyyh', 'kyyyyyyh', 'kyyyyyyy', 'kyaayypp', 'kyaayypp', 'kYyyyyyy', 'kYYYYYYY', 'kkkkkkkk', '........', '........'],
    overlay: [[2, 5, 'h'], [13, 5, 'h']]
  },
  scales: {
    half: ['........', '.......k', '......ky', '.kkkkkky', 'kyyyyyyh', '.kykkkky', '.kyk..ky', 'k.k.k.ky', 'k.k.k.ky', 'kkkkkkky', 'kyyyyyky', '.kYYYkky', '..kkk.ky', '....kkyy', '...kYYYY', '...kkkkk'],
    overlay: []
  },
  cat: {
    half: ['........', 'kk......', 'kJk.....', 'kJck....', 'kJcJkkkk', 'kJJJJJJJ', 'kJJJJJJJ', 'kJyyyJJJ', 'kJykyJJJ', 'kJyyyJJJ', 'kJJJJJJc', 'kHJJJJkJ', '.kHJJJJk', '..kHHJJJ', '...kkkkk', '........'],
    overlay: [[13, 1, '.kk']]
  },
  hat: {
    half: ['........', '......kk', '.....kpp', '.....kpp', '....kppp', '....kppp', '...kpppp', '...kpppp', '..kppppp', '..kYyyyh', '..kYyyyh', 'kkkppppp', 'kppppppp', '.kpppppp', '..kkkkkk', '........'],
    overlay: [[8, 0, '.kkk'], [7, 1, 'ppppk'], [9, 2, 'k'], [5, 6, 'y'], [9, 4, 'y']]
  },
  swap: {
    full: ['................', '.........kk.....', '.........kgk....', '..kkkkkkkkggk...', '..kggggggggggk..', '..kggggggggggk..', '..kkkkkkkkggk...', '.........kgk....', '....kbk..kk.....', '...kbbkkkkkkkk..', '..kbbbbbbbbbbk..', '..kbbbbbbbbbbk..', '...kbbkkkkkkkk..', '....kbk.........', '.....kk.........', '................']
  },
  trophy: {
    half: ['........', '..kkkkkk', 'kkkYyyyh', 'kyyYyyyh', 'kykYyyyh', 'kykYyyyh', 'kyyYyyyy', '.kkYyyyy', '...kYyyy', '....kYyy', '.....kkY', '......kY', '.....kYy', '....kNNN', '...kNnnn', '...kkkkk'],
    overlay: []
  },
  bolt: {
    full: ['................', '.......kkkkkk...', '......kyyyyk....', '.....kyyyyk.....', '....kyyhyk......', '...kyyhykkkk....', '..kyyhhyyyyk....', '..kkkkkhyyk.....', '.....kyhyk......', '....kyhyk.......', '....kyyk........', '...kyyk.........', '...kyk..........', '..kkk...........', '..kk............', '................']
  },
  bulb: {
    half: ['.....kkk', '....kyyy', '...kyhhy', '..kyhhyy', '..kyhyyy', '..kyyyyy', '..kyyyoy', '..kYyyoy', '...kYyoy', '....kYoy', '....kkkk', '....kWWl', '....kkkk', '....kWWl', '.....kkk', '........'],
    overlay: []
  },
  dice: {
    half: ['........', '..kkkkkk', '.kllllll', '.kwwwwww', '.kwaawww', '.kwaawww', '.kwwwwww', '.kwwwwwa', '.kwwwwwa', '.kwwwwww', '.kwaawww', '.kwaawww', '.kwwwwww', '.kWWWWWW', '..kkkkkk', '........'],
    overlay: []
  },
  flask: {
    half: ['....kkkk', '....knnn', '....kkkk', '.....kll', '.....klu', '....klll', '...kluuu', '..kltttt', '.klttutt', '.kltuttt', 'klttttut', 'kltttttt', 'kTtttttt', '.kTTTTTT', '..kkkkkk', '........'],
    overlay: []
  },
  rainbow: {
    half: ['........', '....kkkk', '..kkaaaa', '.kaaaooo', '.kaoooyy', 'kaooyyyy', 'kaoyyggg', 'kaoygggb', 'kaoygbbb', 'kaoygbpp', 'kaoygbpk', 'kwwwwwk.', 'wwwwwwwk', 'kWWWWWWk', '.kkkkkk.', '........'],
    overlay: []
  }
};

// =========================================================================
// CARD FRAMES (24x24, 9-sliced with border-image; 10px corners, 3px edges)
// Authored as a 12x12 top-left quadrant and mirrored into all four corners.
// =========================================================================
export const CARD_FRAME_SLICE = 10;

const FRAME_METALS = {
  // Bronze
  1: { k: '#22120c', '1': '#5b2f17', '2': '#8a4b24', '3': '#b9703a', '4': '#e0a066', '5': '#f8d3a4' },
  // Silver
  2: { k: '#141a26', '1': '#475569', '2': '#7486a0', '3': '#a9b8cc', '4': '#dbe4f0', '5': '#ffffff' },
  // Gold
  3: { k: '#2a1605', '1': '#8a5207', '2': '#c98a0a', '3': '#f2bd1d', '4': '#fde272', '5': '#fffbe0' }
};

const FRAME_QUADRANTS = {
  // Riveted bronze corner plates
  1: [
    '.kkkkkkkkkkk',
    'k33333333333',
    'k32222k11111',
    'k32452k.....',
    'k32512k.....',
    'k32222k.....',
    'k3kkkk......',
    'k31.........',
    'k31.........',
    'k31.........',
    'k31.........',
    'k31.........'
  ],
  // Stepped silver filigree with a small jewel
  2: [
    '..kkkkkkkkkk',
    '.k4444333333',
    'k4433332k111',
    'k43kkk32k...',
    'k43kjk2k2k..',
    'k43kkk2k.k..',
    'k33222k.....',
    'k323kk......',
    'k3kk2k......',
    'k31kk.......',
    'k31.........',
    'k31.........'
  ],
  // Ornate gold scrollwork with a faceted jewel
  3: [
    '.kkkkkkkkkkk',
    'k55544444444',
    'k54kkk433222',
    'k5kJjjk32kkk',
    'k4kjjik3k3..',
    'k4kjiik3k2..',
    'k43kkk32kk..',
    'k4333322k...',
    'k322kk2k....',
    'k32k32k.....',
    'k32k........',
    'k32k........'
  ]
};

export function getGemSprite(color, scale = 4) {
  const key = `gem:${color}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const url = renderMatrixToDataURL(GEM_MATRICES[color] || GEM_MATRICES.Y, GEM_PALETTES[color] || GEM_PALETTES.Y, scale);
  _spriteCache.set(key, url);
  return url;
}

export function getRecipeSprite(iconType, bonusColor, scale = 3) {
  const key = `recipe:${iconType}:${bonusColor}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const base = GEM_PALETTES[bonusColor] || GEM_PALETTES.R;
  const pal = {
    ...base,
    c: '#a16207',
    g: '#cbd5e1',
    p: '#fef3c7',
    y: '#facc15'
  };
  const mat = ICON_MATRICES[iconType] || ICON_MATRICES.potion;
  const url = renderMatrixToDataURL(mat, pal, scale);
  _spriteCache.set(key, url);
  return url;
}

/** 24x24 portrait of the Patron whose accent color is `accentColor`. */
export function getPatronSprite(accentColor = 'P', scale = 3) {
  const accent = PATRON_PORTRAITS[accentColor] ? accentColor : 'P';
  const key = `patron:${accent}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const portrait = PATRON_PORTRAITS[accent];
  const pal = { ...PORTRAIT_PALETTE, ...GEM_PALETTES[accent], ...portrait.palette };
  const url = renderMatrixToDataURL(composePortrait(portrait), pal, scale);
  _spriteCache.set(key, url);
  return url;
}

/**
 * 24x24 nine-slice frame for a card tier (1 bronze, 2 silver, 3 gold).
 * Corner jewels take the color of the card's permanent bonus.
 */
export function getCardFrameSprite(tier, bonusColor = 'Y', scale = 1) {
  const key = `frame:${tier}:${bonusColor}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const gem = GEM_PALETTES[bonusColor] || GEM_PALETTES.Y;
  const pal = { ...(FRAME_METALS[tier] || FRAME_METALS[1]), J: gem[5], j: gem[3], i: gem[2] };
  const left = (FRAME_QUADRANTS[tier] || FRAME_QUADRANTS[1]).map(row => [...row, ...[...row].reverse()]);
  const url = renderMatrixToDataURL([...left, ...[...left].reverse()], pal, scale);
  _spriteCache.set(key, url);
  return url;
}

/** 16x16 icon for a World Event or achievement (see ICONS for the names). */
export function getIconSprite(name, scale = 1) {
  const icon = ICONS[name] ? name : 'star';
  const key = `icon:${icon}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const matrix = ICONS[icon].full || composePortrait(ICONS[icon]);
  const url = renderMatrixToDataURL(matrix, PORTRAIT_PALETTE, scale);
  _spriteCache.set(key, url);
  return url;
}
