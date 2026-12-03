import VO_ZH from "./data/voiceover.json";
import PLANNED from "./data/planned.json";
import NARRATION from "./data/narration.json";
import { EN } from "./i18n/en";
import { LANG } from "./lang";
import type { Asset, Chart, Counter, Mark, Range, Ship, Slick, Smoke, Sparks } from "./map/Effects";

// 分镜表：每场的镜头焦点、地名、屏幕文字、画中画。
// 时长 = 引入留白 + 旁白 + 收尾留白，完全跟着配音走（S01 引入 1.0 秒，其余 0.3 秒；收尾 0.7 秒，S39 2.0 秒）。
// 071 辛亥革命全景篇（AUTHORITY §15.1、§15.2）：二维地图一镜到底。骨架拷自 087，底图、附图框照 067（「中国全境」）。
// 本场内的时刻都用 v(场景, "旁白里的几个字") 写成「这句话开始的时刻」（ve 为结束）：按 src/data/voiceover.json 的字幕时刻（同 data/timing.py）。
// 口径（script.md「本期口径」）：不画遇难者、刑场、任何旗帜；各省换色按今省级区划拼成的行省示意；火点、炮击点为示意。

export const FPS = 30;

// 色块、箭头、图标的势力（script.md 头部「阵营色」，「已定」第 1 项）
export type Owner =
  | "qg" // 清朝：浅中性暖灰（同 048–087）
  | "qgf" // 帕米尔：清朝色再淡一档（同 067，不进图例）
  | "qj" // 清军、北洋军：清朝色深一档 #8a7f68，只做兵种框和箭头，框上写主将
  | "gm" // 革命方（湖北军政府、各省军政府、江浙联军、临时政府）：青绿 #3f9a8c，描线 #86d0c2（不用红色系）
  | "pq" // 清帝退位以后（S36 起）：浅中性色 #cfc8ba，示意政权更替，不铺革命方色
  | "jp" // 日本：品红（本片只有台湾淡铺）
  | "jpl" // 台湾（日本统治，1895 起）：日本色淡铺
  | "ru" // 俄国：淡铺，不加标签，图例不列（script.md：俄国只出指向标签）
  | "nb" // 邻国：淡色，不加标签，图例不列
  | "neu" // 中性灰：转灰的名牌、示意
  | "gold" // 金色细线
  | "other";

export const HERO: Owner | null = null;

// 图例顺序即这里的顺序；箭头、图标、兵种框用这里的颜色（描线色），色块用 FILL_COLORS
export const OWNER_COLORS: Record<Owner, string> = {
  qg: "#e6d9b8",
  qgf: "#e6d9b8",
  qj: "#8a7f68",
  gm: "#86d0c2",
  pq: "#cfc8ba",
  jp: "#d9508a",
  jpl: "#d9508a",
  ru: "#6a9be0",
  nb: "#8c99a0",
  neu: "#b8b0a0",
  gold: "#f0cf7a",
  other: "transparent",
};
export const OWNER_EDGE: Partial<Record<Owner, string>> = {};
export const FILL_COLORS: Partial<Record<Owner, string>> = { qg: "#b9ae99", qgf: "#b9ae99", gm: "#3f9a8c", pq: "#cfc8ba", jpl: "#d9508a", ru: "#6a9be0", nb: "#6f7d86" };
// 清朝淡铺 0.16（同 048–087），帕米尔 0.07，革命方各省 0.35（script.md），退位以后 0.14，台湾 0.28，俄国 0.14，邻国 0.12
export const FILL_OPACITY: Partial<Record<Owner, number>> = { qg: 0.16, qgf: 0.07, gm: 0.35, pq: 0.14, jpl: 0.28, ru: 0.14, nb: 0.12 };
export const HATCHED: Owner[] = [];
export const LEGEND_HIDE: Owner[] = ["qgf", "jp", "ru", "nb", "neu", "gold", "other"];

const OWNER_NAMES_ZH: Record<Owner, string> = {
  qg: "清朝",
  qgf: "",
  qj: "清军 · 北洋军",
  gm: "革命方（宣布独立各省）",
  pq: "清帝退位以后",
  jp: "",
  jpl: "日本统治（台湾）",
  ru: "",
  nb: "",
  neu: "",
  gold: "",
  other: "",
};
export const OWNER_NAMES: Record<Owner, string> =
  LANG === "en" ? { ...OWNER_NAMES_ZH, ...EN.owners } : OWNER_NAMES_ZH;
export const HERO_RENAME: {
  scene: string;
  frac: number;
  before: string;
  owner?: Owner;
} | null = null;

// 路线上的文字。dx、dy：标签相对锚点再偏移（屏幕像素）。只在路线出现的那一场显示
export const ROUTE_LABELS: Record<string, { text: string; at: "start" | "end"; dx?: number; dy?: number }> = {
  rail_06a: { text: "川汉铁路（示意）", at: "start", dx: -60, dy: -50 },
  rail_06b: { text: "粤汉铁路（示意）", at: "end", dx: 20, dy: 40 },
  rail_14: { text: "京汉铁路", at: "start", dx: 20, dy: -40 },
};

