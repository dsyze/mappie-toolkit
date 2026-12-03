import { interpolate } from "remotion";
import { FONT } from "./fonts";
import { scene } from "./story";

// 叠加面（data/build_overlays.py 生成 src/data/areas.json）：066 黄河新旧河道、决口淹没示意、涡河 / 淮河 / 运河加亮、淮北圩寨小方点。
// 不参与控制区着色，画在湖泊河流之上、路线之下（src/map/MapLayer.tsx）。
export type Area = {
  id: string;
  scene: string;
  until?: string;
  kind: "fill" | "outline" | "hatch" | "river" | "dots";
  // river：线宽（屏幕像素）；dots：小方点的底图坐标
  width?: number;
  pts?: [number, number][];
  color: string;
  opacity: number;
  dash?: [number, number];
  // 本场内淡入的起止（占本场时长的比例）
  at: [number, number];
  label?: string;
  labelXY?: [number, number];
  // 在某场的某段时间里不透明度降到 to 倍（to=0 即去掉）：鼓浪屿英军撤出、大运河漕运中断变暗
  dim?: { scene: string; at: [number, number]; to: number } | { scene: string; at: [number, number]; to: number }[];
  d: string;
  bbox: [number, number, number, number];
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// hatch：细斜线，用面裁切（不用 SVG <pattern>，见 AUTHORITY §4）；hatch 是 MapLayer 的 hatchLines(cam)
export const AreasLayer: React.FC<{ areas: Area[]; frame: number; z: number; rot?: number; hatch?: string }> = ({ areas, frame, z, rot = 0, hatch = "" }) => (
  <>
    {areas.map((a) => {
      const t = scene(a.scene);
      const u = scene(a.until ?? a.scene);
      const end = u.start + u.frames;
      const dims = a.dim ? [a.dim].flat() : [];
      const k =
        interpolate(frame, [t.start + a.at[0] * t.frames, t.start + a.at[1] * t.frames], [0, 1], clamp) *
        interpolate(frame, [end, end + 45], [1, 0], clamp) *
        dims.reduce((acc, d) => acc * interpolate(frame, [scene(d.scene).start + d.at[0] * scene(d.scene).frames, scene(d.scene).start + d.at[1] * scene(d.scene).frames], [1, d.to], clamp), 1);
      if (k <= 0) return null;
      if (a.kind === "dots") {
        const h = 3.2 / z;
        return (
          <g key={a.id} opacity={a.opacity * k}>
            {(a.pts ?? []).map(([x, y], i) => (
              <rect key={i} x={x - h} y={y - h} width={2 * h} height={2 * h} fill={a.color} stroke="#120c08" strokeOpacity={0.6} strokeWidth={1 / z} />
            ))}
          </g>
        );
      }
      const label =
        a.label && a.labelXY ? (
          <g transform={`translate(${a.labelXY[0]} ${a.labelXY[1]}) scale(${1 / z}) rotate(${-rot})`}>
            <text x={-10} y={0} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={26} fontWeight={700} fill={a.color} stroke="#120c08" strokeWidth={5} paintOrder="stroke">
              {a.label}
            </text>
          </g>
        ) : null;
      if (a.kind === "river")
        return (
          <g key={a.id} opacity={a.opacity * k}>
            <path
              d={a.d}
              fill="none"
              stroke={a.color}
              strokeWidth={a.width ?? 2.4}
              strokeLinecap={a.dash ? "butt" : "round"}
              strokeLinejoin="round"
              strokeDasharray={a.dash ? a.dash.map((v) => v / z).join(" ") : undefined}
              vectorEffect="non-scaling-stroke"
            />
            {label}
          </g>
        );
      if (a.kind === "fill") return <path key={a.id} d={a.d} fill={a.color} fillOpacity={a.opacity * k} />;
      if (a.kind === "hatch")
        return (
          <g key={a.id}>
            <clipPath id={`area-${a.id}`}>
              <path d={a.d} />
            </clipPath>
            <path d={hatch} stroke={a.color} strokeOpacity={a.opacity * k} strokeWidth={2 / z} clipPath={`url(#area-${a.id})`} />
          </g>
        );
      return (
        <g key={a.id} opacity={a.opacity * k}>
          <path d={a.d} fill="none" stroke="#120c08" strokeOpacity={0.6} strokeWidth={6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <path
            d={a.d}
            fill="none"
            stroke={a.color}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeDasharray={a.dash ? a.dash.map((v) => v / z).join(" ") : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {a.label && a.labelXY && (
            <g transform={`translate(${a.labelXY[0]} ${a.labelXY[1]}) scale(${1 / z}) rotate(${-rot})`}>
              <text x={-10} y={0} textAnchor="end" dominantBaseline="middle" fontFamily={FONT} fontSize={26} fontWeight={700} fill={a.color} stroke="#120c08" strokeWidth={5} paintOrder="stroke">
                {a.label}
              </text>
            </g>
          )}
        </g>
      );
    })}
  </>
);
