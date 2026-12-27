// Every map in the game. Browser: global `MAPS`. Node: require('./public/maps.js').
// Tiles: '#' wall, '.' floor, '+' door (closed at the start), '~' rubble or water (costs 2), space = nothing.
// Props are decoration on floor and never block. Spawns are filled in order, far enough apart for the names to be read.
(function (root) {
  'use strict';
  const M = (kind, x, y) => ({ kind, x, y });
  const F = (kind, x, y) => ({ kind, x, y, lurk: true }); // a foe that waits unseen until a hero can see it
  const MAPS = {
    // Two ways on from the entrance: north past the goblin guards, or east through the pillared hall. Both meet in the tomb
    // chamber, and the shrine with the treasure can be reached over the broken wall there or through the fallen store room.
    crypt: {
      id: 'crypt', name: 'The Broken Crypt', w: 26, h: 16, theme: 'crypt',
      tiles: [
        '##########################',
        '#......##.......##.......#',
        '#......#.........#.......#',
        '#......+...#.#...#...~...#',
        '#..##..#.........~.......#',
        '#......#...#.#...#~......#',
        '#....~~##.......##.......#',
        '#......#####+########+####',
        '###+####.........#.......#',
        '#......#.#.....#.#..~~~..#',
        '#......#....~....+.~~~~~.#',
        '#......#...~~~...#.~~#~~.#',
        '#......+....~....#..~~~..#',
        '#......#.#.....#.#.......#',
        '#......#.........#.......#',
        '##########################',
      ],
      spawns: [[5, 11], [5, 13], [3, 11], [3, 13], [1, 11], [1, 13]],
      monsters: [
        F('goblin', 2, 2), F('goblin', 5, 5), // guard room
        F('goblin', 14, 11), // pillared hall
        F('skeleton', 10, 2), F('skeleton', 14, 4), // tomb chamber
        F('goblin', 23, 13), // store room
        F('skeleton', 21, 4), // shrine
      ],
      props: [
        M('torch', 1, 9), M('torch', 6, 9), M('barrel', 1, 14), M('barrel', 2, 14), M('candles', 6, 14), // entrance
        M('rug', 3, 2), M('barrel', 6, 1), M('barrel', 5, 1), M('torch', 1, 1), M('bones', 1, 7), // guard room
        M('torch', 8, 8), M('torch', 16, 8), M('bones', 9, 14), M('candles', 8, 14), M('candles', 16, 14), // pillared hall
        M('tomb', 9, 4), M('tomb', 12, 2), M('tomb', 15, 5), M('bones', 12, 6), M('torch', 9, 1), M('torch', 15, 1), // tomb chamber
        M('torch', 18, 8), M('bones', 19, 14), M('barrel', 24, 8), // store room
        M('tomb', 21, 1), M('rug', 21, 2), M('candles', 20, 1), M('candles', 22, 1), M('chest', 23, 2), M('torch', 19, 1), M('torch', 24, 1), M('barrel', 24, 6), M('bones', 19, 5), // shrine
      ],
    },
  };
  if (typeof module === 'object' && module.exports) module.exports = MAPS; else root.MAPS = MAPS;
})(typeof globalThis === 'object' ? globalThis : this);