// —— 旁白时刻（同 067 的 v()）——
type VoEntry = {
  narration: string;
  planned: number;
  duration: number;
  engine?: string;
  captions: { text: string; start: number; end: number }[];
};
const VO_RAW = VO_ZH as Record<string, VoEntry>;
const NARR = NARRATION as Record<string, string>;
const PLAN = PLANNED as Record<string, number>;
const LEAD_FIRST = 1.0;
const LEAD = 0.3;
const TAIL = 0.7;
const LAST = "S39";
const leadOf = (id: string) => (id === "S01" ? LEAD_FIRST : LEAD);
const tailOf = (id: string) => (id === LAST ? 2.0 : TAIL);
// 还没配音的场景：按 scripts/planned_durations.py 的计划时长减去前后留白，不少于 3 秒
const durOf = (id: string) => VO_RAW[id]?.duration ?? Math.max(3, (PLAN[id] ?? 8) - leadOf(id) - tailOf(id));
const PUNCT = /[\s，。、；：？！「」《》（）“”‘’·—,.;:?!()"']/g;
const norm = (s: string) => s.replace(PUNCT, "");
// 旁白里这句话开始（end = 结束）的秒数：有配音按字幕时刻，在所在那条字幕里按字数插值；没有配音按字数比例
const secOf = (id: string, x: string | number, end = false): number => {
  if (typeof x === "number") return x;
  const key = norm(x);
  const caps = VO_RAW[id]?.captions ?? [];
  if (caps.length) {
    for (const c of caps) {
      const t = norm(c.text);
      const i = t.indexOf(key);
      if (i >= 0) return c.start + ((c.end - c.start) * Math.min(end ? i + key.length : i, t.length)) / Math.max(t.length, 1);
    }
    const full = caps.map((c) => norm(c.text)).join("");
    const i = full.indexOf(key);
    if (i < 0) throw new Error(`${id} 的字幕里找不到「${x}」`);
    return ((i + (end ? key.length : 0)) / full.length) * durOf(id);
  }
  const text = norm(NARR[id] ?? "");
  const i = text.indexOf(key);
  if (i < 0) throw new Error(`${id} 的旁白里找不到「${x}」`);
  return ((i + (end ? key.length : 0)) / text.length) * durOf(id);
};
// 本场比例
const v = (id: string, x: string | number, end = false) =>
  Math.min(1, Math.round(((leadOf(id) + secOf(id, x, end)) / (leadOf(id) + durOf(id) + tailOf(id))) * 1000) / 1000);
// 这句话结束的时刻
const ve = (id: string, x: string) => v(id, x, true);

// 城市上的势力色圆点（src/map/Effects.tsx 的 CityDots），跨场保留。[地名, 场景, 本场比例, 势力]；null = 圆点淡出。
// 武汉三镇、南京、伊犁：起义军占了换青绿，失守换回清朝色
export const CITY_EVENTS: [string, string, number, Owner | null][] = [
  ["wuchang", "S01", ve("S01", "起义军占了武昌全城"), "gm"],
  ["wuchang", "S03", 0.02, null],
  ["wuchang", "S11", ve("S11", "都在起义军手里"), "gm"],
  ["hanyang", "S13", ve("S13", "占了汉阳和汉阳兵工厂"), "gm"],
  ["hankou", "S13", ve("S13", "汉口也到了起义军手里"), "gm"],
  ["hankou", "S15", v("S15", "汉口失守"), "qg"],
  ["hanyang", "S17", ve("S17", "汉阳失守"), "qg"],
  ["wuchang", "S19", 0.03, null],
  ["hankou", "S19", 0.03, null],
  ["hanyang", "S19", 0.03, null],
  ["nanjing", "S21", 0.1, "qg"],
  ["nanjing", "S25", v("S25", "联军进城"), "gm"],
  ["nanjing", "S26", 0.03, null],
  ["yili", "S34", ve("S34", "新军起事"), "gm"],
  ["yili", "S35", 0.03, null],
];

// 界面金色（年份、画中画边框）
export const GOLD = "#d9b061";

export type Placeholder = {
  id: string;
  desc: string;
  // pip：叙事画面，以画中画小框浮在地图上；overlay：直接叠在地图上的元素（黑幕 / 透明图）
  kind: "pip" | "overlay";
  // 在本场中的起止（占本场时长的比例）
  at: [number, number];
};

// 镜头：焦点（地名点 id、"r:" 路线 id、"g:" 分区 id；"wide" = 全图）、最少覆盖多少公里宽、填充比例、屏幕安全区
export type Rect = [number, number, number, number];
export type Shot = {
  // 本场里从哪一刻开始移过去（占比例）；dur：移动用多久（占比例，缺省 1.5 秒）
  at: number;
  dur?: number;
  focus: string[] | "wide";
  minKm?: number;
  fill?: number;
  safe?: Rect;
};

// 地名：id，或带时间窗的 { id, from, to }（占本场比例），同一场里镜头换了位置时只在相应时段显示
export type PlaceRef = string | { id: string; from?: number; to?: number };

// 画外指向标签（067 src/Inset.tsx 的 Pointers）：S29 丹佛、伦敦、巴黎，S33 俄国
export type Pointer = { text: string; x: number; y: number; from: number; to?: number; dir?: "left" | "right" | "up" | "down" };

export type SceneSpec = {
  id: string;
  year: number;
  focus: string[] | "wide";
  // 画面最少覆盖多少公里宽（越小推得越近；缺省 600）
  minKm?: number;
  fill?: number;
  // 本场里镜头再移几次（一镜到底）
  shots?: Shot[];
  places?: PlaceRef[];
  // 地名在本场里改写（from：本场比例）
  relabel?: { id: string; text: string; from?: number }[];
  // 本场里地名放哪边（覆盖 Labels.tsx 的 LABEL_POS）
  labelPos?: Record<string, { above?: true; left?: true; dy?: number }>;
  // 屏幕文字；aside = 旁白没有讲到、由地图补充的内容，画面上以「补注」样式区分
  notes: (string | { text: string; aside: true })[];
  // 屏幕中央的大字（Overlays.tsx 的 CenterTitle）：S02 片名卡
  title?: { text: string; sub?: string; big?: boolean; at: [number, number] };
  // 镜头焦点要落进的屏幕矩形 [x0, y0, x1, y1]；缺省为全屏（有画中画时为左侧）
  safe?: Rect;
  ph?: Placeholder[];
  ships?: Ship[];
  assets?: Asset[];
  range?: Range | Range[];
  chart?: Chart;
  counter?: Counter;
  // 地名点上的金色涟漪；多个时依次出现。rippleT：每个涟漪出现的时刻（占比例）
  ripple?: string | string[];
  rippleT?: number[];
  closeIn?: string;
  // 本场易手的时间窗（占比例）：第一次易手、同一分区第二次易手（S23 山东取消独立）
  own?: [number, number];
  own2?: [number, number];
  marks?: Mark[];
  sparks?: Sparks;
  smoke?: Smoke[];
  slick?: Slick;
  night?: number;
  haze?: number;
  pointers?: Pointer[];
};

const aside = (text: string) => ({ text, aside: true as const });
const pip = (id: string, desc: string, at: [number, number]): Placeholder => ({ id, desc, kind: "pip", at });
const from = (id: string, f: number): PlaceRef => ({ id, from: f });
const win = (id: string, f: number, t: number): PlaceRef => ({ id, from: f, to: t });

// 推近下限：画面宽约 150 km（script.md 头部；不出武汉局部图，已定第 4 项）
const FIELD = 150;

const unit = (at: string, text: string, owner: Owner, f = 0.2, off?: [number, number], side?: number): Mark => ({
  at: [at],
  kind: "unit",
  text,
  owner,
  from: f,
  ...(off ? { off } : {}),
  ...(side !== undefined ? { side } : {}),
});
const flash = (at: string[], f: number, off?: [number, number]): Mark => ({ at, kind: "flash", from: f, ...(off ? { off } : {}) });
const pt = (at: string[], owner: Owner, f: number, off?: [number, number]): Mark => ({ at, kind: "pt", owner, from: f, ...(off ? { off } : {}) });
const tag = (at: string, text: string, owner: Owner, f: number, off?: [number, number], side?: number): Mark => ({
  at: [at],
  kind: "tag",
  text,
  owner,
  from: f,
  ...(off ? { off } : {}),
  ...(side !== undefined ? { side } : {}),
});
const PIPR: Rect = [470, 350, 1000, 880];

const SCENES_ZH: SceneSpec[] = [
  // 序 · 武昌（1911.10.10）
  {
    id: "S01",
    year: 1911,
    focus: ["wuchang", "chuwangtai", "hankou"],
    minKm: FIELD,
    own: [v("S01", "第二天"), ve("S01", "起义军占了武昌全城")],
    places: [win("wuchang", 0.03, v("S01", "四个月后")), win("chuwangtai", v("S01", "冲向楚望台"), v("S01", "四个月后")), from("beijing", v("S01", "清朝皇帝宣布退位"))],
    labelPos: { chuwangtai: { dy: 30 }, wuchang: { left: true } },
    marks: [flash(["c_gong8"], v("S01", "新军工程第八营"), [v("S01", "第二天"), ve("S01", "第二天")])],
    ripple: ["chuwangtai", "beijing"],
    rippleT: [ve("S01", "冲向楚望台的军械库"), v("S01", "清朝皇帝宣布退位")],
    shots: [{ at: v("S01", "四个月后"), focus: "wide", dur: 0.15 }],
    notes: ["1911.10.10 · 武昌", "楚望台军械库"],
  },
  {
    id: "S02",
    year: 1911,
    focus: "wide",
    places: ["beijing", "wuchang", from("nanjing", v("S02", "南京成立了临时政府"))],
    title: { text: "辛亥革命", sub: "1911–1912", big: true, at: [0.02, v("S02", "当时的中国")] },
    notes: ["辛亥革命 · 1911–1912", "宣统三年 · 辛亥年", "二十二行省（内地十八省 · 东三省 · 新疆）"],
  },
  // 一 · 武昌之前（1905–1911）
  {
    id: "S03",
    year: 1905,
    focus: ["tokyo", "guangzhou", "beijing"],
    fill: 0.85,
    own: [0.02, 0.06],
    places: [from("tokyo", v("S03", "在日本东京")), from("guangzhou", v("S03", "在南方各省"))],
    marks: [tag("c_ty03", "中国同盟会", "gm", ve("S03", "成立中国同盟会"), undefined, -1)],
    ripple: "tokyo",
    rippleT: [v("S03", "在日本东京")],
    ph: [pip("S03-P01", "孙中山 · 1905", [v("S03", "孙中山、黄兴等人"), v("S03", "此后几年")])],
    notes: ["中国同盟会 · 1905.8 · 东京", "孙中山　黄兴", aside("右下：孙中山，1905 年")],
  },
  {
    id: "S04",
    year: 1906,
    focus: ["pingxiang", "zhennanguan", "hekou", "huanggang"],
    fill: 0.8,
    places: [from("pingxiang", v("S04", "萍浏醴起义")), from("zhennanguan", v("S04", "广西镇南关起义")), from("huanggang", v("S04", "此外还有广东")),
      from("qinzhou", v("S04", "此外还有广东")), from("hekou", v("S04", "云南等地的多次起事"))],
    relabel: [{ id: "pingxiang", text: "萍乡 · 浏阳 · 醴陵" }],
    labelPos: { zhennanguan: { left: true }, hekou: { left: true } },
    marks: [
      flash(["pingxiang"], v("S04", "萍浏醴起义"), [v("S04", "一九〇七年底"), ve("S04", "一九〇七年底")]),
      flash(["zhennanguan"], v("S04", "广西镇南关起义"), [v("S04", "此外还有广东"), ve("S04", "此外还有广东")]),
      pt(["huanggang", "qinzhou", "hekou"], "neu", v("S04", "此外还有广东")),
      pt(["pingxiang", "zhennanguan"], "neu", ve("S04", "此外还有广东")),
    ],
    notes: ["萍浏醴起义 · 1906.12", "镇南关起义 · 1907.12", "黄冈 · 钦廉 · 河口等（1907–1908）"],
  },
  {
    id: "S05",
    year: 1911,
    focus: ["guangzhou", "huanghuagang"],
    minKm: 300,
    places: ["guangzhou", from("huanghuagang", v("S05", "合葬在城外的黄花岗"))],
    labelPos: { guangzhou: { left: true } },
    marks: [
      flash(["guangzhou"], v("S05", "在广州攻打两广总督衙署"), [v("S05", "起义当天失败"), ve("S05", "起义当天失败")]),
      tag("c_gzym", "两广总督衙署", "gm", v("S05", "攻打两广总督衙署"), [v("S05", "起义当天失败"), ve("S05", "起义当天失败")], -1),
      { kind: "dot", at: ["huanghuagang"], from: v("S05", "合葬在城外的黄花岗") },
    ],
    notes: ["广州起义 · 1911.4.27（宣统三年三月二十九日）", "黄花岗七十二烈士", aside("后查明 86 人（一说）")],
  },
  {
    id: "S06",
    year: 1911,
    focus: ["beijing", "chengdu", "guangzhou", "hankou"],
    fill: 0.8,
    places: ["beijing", from("chengdu", v("S06", "川汉")), from("hankou", v("S06", "川汉")), from("guangzhou", v("S06", "粤汉铁路")), from("yichang", v("S06", "川汉"))],
    labelPos: { chengdu: { left: true }, yichang: { above: true }, hankou: { dy: 30 } },
    marks: [tag("c_tsy", "皇族内阁", "qg", v("S06", "清廷成立了新内阁"), undefined, 1)],
    notes: ["「皇族内阁」· 1911.5.8　13 人中皇族 7 人", "铁路干线国有 · 1911.5.9", aside("川汉、粤汉铁路走向为示意")],
  },
  {
    id: "S07",
    year: 1911,
    focus: ["chengdu", "chongqing", "c_tz3"],
    minKm: 700,
    places: ["chengdu", "chongqing"],
    labelPos: { chengdu: { left: true } },
    marks: [
      flash(["chengdu"], v("S07", "清兵开枪"), [v("S07", "四川各地的同志军"), ve("S07", "四川各地的同志军")]),
      pt(["c_tz1", "c_tz2", "c_tz3", "c_tz4", "c_tz5", "c_tz6"], "gm", v("S07", "四川各地的同志军")),
      pt(["c_tz3", "c_tz2"], "gm", v("S07", "各地成立保路同志会")),
    ],
    notes: ["保路同志会", "成都 · 1911.9.7 · 署理四川总督赵尔丰", "死亡 30 余人（通行说法）"],
  },
  {
    id: "S08",
    year: 1911,
    focus: ["wuchang", "yichang", "chongqing"],
    fill: 0.8,
    places: ["wuchang", "yichang", "chongqing"],
    labelPos: { yichang: { above: true }, chongqing: { above: true } },
    marks: [
      unit("c_dfa", "端方", "qj", v("S08", "跟着端方入川"), undefined, -1),
      tag("c_wenxue", "文学社", "gm", v("S08", "有文学社"), undefined, 1),
      tag("c_gongjin", "共进会", "gm", v("S08", "共进会两个革命团体"), undefined, 1),
    ],
    notes: ["端方带湖北新军一部入川 · 1911.9", "文学社 · 共进会", aside("同盟会中部总会 · 上海")],
  },
  // 二 · 武昌（1911.10）
  {
    id: "S09",
    year: 1911,
    focus: ["hankou", "wuchang", "hanyang"],
    minKm: FIELD,
    places: ["hankou", "wuchang", "hanyang", from("baoshanli", v("S09", "汉口俄租界宝善里"))],
    labelPos: { hankou: { left: true }, hanyang: { left: true } },
    marks: [flash(["baoshanli"], v("S09", "不慎爆炸"), [v("S09", "湖广总督瑞澂"), ve("S09", "湖广总督瑞澂")])],
    notes: ["汉口俄租界 · 宝善里 · 1911.10.9", "彭楚藩 · 刘复基 · 杨洪胜 · 1911.10.10 晨", aside("点位为示意")],
  },
  {
    id: "S10",
    year: 1911,
    focus: ["wuchang", "chuwangtai", "c_gm10a"],
    minKm: FIELD,
    places: ["wuchang", "hankou", "hanyang", from("chuwangtai", v("S10", "占了城南楚望台"))],
    labelPos: { hankou: { left: true }, hanyang: { left: true }, chuwangtai: { left: true, dy: 30 }, wuchang: { dy: -30 } },
    marks: [
      flash(["c_gong8"], v("S10", "工程第八营的士兵先动手"), [v("S10", "城内外的新军各营"), ve("S10", "城内外的新军各营")]),
      ...(["c_gm10a", "c_gm10b", "c_gm10c"] as const).map((id, i) => unit(id, "", "gm", v("S10", "城内外的新军各营") + 0.04 * i)),
    ],
    ripple: "chuwangtai",
    rippleT: [ve("S10", "占了城南楚望台的军械库")],
    notes: ["工程第八营　熊秉坤等", "楚望台军械库 · 1911.10.10 晚（宣统三年八月十九日）"],
  },
  {
    id: "S11",
    year: 1911,
    focus: ["wuchang", "chuwangtai", "hankou"],
    minKm: FIELD,
    own: [v("S11", "到十一日上午"), ve("S11", "都在起义军手里")],
    places: ["wuchang", "hankou", "hanyang"],
    labelPos: { hankou: { left: true }, hanyang: { left: true } },
    marks: [
      flash(["c_yamen"], 0.03, [v("S11", "逃上长江里的兵舰"), ve("S11", "逃上长江里的兵舰")]),
      unit("c_ship11", "瑞澂", "qj", ve("S11", "逃上长江里的兵舰"), undefined, -1),
      unit("c_zb11", "张彪", "qj", ve("S11", "也退出武昌"), undefined, 1),
    ],
    ripple: "wuchang",
    rippleT: [ve("S11", "都在起义军手里")],
    notes: ["瑞澂登楚豫舰　张彪退往汉口", "武昌光复 · 1911.10.11"],
  },
  {
    id: "S12",
    year: 1911,
    focus: ["wuchang", "hankou"],
    minKm: FIELD,
    shots: [{ at: v("S12", "用「中华民国」的名义"), focus: ["wuchang", "nanjing", "xian", "nanchang", "changsha"], fill: 0.8, safe: PIPR }],
    places: ["wuchang", from("nanjing", v("S12", "通电各省")), from("xian", v("S12", "通电各省")), from("changsha", v("S12", "通电各省")), from("nanchang", v("S12", "通电各省"))],
    labelPos: { xian: { above: true } },
    marks: [tag("c_li12", "湖北军政府 · 黎元洪", "gm", v("S12", "任都督"), [v("S12", "用「中华民国」的名义") - 0.02, v("S12", "用「中华民国」的名义")], 1)],
    ph: [pip("S12-P01", "黎元洪", [v("S12", "推举新军第二十一混成协"), 0.98])],
    notes: ["湖北军政府 · 1911.10.11", "都督 · 黎元洪", aside("右下：黎元洪（约 1915 年）")],
  },
  {
    id: "S13",
    year: 1911,
    focus: ["hanyang", "hankou", "wuchang"],
    minKm: FIELD,
    shots: [{ at: v("S13", "武汉三镇"), focus: ["hanyang", "hankou", "wuchang"], minKm: 200 }],
    places: ["wuchang", "hankou", "hanyang", from("arsenal", v("S13", "汉阳兵工厂是"))],
    labelPos: { hankou: { left: true }, hanyang: { left: true, dy: 26 }, arsenal: { left: true } },
    marks: [{ kind: "fort", at: ["arsenal"], owner: "gm", from: v("S13", "汉阳兵工厂是") }],
    notes: ["汉阳 · 1911.10.11 夜　汉阳兵工厂", "汉口 · 1911.10.12"],
  },
  // 三 · 阳夏之战（1911.10–11）
  {
    id: "S14",
    year: 1911,
    focus: ["beijing", "hankou", "zhangde"],
    fill: 0.8,
    places: ["beijing", "hankou", from("xinyang", v("S14", "带北洋军南下")), from("zhangde", v("S14", "回河南老家养病"))],
    relabel: [{ id: "zhangde", text: "彰德（今安阳）" }],
    labelPos: { zhangde: { left: true }, xinyang: { left: true }, hankou: { left: true } },
    marks: [
      ...(["c_yc14a", "c_yc14b", "c_yc14c"] as const).map((id, i) => unit(id, i === 0 ? "荫昌" : "", "qj", v("S14", "带北洋军南下") + 0.04 * i, undefined, 1)),
      tag("c_ysk", "袁世凯", "qg", v("S14", "又起用两年多前被罢免"), undefined, 1),
    ],
    ph: [pip("S14-P01", "袁世凯", [v("S14", "又起用两年多前被罢免"), 0.98])],
    notes: ["荫昌 · 陆军大臣", "袁世凯 · 湖广总督 · 1911.10.14", aside("右下：袁世凯，1898 年油画像")],
  },
  {
    id: "S15",
    year: 1911,
    focus: ["hankou", "liujiamiao", "xiaogan"],
    minKm: FIELD,
    places: ["hankou", "wuchang", from("liujiamiao", v("S15", "刘家庙、大智门一线")), from("dazhimen", v("S15", "大智门一线")), "xiaogan"],
    labelPos: { hankou: { left: true }, dazhimen: { left: true } },
    marks: [
      unit("c_fgz15", "冯国璋", "qj", v("S15", "冯国璋带北洋军"), undefined, -1),
      unit("c_gm15", "", "gm", 0.03, [v("S15", "十一月初"), ve("S15", "汉口失守")]),
      flash(["liujiamiao", "dazhimen"], v("S15", "刘家庙、大智门一线"), [v("S15", "十月二十七日"), ve("S15", "十月二十七日")]),
      flash(["c_fire15a", "c_fire15b", "c_fire15c"], v("S15", "北洋军攻城时放火")),
    ],
    notes: ["冯国璋 · 北洋军　刘家庙 · 大智门", "袁世凯任钦差大臣 · 1911.10.27", "汉口失守 · 1911.11.1　纵火 · 10.30 起（火点示意）"],
  },
  {
    id: "S16",
    year: 1911,
    focus: ["wuchang", "hanyang", "c_gm25b"],
    fill: 0.7,
    minKm: 300,
    shots: [{ at: v("S16", "十一月三日"), focus: ["hanyang", "wuchang", "hankou"], minKm: FIELD, safe: PIPR }],
    places: ["wuchang", "hanyang", "hankou"],
    labelPos: { hankou: { above: true }, hanyang: { left: true, dy: 26 }, wuchang: { dy: 30 } },
    marks: [unit("c_hx16", "黄兴", "gm", ve("S16", "驻在汉阳"), undefined, -1)],
    ph: [pip("S16-P01", "黄兴", [v("S16", "黄兴在同盟会里主持军事"), 0.98])],
    notes: ["黄兴到武昌 · 1911.10.28", "战时总司令 · 1911.11.3", aside("右下：黄兴")],
  },
  {
    id: "S17",
    year: 1911,
    focus: ["hanyang", "hankou", "c_fgz17"],
    minKm: FIELD,
    places: ["hanyang", "hankou", "wuchang"],
    labelPos: { hankou: { above: true }, hanyang: { left: true, dy: 26 }, wuchang: { dy: 30 } },
    marks: [
      ...(["c_hill17a", "c_hill17b", "c_hill17c"] as const).map((id, i) =>
        unit(id, "", "gm", 0.02, [v("S17", "一处处失守") + 0.03 * i, v("S17", "一处处失守") + 0.03 * i + 0.02])),
      unit("c_fgz17", "冯国璋", "qj", v("S17", "冯国璋转攻汉阳"), undefined, -1),
    ],
    notes: ["反攻汉口 · 1911.11.16–17", "汉阳失守 · 1911.11.27"],
  },
  {
    id: "S18",
    year: 1911,
    focus: ["wuchang", "hankou", "hanyang"],
    minKm: FIELD,
    places: ["wuchang", "hankou", "hanyang"],
    labelPos: { hankou: { left: true }, hanyang: { left: true, dy: 30 } },
    marks: [flash(["c_bomb18a", "c_bomb18b"], 0.03, [v("S18", "袁世凯没有下令渡江"), ve("S18", "袁世凯没有下令渡江")])],
    counter: {
      label: "阳夏之战 · 起义军死伤",
      values: [0],
      rows: [{ text: "约 4,000 余至万人以上", src: "张难先《湖北革命知之录》等，说法不一", at: v("S18", "只是起义军一方") }],
      from: v("S18", "阳夏一战前后四十来天"),
      to: 1,
      top: 560,
    },
    notes: ["武汉停战 · 1911.12.1 签约", "阳夏之战 · 1911.10.18–11.27"],
  },
  // 四 · 各省独立（1911.10–12）
  {
    id: "S19",
    year: 1911,
    focus: ["changsha", "xian", "wuchang"],
    fill: 0.75,
    minKm: 1600,
    own: [v("S19", "十月二十二日"), ve("S19", "同一天起事")],
    places: ["wuchang", from("changsha", v("S19", "长沙的新军")), from("xian", v("S19", "西安的新军"))],
    marks: [
      tag("c_jdf", "焦达峰", "gm", v("S19", "推焦达峰为都督"), [v("S19", "就在长沙的一场兵变中被杀"), ve("S19", "就在长沙的一场兵变中被杀")], -1),
      tag("c_zfh", "张凤翙", "gm", v("S19", "推张凤翙为都督"), undefined, -1),
    ],
    ripple: ["changsha", "xian"],
    rippleT: [v("S19", "长沙的新军"), v("S19", "西安的新军")],
    notes: ["湖南 · 长沙 · 1911.10.22 · 焦达峰", "陕西 · 西安 · 1911.10.22 · 张凤翙"],
  },
  {
    id: "S20",
    year: 1911,
    focus: ["jiujiang", "taiyuan", "kunming", "nanchang"],
    fill: 0.85,
    own: [v("S20", "江西九江"), ve("S20", "推蔡锷为都督")],
    places: [from("jiujiang", v("S20", "江西九江")), from("nanchang", v("S20", "南昌先后独立")), from("taiyuan", v("S20", "山西太原")), from("kunming", v("S20", "云南昆明"))],
    labelPos: { jiujiang: { above: true } },
    ripple: ["jiujiang", "nanchang", "taiyuan", "kunming"],
    rippleT: [v("S20", "江西九江"), v("S20", "南昌先后独立"), v("S20", "山西太原"), v("S20", "云南昆明")],
    notes: ["江西 · 九江 10.23 · 南昌 10.31", "山西 · 太原 · 10.29 · 阎锡山", "云南 · 昆明 · 10.30 · 蔡锷（重九起义）"],
  },
  {
    id: "S21",
    year: 1911,
    focus: ["shanghai", "hangzhou", "nanjing", "suzhou"],
    fill: 0.7,
    minKm: 700,
    own: [v("S21", "贵州、浙江相继独立"), ve("S21", "自任都督")],
    places: [from("shanghai", v("S21", "上海的同盟会员")), from("hangzhou", v("S21", "浙江相继独立")), from("suzhou", v("S21", "在苏州宣布独立")), "nanjing"],
    labelPos: { suzhou: { left: true }, nanjing: { above: true } },
    ripple: ["shanghai", "suzhou"],
    rippleT: [v("S21", "攻下江南制造局"), v("S21", "在苏州宣布独立")],
    ph: [pip("S21-P01", "守卫江南制造局的上海起义军", [v("S21", "攻下江南制造局"), 0.98])],
    notes: ["上海 · 1911.11.3–4 · 陈其美", "贵州 11.3　浙江 11.5　江苏（苏州）11.5 · 程德全", aside("右下：守卫江南制造局的上海起义军")],
  },
  {
    id: "S22",
    year: 1911,
    focus: ["guilin", "anqing", "guangzhou", "fuzhou"],
    fill: 0.85,
    own: [v("S22", "接着是广西"), ve("S22", "福州的新军也起事了")],
    places: [from("guilin", v("S22", "接着是广西")), from("anqing", v("S22", "安徽")), from("guangzhou", v("S22", "广东宣布独立")), from("fuzhou", v("S22", "福州的新军"))],
    ripple: ["guangzhou", "fuzhou"],
    rippleT: [v("S22", "广东宣布独立"), v("S22", "福州的新军")],
    notes: ["广西 11.7　安徽 11.8", "广东 · 1911.11.9 · 胡汉民", "福建 · 福州 · 1911.11.9"],
  },
  {
    id: "S23",
    year: 1911,
    focus: ["jinan", "chengdu", "chongqing"],
    fill: 0.8,
    own: [v("S23", "山东巡抚孙宝琦"), ve("S23", "成都也宣布独立")],
    own2: [v("S23", "十几天后又取消了"), ve("S23", "十几天后又取消了")],
    places: [from("jinan", v("S23", "山东巡抚")), from("chongqing", v("S23", "重庆成立蜀军政府")), from("chengdu", v("S23", "成都也宣布独立"))],
    ripple: ["chongqing", "chengdu"],
    rippleT: [v("S23", "重庆成立蜀军政府"), v("S23", "成都也宣布独立")],
    notes: ["山东 · 1911.11.13（11.24 取消）", "重庆 · 蜀军政府 · 11.22", "成都 · 大汉四川军政府 · 11.27"],
  },
  {
    id: "S24",
    year: 1911,
    focus: ["beijing", "luanzhou", "shijiazhuang", "tianjin"],
    fill: 0.8,
    places: ["beijing", "tianjin", from("luanzhou", v("S24", "驻在直隶滦州")), from("shijiazhuang", v("S24", "吴禄贞准备在石家庄起事"))],
    labelPos: { tianjin: { left: true } },
    marks: [
      tag("luanzhou", "联名通电", "qj", v("S24", "联名通电"), [v("S24", "吴禄贞"), ve("S24", "吴禄贞")], -1),
      tag("c_wlz", "吴禄贞", "gm", v("S24", "吴禄贞准备"), [v("S24", "被刺杀"), ve("S24", "被刺杀")], -1),
    ],
    notes: ["滦州兵谏 · 1911.10.29", "吴禄贞遇刺 · 石家庄 · 1911.11.7"],
  },
  {
    id: "S25",
    year: 1911,
    focus: ["nanjing", "zhenjiang", "tianbao"],
    minKm: 250,
    shots: [{ at: v("S25", "张勋带残部"), focus: ["nanjing", "xuzhou"], fill: 0.75 }],
    places: ["nanjing", "zhenjiang", from("tianbao", v("S25", "先攻下城外紫金山")), from("xuzhou", v("S25", "张勋带残部"))],
    labelPos: { nanjing: { left: true }, tianbao: { above: true } },
    marks: [
      unit("c_zx25", "张勋", "qj", 0.03, [v("S25", "张勋带残部") - 0.02, v("S25", "张勋带残部")], -1),
      flash(["tianbao"], v("S25", "先攻下城外紫金山"), [v("S25", "十二月二日"), ve("S25", "十二月二日")]),
    ],
    ripple: "nanjing",
    rippleT: [v("S25", "联军进城")],
    notes: ["江浙联军　天堡城（紫金山）", "南京光复 · 1911.12.2", "张勋退往徐州"],
  },
  {
    id: "S26",
    year: 1911,
    focus: "wide",
    places: ["beijing", "wuchang", "nanjing"],
    counter: {
      label: "宣布独立：14 省",
      values: [0],
      rows: [
        { text: "湖北 10.11　湖南 10.22", src: "", at: v("S26", "已经有十四个宣布独立") },
        { text: "陕西 10.22　江西 10.23", src: "", at: v("S26", "已经有十四个宣布独立") + 0.02 },
        { text: "山西 10.29　云南 10.30", src: "", at: v("S26", "已经有十四个宣布独立") + 0.04 },
        { text: "贵州 11.3　浙江 11.5", src: "", at: v("S26", "已经有十四个宣布独立") + 0.06 },
        { text: "江苏 11.5　广西 11.7", src: "", at: v("S26", "已经有十四个宣布独立") + 0.08 },
        { text: "安徽 11.8　广东 11.9", src: "", at: v("S26", "已经有十四个宣布独立") + 0.1 },
        { text: "福建 11.9　四川 11.27", src: "", at: v("S26", "已经有十四个宣布独立") + 0.12 },
      ],
      from: v("S26", "已经有十四个宣布独立"),
      to: 1,
      top: 300,
      left: 1380,
    },
    notes: [aside("另山东 11.13 宣布、11.24 取消；日期取起义或宣布独立当日")],
  },
  // 五 · 南北议和（1911.11–1912.2）
  {
    id: "S27",
    year: 1911,
    focus: ["beijing", "c_ysk27", "c_zf27"],
    minKm: 400,
    places: ["beijing"],
    labelPos: { beijing: { left: true } },
    marks: [
      tag("c_ysk27", "内阁总理大臣 · 袁世凯", "qg", v("S27", "清廷任命袁世凯"), undefined, 1),
      tag("c_zf27", "摄政王载沣", "qg", 0.03, [v("S27", "摄政王载沣辞去摄政"), ve("S27", "摄政王载沣辞去摄政")], -1),
    ],
    ripple: "beijing",
    rippleT: [v("S27", "十六日组成新内阁")],
    notes: ["袁世凯任内阁总理大臣 · 1911.11.1", "到北京 11.13　组阁 11.16", "载沣辞摄政王 · 1911.12.6"],
  },
  {
    id: "S28",
    year: 1911,
    focus: ["beijing", "shanghai", "wuchang"],
    fill: 0.8,
    places: ["beijing", "wuchang", "shanghai"],
    marks: [tag("c_tsy28", "唐绍仪", "qg", v("S28", "北方代表唐绍仪"), undefined, -1), tag("c_wtf", "伍廷芳", "gm", v("S28", "南方代表伍廷芳"), undefined, 1)],
    ripple: "shanghai",
    rippleT: [v("S28", "在上海英租界的市政厅")],
    notes: ["南北议和 · 上海 · 1911.12.18", "北方代表 · 唐绍仪　南方代表 · 伍廷芳"],
  },
  {
    id: "S29",
    year: 1911,
    focus: ["shanghai", "nanjing", "beijing"],
    fill: 0.7,
    places: ["shanghai", "nanjing"],
    marks: [tag("c_sun29", "孙中山", "gm", ve("S29", "回到上海"), undefined, 1)],
    pointers: [{ text: "丹佛 · 伦敦 · 巴黎", x: 1150, y: 360, dir: "right", from: v("S29", "正在美国的丹佛") }],
    ph: [pip("S29-P01", "孙中山 · 1911", [v("S29", "他从报纸上得知消息"), 0.98])],
    notes: ["孙中山在丹佛 · 1911.10", "经伦敦、巴黎　抵上海 · 1911.12.25", aside("右下：孙中山，1911 年")],
  },
  {
    id: "S30",
    year: 1911,
    focus: ["nanjing"],
    minKm: 400,
    places: ["nanjing"],
    marks: [tag("c_lzf", "十七省代表会议", "gm", 0.04, undefined, 1)],
    ripple: "nanjing",
    rippleT: [v("S30", "选举临时大总统")],
    counter: {
      label: "临时大总统选举（每省一票）",
      values: [0],
      rows: [
        { text: "孙中山 16 票", src: "当选", at: v("S30", "孙中山得十六票") },
        { text: "黄兴 1 票", src: "", at: v("S30", "另一票投给了黄兴") },
      ],
      from: v("S30", "每省一票"),
      to: 1,
      top: 560,
    },
    notes: ["十七省代表会议 · 南京 · 1911.12.29"],
  },
  {
    id: "S31",
    year: 1912,
    focus: ["nanjing"],
    minKm: 400,
    shots: [{ at: v("S31", "中华民国临时政府成立"), focus: ["nanjing", "chengdu", "guangzhou", "xian", "kunming"], fill: 0.85 }],
    places: ["nanjing"],
    marks: [tag("c_lzf", "中华民国临时政府", "gm", v("S31", "孙中山在南京就任"), undefined, 1)],
    ripple: "nanjing",
    rippleT: [v("S31", "孙中山在南京就任")],
    notes: ["中华民国临时政府 · 1912.1.1 · 南京", "临时大总统 · 孙中山　民国元年", "临时参议院 · 1912.1.28"],
  },
  {
    id: "S32",
    year: 1912,
    focus: ["nanjing", "beijing", "c_dqr"],
    fill: 0.8,
    places: ["nanjing", "beijing"],
    marks: [tag("c_lzf", "孙中山", "gm", v("S32", "孙中山公开表示"), undefined, 1), unit("c_dqr", "段祺瑞等", "qj", v("S32", "段祺瑞等四十多名北洋将领"), undefined, -1)],
    notes: ["孙中山声明 · 1912.1.22", "段祺瑞等北洋将领联名电 · 1912.1.26", aside("47 人，后增至 50 人")],
  },
  // 六 · 边疆（1911.11–1912）
  {
    id: "S33",
    year: 1911,
    focus: ["kulun", "beijing", "mongolia"],
    fill: 0.75,
    safe: [470, 430, 1680, 880],
    minKm: 2500,
    places: ["kulun", "beijing", "mongolia"],
    relabel: [{ id: "kulun", text: "库伦（今乌兰巴托）" }],
    labelPos: { kulun: { dy: 30 } },
    marks: [tag("c_kulun33", "「独立」", "neu", v("S33", "宣布「独立」"), undefined, 1)],
    pointers: [{ text: "俄国", x: 900, y: 360, dir: "up", from: v("S33", "在俄国支持下") }],
    notes: ["库伦 · 1911.12", "库伦办事大臣三多被逐", aside("民国政府不予承认；1915 年《中俄蒙协约》改称「自治」")],
  },
  {
    id: "S34",
    year: 1912,
    focus: ["lhasa", "yili", "dihua"],
    fill: 0.8,
    places: ["lhasa", "yili", "dihua", "tibet"],
    marks: [tag("c_lhasa34", "驻藏川军哗变", "neu", v("S34", "发生哗变"), undefined, 1)],
    ripple: "yili",
    rippleT: [ve("S34", "新军起事")],
    notes: ["拉萨 · 驻藏川军哗变 · 1911 冬–1912", "议和 · 1912.8 · 经印度撤回", "伊犁起义 · 1912.1.7　新伊大都督府"],
  },
  // 七 · 退位（1912.2–3）
  {
    id: "S35",
    year: 1912,
    focus: ["beijing"],
    minKm: 300,
    places: ["beijing", "tianjin"],
    counter: {
      label: "《清室优待条件》",
      values: [0],
      rows: [
        { text: "皇帝尊号不废", src: "", at: v("S35", "皇帝尊号不废") },
        { text: "暂居宫中", src: "", at: v("S35", "暂居宫中") },
        { text: "岁用四百万两", src: "改铸新币后改为四百万元", at: v("S35", "民国每年拨给") },
      ],
      from: v("S35", "条件是"),
      to: 1,
      top: 520,
    },
    notes: ["《清室优待条件》", "南京参议院议决 · 1912.2 上旬"],
  },
  {
    id: "S36",
    year: 1912,
    focus: ["beijing"],
    minKm: 300,
    own: [ve("S36", "颁布退位诏书"), ve("S36", "颁布退位诏书") + 0.12],
    shots: [{ at: ve("S36", "颁布退位诏书") - 0.03, focus: "wide", dur: 0.12 }],
    places: ["beijing"],
    ripple: "beijing",
    rippleT: [v("S36", "颁布退位诏书")],
    ph: [pip("S36-P01", "清帝退位诏书", [v("S36", "诏书里写明"), 0.98])],
    notes: ["清帝退位诏书 · 1912.2.12（宣统三年十二月二十五日）", "隆裕太后 · 宣统帝溥仪"],
  },
  {
    id: "S37",
    year: 1912,
    focus: ["nanjing", "beijing"],
    fill: 0.75,
    places: ["nanjing", "beijing"],
    marks: [tag("c_lzf", "临时参议院", "gm", 0.03, undefined, 1), tag("c_ysk37", "临时大总统 · 袁世凯", "neu", ve("S37", "选举袁世凯为临时大总统"), undefined, 1)],
    notes: ["孙中山辞职 · 1912.2.13", "参议院选举袁世凯 · 1912.2.15（17 票全票）", aside("孙中山辞职咨文所提：设南京、南下就职、遵守约法")],
  },
  {
    id: "S38",
    year: 1912,
    focus: ["beijing", "tianjin", "baoding"],
    fill: 0.8,
    places: ["beijing", from("tianjin", v("S38", "天津、保定")), from("baoding", v("S38", "保定也接连发生兵变"))],
    labelPos: { tianjin: { left: true } },
    marks: [
      tag("c_cyp", "蔡元培等", "neu", v("S38", "南京派蔡元培等人到北京"), undefined, -1),
      flash(["c_fire38a", "c_fire38b"], v("S38", "北洋军第三镇发生兵变")),
      flash(["tianjin", "baoding"], v("S38", "天津、保定也接连发生兵变")),
    ],
    notes: ["迎袁专使 · 蔡元培等 · 1912.2 底抵京", "北京兵变 · 1912.2.29", "天津 · 保定兵变 · 1912.3 初", aside("火点为示意")],
  },
  // 尾声 · 北京（1912.3）
  {
    id: "S39",
    year: 1912,
    focus: ["beijing"],
    minKm: 400,
    own: [v("S39", "从武昌那个晚上算起"), 0.92],
    shots: [{ at: v("S39", "从武昌那个晚上算起") - 0.04, focus: "wide", dur: 0.2 }],
    places: ["beijing", from("wuchang", v("S39", "从武昌那个晚上算起"))],
    marks: [tag("c_ysk37", "临时大总统 · 袁世凯", "neu", v("S39", "袁世凯在北京就任"), [v("S39", "从武昌那个晚上算起") - 0.04, v("S39", "从武昌那个晚上算起")], 1)],
    ripple: ["beijing", "wuchang"],
    rippleT: [v("S39", "袁世凯在北京就任"), v("S39", "从武昌那个晚上算起") + 0.08],
    notes: ["《中华民国临时约法》· 1912.3.8", "袁世凯在北京就任临时大总统 · 1912.3.10"],
  },
];

export const SCENES: SceneSpec[] = SCENES_ZH;

// 还没配音的场景：旁白时长按 scripts/planned_durations.py 的计划时长，不挂音频
export const VOICE: Record<string, VoEntry> = new Proxy(VO_RAW, {
  get: (o, k: string) => {
    if (o[k]) return o[k];
    const sec = durOf(k);
    return { narration: "", planned: sec, duration: sec, captions: [] };
  },
});

export type SceneTiming = {
  spec: SceneSpec;
  start: number;
  frames: number;
  voiceFrom: number;
};

// 不分章节（用户要求不要章节大标题）；片头留 1 秒给黑场淡入；收尾留白同 v()（S39 2 秒）
export const TIMING: SceneTiming[] = (() => {
  let t = 0;
  return SCENES.map((spec) => {
    const vo = VOICE[spec.id];
    const lead = leadOf(spec.id);
    const sec = lead + vo.duration + tailOf(spec.id);
    const frames = Math.round(sec * FPS);
    const start = t;
    t += frames;
    return {
      spec,
      start,
      frames,
      voiceFrom: start + Math.round(lead * FPS),
    };
  });
})();

// 地图部分结束的帧，也就是全片结束
export const MAIN_END = (() => {
  const last = TIMING[TIMING.length - 1];
  return last.start + last.frames;
})();
// 不要片尾字幕（用户要求）；数据来源、配乐署名放在视频简介里，见 README
export const TOTAL = MAIN_END;

export const scene = (id: string) => TIMING.find((s) => s.spec.id === id)!;
export const sceneAt = (frame: number) =>
  TIMING.find((s) => frame >= s.start && frame < s.start + s.frames) ??
  TIMING[TIMING.length - 1];

// 地名引用的 id 与时间窗
export const placeRef = (p: PlaceRef) => (typeof p === "string" ? { id: p, from: 0, to: 1 } : { id: p.id, from: p.from ?? 0, to: p.to ?? 1 });
