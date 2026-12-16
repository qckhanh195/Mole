import { useEffect, useRef, useState } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    HL?: any;
  }
}

interface HairlineStrataProps {
  caption?: string;
  className?: string;
}

const TOUR_STOPS: Array<[number, number] | null> = [
  [148, 156],
  [248, 146],
  [202, 198],
  null,
];

export function HairlineStrata({ caption, className = "" }: HairlineStrataProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tourRef = useRef<{ stop: () => void } | null>(null);
  const [readout, setReadout] = useState("rest");
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    const HL = window.HL;
    if (!stage || !HL) return;

    HL.inject(document);
    stage.replaceChildren();
    stage.setAttribute("data-hairline", "strata");
    stage.setAttribute("role", "img");
    stage.setAttribute(
      "aria-label",
      "Storage sectors rise under the pointer to isolate reclaimable blocks from base disk strata.",
    );

    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
    const read = {
      get textContent() {
        return readout;
      },
      set textContent(v: string) {
        setReadout(v || "rest");
      },
    };

    const {
      Cam, clamp, facing, fit, prism, proj, rings, unproj, spring, stepS,
      flatDot, mk, place, pointer, put, reflect, register, disposer, solid,
    } = HL;

    const N = 7, CELL = 17, FOOT = 13.4, HMAX = 54, EXT = N * CELL, PB = 6;
    const falloff = (u: number) =>
      u <= 0 ? 1 : u <= 0.42 ? 1 - (u / 0.42) * 0.66 : u <= 1 ? 0.34 - ((u - 0.42) / 0.58) * 0.24 : 0.1;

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
    const R = 2.4 * CELL;
    let over: [number, number] | null = null;

    const g = mk("g", {}, svg);
    const cols: any[] = [];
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

    const mark = mk("g", {}, g);
    const md: any[] = [];
    for (let k = 0; k < 9; k++) md.push(flatDot(mark, C, 0.6, k === 4 ? "dot" : "dot m"));
    const peak = cols.reduce((a, b) => (b.h0 > a.h0 ? b : a));
    const byCell = new Map<string, any>();
    cols.forEach((c) => byCell.set(`${c.i},${c.j}`, c));
    let mc: any = null;
    let want: any = peak;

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

    function drawCol(c: any) {
      const h = Math.max(0.8, c.sp.x);
      if (h === c.drawn) return;
      c.drawn = h;
      put(c.el, prism(P, front, c.ring, c.inner, 0, h));
    }

    const B = register(stage, (dt: number) => {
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
        want = byCell.get(`${i},${j}`);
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
        move: (p: [number, number]) => {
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

    return () => {
      if (tourRef.current) {
        tourRef.current.stop();
        tourRef.current = null;
      }
      bag.dispose();
    };
  }, []);

  const toggleTour = () => {
    const stage = stageRef.current;
    const HL = window.HL;
    if (!stage || !HL) return;
    if (playing && tourRef.current) {
      tourRef.current.stop();
      tourRef.current = null;
      setPlaying(false);
    } else {
      tourRef.current = HL.tour(stage, TOUR_STOPS);
      setPlaying(true);
    }
  };

  return (
    <div
      className={`relative rounded-xl border border-[#2A2F3F] bg-[#0F1117] overflow-hidden select-none ${className}`}
    >
      <div className="absolute top-3 left-3.5 right-3.5 z-10 flex items-center justify-between pointer-events-none">
        <span className="font-mono-tabular text-[11px] text-[#6B7280]">
          strata · disk sectors
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTour}
            className="pointer-events-auto font-mono-tabular text-[11px] px-2 py-0.5 rounded border border-[#2A2F3F] bg-[#181B24]/90 text-[#9CA3AF] hover:text-[#F3F4F6] hover:border-[#3B4256] cursor-pointer transition-colors"
          >
            {playing ? "stop tour" : "auto tour"}
          </button>
          <span className="font-mono-tabular text-[11px] text-[#10B981] min-w-[6ch] text-right">
            {readout}
          </span>
        </div>
      </div>
      <div ref={stageRef} className="w-full max-w-[380px] mx-auto pt-3" />
      {caption && (
        <div className="px-4 pb-3 text-center text-xs text-[#9CA3AF]">{caption}</div>
      )}
    </div>
  );
}
