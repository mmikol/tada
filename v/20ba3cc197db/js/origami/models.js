/* The models: a sheet's outline and its steps, each one fold; first a blank sheet, with no steps, to fold freely. Coordinates are the paper's own, x to
   the right and y down, in the folded state the step starts from. A step:
     text     what to do, said plainly
     line     two points on the crease (onto(p, q) gives the crease that lays p on q)
     move     a point on the part that folds over
     kind     'valley' (the part folds over the front) or 'mountain' (it folds behind)
     only     which layers fold: { has: step } the ones an earlier step folded, { not: step } the others, or both at once; either can be a list
              (has: any of those steps, not: none of them); every layer when left out
     unfold   fold, then open again, leaving a crease
     reverse  'inside' (the point is pushed in between the two halves of a fold, as a crane's neck is) or 'outside' (it wraps around them);
              spine: the step that made that fold, whose layers are the one half
   start: 'white' when the paper begins white side up (the coloured side shows only where it is folded over); color: { front, back }, the paper's
     two sides; done: what a screen reader hears at the end.
   finish: what the model does when done ('fly', 'face' with eyes and a nose, 'steam' over a cup's rim, 'swim' with an eye, on water; 'float' on
     water, rocking; 'beat' as a heart does; 'sway' on a stem as long as stem; 'cat' and 'fox', faces that blink and tilt; 'helmet',
     a proud nod; 'hop', a frog that jumps when tapped; 'fortune', a fortune teller that counts and tells one when tapped); side: 'back' when the
     model is shown from behind; and the way it first turns to show itself in 3D (yaw, pitch, roll, in radians).
   shape: how it opens in 3D: the folds named stand so many degrees from shut, the rest spring a little, and two points are held so far apart, as hands
     open a cup. In the words of relax.js, its lengths the model's own. */

const R2 = Math.SQRT2, K = R2 - 1;            // a cup's corners meet the far edge at √2 − 1 across, √2 − 2 up
const TOP = R2 - 2, P = K * K;
const DIAMOND = [[0, -1], [1, 0], [0, 1], [-1, 0]], SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const W = 8.5 / 11, C = W / 2, NOSE = C / Math.tan(Math.PI / 8);      // a US Letter sheet; the dart's second folds meet the sides this far down
const KQ = R2 - 1, KX = 2 - R2;      // a swan's first kite: its folds run from the neck's point to the far edges, 22.5° off the middle
const T2 = Math.tan(Math.PI / 16), NX = 2 / (1 + T2) - 1, NY = T2 * (NX + 1);      // and its second, narrower one, 11.25° off
const EAR = 0.5 - Math.sqrt(0.46), HORN = 0.5 - Math.sqrt(0.0819);      // a fox's ear and a helmet's horn reach as high, and as far out, as their flaps do without tearing at the corner they turn about
const CARD = 5 / 3;      // a 3 × 5 index card, 1 across
export const onto = (p, q) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = [q[0] - p[0], q[1] - p[1]]; return [[m[0] - d[1], m[1] + d[0]], [m[0] + d[1], m[1] - d[0]]]; };      // the crease that lays p on q

const WALLS = [{ has: [0, 1, 2] }, { not: [0, 1, 2] }];      // a cup's, and a helmet's: the front, with the corners folded over it, and the back
/* A fortune teller on four fingers: its four corners drawn together, 35° from the middle line. The rest follows from that, for paper that does not
   stretch: how far apart two corners across are, how the sheet under the pockets bends at the diagonals and between them, and each pocket its mirror
   image, its tip so far from the middle. */
const CORNERS = [[-1, -1, 2], [1, -1, 3], [1, 1, 4], [-1, 1, 5]], FLAPS = [2, 3, 4, 5], BEHIND = [6, 7, 8, 9], across = (a, b) => ({ from: [a[0] / 2, a[1] / 2, 'under'], to: [b[0] / 2, b[1] / 2, 'under'], gap: 0.811 });
const TELLER = {
  spring: 4, hold: [[{ not: FLAPS }, { has: BEHIND }]],
  pull: [across(CORNERS[0], CORNERS[2]), across(CORNERS[1], CORNERS[3]), ...CORNERS.map(([x, y, has]) => ({ from: [x * 0.02, y * 0.02, { has, not: BEHIND }], to: [0, 0, { not: FLAPS.concat(BEHIND) }], gap: 0.539 }))],
  open: [...[0, 1].flatMap(step => [{ step, to: 48.7, of: { not: FLAPS } }, { step, to: -48.7, of: { has: FLAPS } }]), { step: 10, to: -110 }, { step: 11, to: -110 }],
};

