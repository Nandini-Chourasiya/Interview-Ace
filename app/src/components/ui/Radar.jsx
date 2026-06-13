export const Radar = ({ data = [], size = 240, color = "var(--ink)" }) => {
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 32;
  const n = data.length;
  const angle = (i) => (Math.PI * 2 * i) / n - Math.PI / 2;

  const points = data.map((d, i) => {
    const a = angle(i);
    const v = d.value;
    return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v];
  });

  const polygonPoints = points.map((p) => p.join(",")).join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
      {/* Grid rings */}
      {[0.25, 0.5, 0.75, 1].map((scale) => (
        <polygon
          key={scale}
          fill="none"
          stroke="var(--line)"
          strokeWidth="1"
          points={data.map((_, i) => {
            const a = angle(i);
            return `${cx + Math.cos(a) * r * scale},${cy + Math.sin(a) * r * scale}`;
          }).join(" ")}
        />
      ))}
      {/* Spokes */}
      {data.map((_, i) => {
        const a = angle(i);
        return <line key={i} x1={cx} y1={cy} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} stroke="var(--line)" strokeWidth="1" />;
      })}
      {/* Data polygon */}
      <polygon points={polygonPoints} fill={color} fillOpacity="0.12" stroke={color} strokeWidth="1.5" strokeLinejoin="round" style={{ transition: "all 800ms var(--ease-out-quart)" }} />
      {/* Data points */}
      {points.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={color} />)}
      {/* Axis labels */}
      {data.map((d, i) => {
        const a = angle(i);
        const lx = cx + Math.cos(a) * (r + 16);
        const ly = cy + Math.sin(a) * (r + 16);
        return (
          <text
            key={i}
            x={lx}
            y={ly}
            textAnchor={Math.abs(Math.cos(a)) < 0.1 ? "middle" : Math.cos(a) > 0 ? "start" : "end"}
            dominantBaseline={Math.abs(Math.sin(a)) < 0.1 ? "middle" : Math.sin(a) > 0 ? "hanging" : "auto"}
            fontSize="10"
            fontFamily="var(--font-mono)"
            fill="var(--ink-3)"
            className="uppercase tracking-wider"
          >
            {d.axis}
          </text>
        );
      })}
    </svg>
  );
};
