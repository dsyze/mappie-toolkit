import { Owner, TIMING, scene } from "../story";
import { MAP, place, region } from "./data";

// 分区易手时间表：由 regions-seeds.geojson 的 history 推出。
// 同一场里的易手在本场 20%–65% 区间内按种子顺序错开；同一分区在同一场里第二次易手放在 72%–90%。
// 场景写了 own / own2（story.ts）时用它的时间窗，对到旁白说「占领」「撤出」的时刻。
const FIRST: [number, number] = [0.2, 0.65];
const SECOND: [number, number] = [0.72, 0.9];
export const CHANGE_FRAMES = 24;

type Change = { f: number; from: Owner; to: Owner };

export const CHANGES: Record<string, Change[]> = (() => {
  const perScene: Record<string, { region: string; owner: Owner; k: number }[]> = {};
  for (const r of MAP.regions) {
    const seen: Record<string, number> = {};
    for (const h of r.history) {
      const k = seen[h.scene] ?? 0;
      seen[h.scene] = k + 1;
      (perScene[h.scene] ??= []).push({ region: r.id, owner: h.owner, k });
    }
  }
  const out: Record<string, Change[]> = {};
  for (const r of MAP.regions) out[r.id] = [];
  for (const t of TIMING) {
    const list = perScene[t.spec.id] ?? [];
    for (const k of [0, 1]) {
      const items = list.filter((x) => x.k === k);
      // 合围：按离目标由远到近排，免得按种子顺序逐行扫过、近景里像棋盘格
      const c = t.spec.closeIn ? place(t.spec.closeIn).xy : null;
      if (c) {
        const d = (id: string) => Math.hypot(region(id).seed[0] - c[0], region(id).seed[1] - c[1]);
        items.sort((p, q) => d(q.region) - d(p.region));
      }
      const [a, b] = k === 0 ? (t.spec.own ?? FIRST) : (t.spec.own2 ?? SECOND);
      items.forEach((x, i) => {
        const frac = items.length > 1 ? a + ((b - a) * i) / (items.length - 1) : (a + b) / 2;
        const changes = out[x.region];
        const from = changes.length ? changes[changes.length - 1].to : (region(x.region).initial ?? "other");
        changes.push({ f: t.start + Math.round(frac * t.frames), from, to: x.owner });
      });
    }
  }
  return out;
})();

// 某帧某分区的势力，以及正在进行的易手（0..1）
export const ownerAt = (id: string, frame: number) => {
  let owner: Owner = region(id).initial ?? "other";
  for (const c of CHANGES[id]) {
    if (frame < c.f) break;
    const p = (frame - c.f) / CHANGE_FRAMES;
    if (p < 1) return { owner: c.to, from: c.from, p };
    owner = c.to;
  }
  return { owner, from: owner, p: 1 };
};

export const sceneStart = (id: string) => scene(id).start;