export const MODELS = [
  { id: 'blank', name: 'Blank sheet', paper: SQUARE, color: { front: '#9b6dd6', back: '#f6f0fd' }, steps: [], finish: { kind: 'sheet', yaw: 0.6, pitch: -0.45 }, done: 'Your own fold, opened a little.' },
  {
    id: 'plane', name: 'Paper airplane', paper: [[0, 0], [W, 0], [W, 1], [0, 1]], finish: { kind: 'fly', yaw: 2.45, pitch: -0.45, roll: -Math.PI / 2 },
    color: { front: '#3d8fd6', back: '#f3f8fd' },
    shape: { open: [{ step: 5, to: 28 }, { step: 6, to: 104 }, { step: 7, to: 104 }] },      // the body a narrow V, the wings out level, tipped up a hair
    done: 'Open the wings a little and let it fly.',
    steps: [
      { text: 'Fold the paper in half the long way, then open it again. That leaves a crease down the middle.', line: [[C, 0], [C, 1]], move: [W - 0.02, 0.5], kind: 'valley', unfold: true },
      { text: 'Fold the top left corner down to the middle crease.', line: [[C, 0], [0, C]], move: [0.02, 0.02], kind: 'valley' },
      { text: 'Fold the top right corner down to the middle crease.', line: [[C, 0], [W, C]], move: [W - 0.02, 0.02], kind: 'valley' },
      { text: 'Fold the new left edge in to the middle crease.', line: [[C, 0], [0, NOSE]], move: [0.01, 0.5], kind: 'valley' },
      { text: 'Fold the new right edge in to the middle crease.', line: [[C, 0], [W, NOSE]], move: [W - 0.01, 0.5], kind: 'valley' },
      { text: 'Fold it in half along the middle crease, folding the left half behind.', line: [[C, 0], [C, 1]], move: [0.05, 0.97], kind: 'mountain' },
      { text: 'Fold the front wing over, on a line a little out from the middle.', line: [[C + 0.12, 0], [C + 0.12, 1]], move: [W - 0.02, 0.97], kind: 'valley', only: { not: 5 } },
      { text: 'Fold the back wing behind, on the same line, to match.', line: [[C + 0.12, 0], [C + 0.12, 1]], move: [W - 0.02, 0.97], kind: 'mountain', only: { has: 5 } },
    ],
  },
  {
    id: 'cup', name: 'Cup', paper: DIAMOND, finish: { kind: 'steam', at: [0, TOP], yaw: 0.35, pitch: -0.62 },
    color: { front: '#ef8a3c', back: '#fdf5e8' },
    shape: { spring: 4, hold: WALLS, pull: [{ from: [0, TOP, { has: 0, not: [1, 2, 3, 4] }], to: [0, TOP, { not: [0, 1, 2, 3, 4] }], gap: 0.5 }] },      // its front and back walls apart, round at the rim
    done: 'Open the top and it holds a drink, for a moment.',
    steps: [
      { text: 'Turn the square like a diamond. Fold the bottom corner up to the top corner.', line: [[-1, 0], [1, 0]], move: [0, 0.5], kind: 'valley' },
      { text: 'Fold the right corner over so its tip touches the left edge, with the top of the flap level.', line: [[P, 0], [K, TOP]], move: [0.9, -0.02], kind: 'valley' },
      { text: 'Fold the left corner over to the right edge the same way.', line: [[-P, 0], [-K, TOP]], move: [-0.9, -0.02], kind: 'valley' },
      { text: 'Fold the front flap at the top down over the front.', line: [[-1, TOP], [1, TOP]], move: [0, -0.9], kind: 'valley', only: { has: 0 } },
      { text: 'Fold the back flap down behind.', line: [[-1, TOP], [1, TOP]], move: [0, -0.9], kind: 'mountain', only: { not: 0 } },
    ],
  },
  {
    id: 'swan', name: 'Swan', paper: DIAMOND, finish: { kind: 'swim', eye: [-0.44, -0.405], yaw: 0.6, pitch: -0.35 },
    color: { front: '#fbf8f1', back: '#bfe3ee' },
    shape: { spring: 4, hold: [{ not: [5, 6] }, { has: 5, not: 6 }], open: [{ step: 5, to: 42 }] },      // its body a hull, the neck standing up in the middle
    done: 'Set it on the table and let it float.',
    steps: [
      { text: 'Turn the square like a diamond. Fold it in half from top to bottom, then open it again.', line: [[-1, 0], [1, 0]], move: [0, 0.9], kind: 'valley', unfold: true },
      { text: 'Fold the top left edge down to the middle crease.', line: [[-1, 0], [KQ, -KX]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the bottom left edge up to the middle crease. That makes a kite.', line: [[-1, 0], [KQ, KX]], move: [0, 0.97], kind: 'valley' },
      { text: 'Fold the top edge behind, to the middle crease again.', line: [[-1, 0], [NX, -NY]], move: [0.45, -0.5], kind: 'mountain' },
      { text: 'Fold the bottom edge behind the same way.', line: [[-1, 0], [NX, NY]], move: [0.45, 0.5], kind: 'mountain' },
      { text: 'Fold it in half along the middle, the bottom half behind.', line: [[-1, 0], [1, 0]], move: [0.3, 0.05], kind: 'mountain' },
      { text: 'Fold the point up for the neck.', line: [[-0.4, 0], [-0.6, -0.2]], move: [-0.95, -0.005], kind: 'valley' },
      { text: 'Fold the tip of the neck over for the head.', line: [[-0.41, -0.42], [-0.21, -0.28]], move: [-0.405, -0.58], kind: 'valley', only: { has: 6 } },
    ],
  },
  {
    id: 'puppy', name: 'Puppy', paper: DIAMOND, finish: { kind: 'face', eyes: [[-0.22, 0.27], [0.22, 0.27]], nose: [0, 0.47], yaw: 0.45, pitch: -0.2 },
    color: { front: '#c98a52', back: '#f7e8d4' },
    shape: { open: [{ step: 1, to: 45 }, { step: 2, to: 45 }, { step: 3, to: 25 }], curl: { by: 0.9 } },      // ears and nose lifted, the face round
    done: 'Draw on a face, or keep this one.',
    steps: [
      { text: 'Turn the square like a diamond. Fold the top corner down to the bottom corner.', line: [[-1, 0], [1, 0]], move: [0, -0.5], kind: 'valley' },
      { text: 'Fold the left corner down to make an ear.', line: [[-0.4, 0], [-0.8, 0.2]], move: [-0.97, 0.01], kind: 'valley' },
      { text: 'Fold the right corner down to make the other ear.', line: [[0.4, 0], [0.8, 0.2]], move: [0.97, 0.01], kind: 'valley' },
      { text: 'Fold the bottom tip of the front layer up a little, for the nose.', line: [[-1, 0.7], [1, 0.7]], move: [0, 0.95], kind: 'valley', only: { has: 0 } },
      { text: 'Fold the bottom tip of the back layer behind, for the chin.', line: [[-1, 0.78], [1, 0.78]], move: [0, 0.95], kind: 'mountain', only: { not: 0 } },
    ],
  },
  {
    id: 'boat', name: 'Sailboat', paper: DIAMOND, start: 'white', finish: { kind: 'float', yaw: 0.5, pitch: -0.22 },
    color: { front: '#e4533f', back: '#fff6ef' },
    shape: { open: [{ step: 0, to: -50 }, { step: 2, to: 14 }] },      // bent at the mast, so it stands
    done: 'Set it on the water and let it sail.',
    steps: [
      { text: 'Start white side up, the square like a diamond. Fold it in half from side to side, then open it again: a crease for the mast.', line: [[0, -1], [0, 1]], move: [0.97, 0], kind: 'valley', unfold: true },
      { text: 'Fold the bottom corner up to the top corner. That is the sail.', line: [[-1, 0], [1, 0]], move: [0, 0.97], kind: 'valley' },
      { text: 'Fold the bottom edge up a little, for the hull.', line: [[-1, -0.2], [1, -0.2]], move: [0, -0.03], kind: 'valley' },
    ],
  },
  {
    id: 'heart', name: 'Heart', paper: DIAMOND, start: 'white', finish: { kind: 'beat', yaw: 0.4, pitch: -0.15 },
    color: { front: '#e23b5a', back: '#ffe4ea' },
    shape: { open: [{ step: 0, to: -22 }], curl: { by: 0.5 } },
    done: 'Give it to someone you love.',
    steps: [
      { text: 'Start white side up, the square like a diamond. Fold it in half from side to side, then open it again.', line: [[0, -1], [0, 1]], move: [0.97, 0], kind: 'valley', unfold: true },
      { text: 'Fold the top corner down to the middle.', line: [[-1, -0.5], [1, -0.5]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the bottom corner up to the top edge.', line: [[-1, 0.25], [1, 0.25]], move: [0, 0.97], kind: 'valley' },
      { text: 'Fold the right half of the bottom edge up, along the middle crease.', line: [[0, 0.25], [1, -0.75]], move: [0.9, 0.05], kind: 'valley' },
      { text: 'Fold the left half up the same way. It is a heart already.', line: [[0, 0.25], [-1, -0.75]], move: [-0.9, 0.05], kind: 'valley' },
      { text: 'Fold the tops of both bumps behind.', line: [[-1, -0.62], [1, -0.62]], move: [0.25, -0.72], kind: 'mountain' },
      { text: 'Fold the right corner behind.', line: [[0.5, -1], [0.5, 1]], move: [0.6, -0.375], kind: 'mountain' },
      { text: 'Fold the left corner behind, and it is round.', line: [[-0.5, -1], [-0.5, 1]], move: [-0.6, -0.375], kind: 'mountain' },
    ],
  },
  {
    id: 'tulip', name: 'Tulip', paper: DIAMOND, start: 'white', finish: { kind: 'sway', stem: 0.95, yaw: 0.3, pitch: -0.12 },
    color: { front: '#f0609a', back: '#fff0f6' },
    shape: { open: [{ step: 1, to: 20 }, { step: 2, to: 20 }], curl: { by: 3 } },      // round, the petals open a little
    done: 'Put it in a glass of nothing and it never wilts.',
    steps: [
      { text: 'Start white side up, the square like a diamond. Fold the top corner down to the bottom corner.', line: [[-1, 0], [1, 0]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the left corner up so it points to the sky, a little left of the middle.', line: [[0, 1], [-0.5, 0]], move: [-0.97, 0.01], kind: 'valley' },
      { text: 'Fold the right corner up the same way. Two petals.', line: [[0, 1], [0.5, 0]], move: [0.97, 0.01], kind: 'valley' },
      { text: 'Fold the left side corner behind, to round the flower.', line: [[-0.4, -1], [-0.4, 1]], move: [-0.47, 0.02], kind: 'mountain' },
      { text: 'Fold the right side corner behind.', line: [[0.4, -1], [0.4, 1]], move: [0.47, 0.02], kind: 'mountain' },
    ],
  },
  {
    id: 'cat', name: 'Cat', paper: DIAMOND, start: 'white', finish: { kind: 'cat', eyes: [[-0.17, 0.47], [0.17, 0.47]], nose: [0, 0.63], yaw: 0.35, pitch: -0.15 },
    color: { front: '#3b3a48', back: '#f1eef6' },
    shape: { open: [{ step: 3, to: 18 }, { step: 4, to: 18 }], curl: { by: 1 } },      // ears pricked
    done: 'Give it whiskers, or a name.',
    steps: [
      { text: 'Start white side up, the square like a diamond. Fold the top corner down to the bottom corner.', line: [[-1, 0], [1, 0]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the left corner behind, down to the bottom point.', line: [[0, 0], [-1, 1]], move: [-0.97, 0.01], kind: 'mountain' },
      { text: 'Fold the right corner behind, down to the bottom point too.', line: [[0, 0], [1, 1]], move: [0.97, 0.01], kind: 'mountain' },
      { text: 'Fold the point of the left flap, behind, back up past the top: an ear.', line: onto([0, 1], [-0.45, 0.05]), move: [-0.05, 0.9], kind: 'mountain', only: { has: 1 } },
      { text: 'Fold the right flap up the same way, for the other ear.', line: onto([0, 1], [0.45, 0.05]), move: [0.05, 0.9], kind: 'mountain', only: { has: 2 } },
      { text: 'Fold the top point down, between the ears, for a flat head.', line: [[-1, 0.15], [1, 0.15]], move: [0, 0.03], kind: 'valley', only: { not: [3, 4] } },
      { text: 'Fold the bottom point behind, for the chin.', line: [[-1, 0.82], [1, 0.82]], move: [0, 0.97], kind: 'mountain' },
    ],
  },
  {
    id: 'fox', name: 'Fox', paper: DIAMOND, start: 'white', finish: { kind: 'fox', eyes: [[-0.16, 0.36], [0.16, 0.36]], nose: [0, 0.96], yaw: 0.4, pitch: -0.15 },
    color: { front: '#ee7a2e', back: '#fffaf2' },
    shape: { open: [{ step: 3, to: 16 }, { step: 4, to: 16 }, { step: 5, to: 25 }], curl: { by: 1 } },      // ears up, the white muzzle lifted
    done: 'A sly one. Keep an eye on it.',
    steps: [
      { text: 'Start white side up, the square like a diamond. Fold the top corner down to the bottom corner.', line: [[-1, 0], [1, 0]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the left corner behind, down to the bottom point.', line: [[0, 0], [-1, 1]], move: [-0.97, 0.01], kind: 'mountain' },
      { text: 'Fold the right corner behind, down to the bottom point too.', line: [[0, 0], [1, 1]], move: [0.97, 0.01], kind: 'mountain' },
      { text: 'Fold the point of the left flap, behind, high up past the top: a tall ear.', line: onto([0, 1], [-0.3, EAR]), move: [-0.05, 0.9], kind: 'mountain', only: { has: 1 } },
      { text: 'Fold the right flap up the same way.', line: onto([0, 1], [0.3, EAR]), move: [0.05, 0.9], kind: 'mountain', only: { has: 2 } },
      { text: 'Fold the tip of the nose up, the front layer only: a white muzzle.', line: [[-1, 0.78], [1, 0.78]], move: [0, 0.97], kind: 'valley', only: { has: 0 } },
    ],
  },
  {
    id: 'helmet', name: 'Samurai helmet', paper: DIAMOND, finish: { kind: 'helmet', yaw: 0.3, pitch: -0.15 },
    color: { front: '#d9a21b', back: '#fff4cf' },
    shape: { spring: 3, hold: WALLS, pull: [{ from: [0, 0.5, { has: 0, not: [1, 2, 3, 4, 5, 6, 7, 8] }], to: [0, 0.5, { not: [0, 1, 2, 8] }], gap: 0.36 }], open: [{ step: 4, to: 12 }, { step: 5, to: 12 }] },      // open at the brim, for a head
    done: 'Fold it from a big sheet and it fits a head.',
    steps: [
      { text: 'Turn the square like a diamond. Fold the top corner down to the bottom corner.', line: [[-1, 0], [1, 0]], move: [0, -0.97], kind: 'valley' },
      { text: 'Fold the left corner down to the bottom point.', line: [[0, 0], [-1, 1]], move: [-0.97, 0.01], kind: 'valley' },
      { text: 'Fold the right corner down to the bottom point.', line: [[0, 0], [1, 1]], move: [0.97, 0.01], kind: 'valley' },
      { text: 'Fold the bottom points of both flaps up to the top point.', line: [[-1, 0.5], [1, 0.5]], move: [0, 0.97], kind: 'valley', only: { has: [1, 2] } },
      { text: 'Fold the left top point out to the side: a horn.', line: onto([0, 0], [-0.41, HORN]), move: [-0.05, 0.12], kind: 'valley', only: { has: 3, not: 2 } },
      { text: 'Fold the right top point out to the side: the other horn.', line: onto([0, 0], [0.41, HORN]), move: [0.05, 0.12], kind: 'valley', only: { has: 3, not: 1 } },
      { text: 'Fold the bottom point of the front layer up, to just under the horns.', line: [[-1, 0.75], [1, 0.75]], move: [0, 0.97], kind: 'valley', only: { has: 0 } },
      { text: 'Fold it up again, along the bottom of the horns: the brim.', line: [[-1, 0.5], [1, 0.5]], move: [0, 0.6], kind: 'valley', only: { has: 0, not: [1, 2] } },
      { text: 'Fold the last point up behind.', line: [[-1, 0.5], [1, 0.5]], move: [0, 0.9], kind: 'mountain', only: { not: [0, 1, 2] } },
    ],
  },
  {
    id: 'frog', name: 'Jumping frog', paper: [[0, 0], [1, 0], [1, CARD], [0, CARD]], start: 'white', finish: { kind: 'hop', side: 'back', eyes: [[0.4, 0.66], [0.6, 0.66]], yaw: Math.PI + 0.3, pitch: -0.95 },
    color: { front: '#3fa34d', back: '#eef8ea' },
    shape: { spring: 5, open: [{ step: 9, to: 42 }, { step: 10, to: 62 }, { step: 3, to: 24 }, { step: 4, to: 24 }] },      // up on its front feet, the spring a little open, ready to jump
    done: 'Press on its back and let go, and it jumps.',
    steps: [
      { text: 'An index card, standing up, white side up. Fold the top edge down to where the top square ends.', line: [[0, 0.5], [1, 0.5]], move: [0.5, 0.03], kind: 'valley' },
      { text: 'Push the left end of the fold in, between the layers, down along the slant: an inside reverse fold.', line: [[0.5, 0.5], [0, 1]], move: [0.03, 0.55], kind: 'valley', reverse: 'inside', spine: 0 },
      { text: 'Push the right end in the same way. A triangle sits on top.', line: [[0.5, 0.5], [1, 1]], move: [0.97, 0.55], kind: 'valley', reverse: 'inside', spine: 0 },
      { text: 'Fold the left corner of the front flap up to the top point: a front leg.', line: [[0.25, 0.75], [0.5, 1]], move: [0.04, 0.98], kind: 'valley', only: { has: 0 } },
      { text: 'Fold the right corner up the same way.', line: [[0.75, 0.75], [0.5, 1]], move: [0.96, 0.98], kind: 'valley', only: { has: 0 } },
      { text: 'Fold the left side in to the middle.', line: [[0.25, 0], [0.25, CARD]], move: [0.03, 1.4], kind: 'valley' },
      { text: 'Fold the right side in to the middle.', line: [[0.75, 0], [0.75, CARD]], move: [0.97, 1.4], kind: 'valley' },
      { text: 'Fold the tip of the left leg out to the side: a foot.', line: [[0.324, 0.676], [0.5, 0.95]], move: [0.48, 0.56], kind: 'valley', only: { has: 3 } },
      { text: 'Fold the tip of the right leg out to match.', line: [[0.676, 0.676], [0.5, 0.95]], move: [0.52, 0.56], kind: 'valley', only: { has: 4 } },
      { text: 'Fold the bottom up, so its edge comes past the bottom of the triangle.', line: [[0, 1.25], [1, 1.25]], move: [0.5, CARD - 0.03], kind: 'valley' },
      { text: 'Fold that flap back down in half: the spring.', line: [[0, 1.04], [1, 1.04]], move: [0.5, 0.86], kind: 'valley', only: { has: 9 } },
    ],
  },
  {
    id: 'fortune', name: 'Fortune teller', paper: SQUARE, start: 'white', finish: { kind: 'fortune', dots: [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]], yaw: 0.4, pitch: -0.35 },
    color: { front: '#ffcd3c', back: '#ff8fb5' },
    shape: TELLER,
    done: 'Fingers in the pockets, pick a colour, and count.',
    steps: [
      { text: 'Start white side up. Fold it corner to corner, then open it again.', line: [[-1, -1], [1, 1]], move: [0.9, -0.9], kind: 'valley', unfold: true },
      { text: 'Fold it the other way, corner to corner, then open it again. The creases cross in the middle.', line: [[1, -1], [-1, 1]], move: [-0.9, -0.9], kind: 'valley', unfold: true },
      { text: 'Fold the top left corner to the middle.', line: [[-1, 0], [0, -1]], move: [-0.97, -0.97], kind: 'valley' },
      { text: 'Fold the top right corner to the middle.', line: [[0, -1], [1, 0]], move: [0.97, -0.97], kind: 'valley' },
      { text: 'Fold the bottom right corner to the middle.', line: [[1, 0], [0, 1]], move: [0.97, 0.97], kind: 'valley' },
      { text: 'Fold the bottom left corner to the middle.', line: [[0, 1], [-1, 0]], move: [-0.97, 0.97], kind: 'valley' },
      { text: 'Fold the top corner behind, to the middle of the back.', line: [[-1, -0.5], [1, -0.5]], move: [0, -0.97], kind: 'mountain' },
      { text: 'Fold the right corner behind the same way.', line: [[0.5, -1], [0.5, 1]], move: [0.97, 0], kind: 'mountain' },
      { text: 'Fold the bottom corner behind.', line: [[-1, 0.5], [1, 0.5]], move: [0, 0.97], kind: 'mountain' },
      { text: 'Fold the left corner behind.', line: [[-0.5, -1], [-0.5, 1]], move: [-0.97, 0], kind: 'mountain' },
      { text: 'Fold it in half from side to side, then open it again.', line: [[0, -1], [0, 1]], move: [0.45, 0], kind: 'valley', unfold: true },
      { text: 'Fold it in half from top to bottom, then open it again.', line: [[-1, 0], [1, 0]], move: [0, 0.45], kind: 'valley', unfold: true },
    ],
  },
];
