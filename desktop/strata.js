/**
 * Strata: a 7 x 7 matrix of rounded storage sectors on a disk plinth.
 * The pointer projects onto the fixed ground plane and lifts nearby sectors on
 * individual springs with a clamped falloff; the active sector takes the single
 * bright stroke and the 3 x 3 dot locus while the corner read-out names its sector.
 */
const {
  Cam, clamp, facing, fit, prism, proj, rings, unproj, spring, stepS,
  flatDot, mk, place, pointer, put, reflect, register, disposer, solid,
} = HL;

const N = 7, CELL = 17, FOOT = 13.4, HMAX = 54, EXT = N * CELL, PB = 6;

const falloff = (u) =>
  u <= 0 ? 1 : u <= 0.42 ? 1 - (u / 0.42) * 0.66 : u <= 1 ? 0.34 - ((u - 0.42) / 0.58) * 0.24 : 0.1;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.62);
  fit(
    C,
    [
      [-7, -7, -PB - 10],
      [EXT + 7, EXT + 7, -PB],
      [EXT + 7, -7, -PB],
      [-7, EXT + 7, -PB],
      [0, 0, HMAX + 4],
    ],
    200,
    166,
  );
  const P = proj(C), front = facing(C);
  let R = value * CELL, over = null;

  const g = mk("g", {}, svg), cols = [];
  const [pr, pi] = rings(-7, -7, EXT + 7, EXT + 7, 10, 2.2);
  reflect(svg, g, P, front, pr, -PB, 11);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));

  for (let s = 0; s <= 2 * (N - 1); s++) {
    for (let i = 0; i < N; i++) {
      const j = s - i;
      if (j < 0 || j >= N) continue;
      const u = i / (N - 1), v = j / (N - 1);
      const h0 =
        5 +
        24 * Math.exp(-((u - 0.28) ** 2 + (v - 0.68) ** 2) / 0.08) +
        13 * Math.exp(-((u - 0.76) ** 2 + (v - 0.24) ** 2) / 0.045);
      const x0 = i * CELL + (CELL - FOOT) / 2, y0 = j * CELL + (CELL - FOOT) / 2;
      const [ring, inner] = rings(x0, y0, x0 + FOOT, y0 + FOOT, 3.0, 1.0);
      cols.push({ i, j, h0, ring, inner, sp: spring(h0, { eps: 0.04 }), el: solid(g), drawn: NaN });
    }
  }

  const mark = mk("g", {}, g), md = [];
  for (let k = 0; k < 9; k++) md.push(flatDot(mark, C, 0.6, k === 4 ? "dot" : "dot m"));
  const peak = cols.reduce((a, b) => (b.h0 > a.h0 ? b : a));
  const byCell = new Map();
  cols.forEach((c) => byCell.set(c.i + "," + c.j, c));
  let mc = null, want = peak;

  function syncHighlight() {
    if (want === mc) return;
    if (mc) mc.el.sil.classList.toggle("hi", false);
    mc = want;
    mc.el.sil.classList.toggle("hi", true);
    mc.el.g.after(mark);
  }

  function drawMark() {
    syncHighlight();
    const cx = (mc.i + 0.5) * CELL, cy = (mc.j + 0.5) * CELL, h = Math.max(0.8, mc.sp.x);
    md.forEach((el, k) =>
      place(el, P(cx + ((k % 3) - 1) * 2.8, cy + (Math.floor(k / 3) - 1) * 2.8, h)),
    );
  }

  function drawCol(c) {
    const h = Math.max(0.8, c.sp.x);
    if (h === c.drawn) return;
    c.drawn = h;
    put(c.el, prism(P, front, c.ring, c.inner, 0, h));
  }

  const B = register(stage, (dt) => {
    let m = false;
    for (const c of cols) {
      if (stepS(c.sp, dt)) m = true;
      drawCol(c);
    }
    drawMark();
    return m;
  });
  bag.add(B.unregister);

  function retarget() {
    for (const c of cols) {
      if (!over) {
        c.sp.t = c.h0;
        continue;
      }
      const dx = (c.i + 0.5) * CELL - over[0], dy = (c.j + 0.5) * CELL - over[1];
      c.sp.t = HMAX * falloff(Math.hypot(dx, dy) / R);
    }
    if (over) {
      const i = clamp(Math.floor(over[0] / CELL), 0, N - 1);
      const j = clamp(Math.floor(over[1] / CELL), 0, N - 1);
      want = byCell.get(i + "," + j);
      read.textContent = `sec ${i}·${j}`;
    } else {
      want = peak;
      read.textContent = "rest";
    }
    syncHighlight();
    B.wake();
  }

  bag.add(
    pointer(stage, {
      move: (p) => {
        over = unproj(C, p[0], p[1], 0);
        retarget();
      },
      leave: () => {
        over = null;
        retarget();
      },
    }),
  );
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      R = v * CELL;
      if (over) retarget();
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "strata",
  means: "Storage sectors rise under the pointer to isolate reclaimable blocks from base disk strata.",
  rules: [1, 3, 4, 5, 9],
  range: [1.4, 2.4, 3.8],
  tour: [[148, 156], [248, 146], [202, 198], null],
  mount,
});
