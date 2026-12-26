/**
 * Procedural 2D Pixel Art Sprite Renderer for Pixel Alchemist.
 * Generates crisp data-URL sprites (16x16 and 24x24) with zero external assets.
 */

const _spriteCache = new Map();

function renderMatrixToDataURL(matrix, palette, scale = 4) {
  const h = matrix.length;
  const w = matrix[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = matrix[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const color = palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas.toDataURL('image/png');
}

const GEM_PALETTES = {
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

const PATRON_MATRIX = [
  '.....111111.....',
  '....1yyyyyy1....',
  '...1y5y33y5y1...',
  '...1111111111...',
  '...1ssssssss1...',
  '...1s1ssss1s1...',
  '...1ssssssss1...',
  '....1ss22ss1....',
  '...1133333311...',
  '..133344443331..',
  '..133233332331..',
  '..122222222221..',
  '...1111111111...'
];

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

export function getPatronSprite(accentColor = 'P', scale = 3) {
  const key = `patron:${accentColor}:${scale}`;
  if (_spriteCache.has(key)) return _spriteCache.get(key);
  const base = GEM_PALETTES[accentColor] || GEM_PALETTES.P;
  const pal = {
    ...base,
    y: '#facc15',
    s: '#fed7aa'
  };
  const url = renderMatrixToDataURL(PATRON_MATRIX, pal, scale);
  _spriteCache.set(key, url);
  return url;
}
