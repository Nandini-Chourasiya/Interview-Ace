export const Sparkline = ({ data = [], width = 100, height = 32, color = "var(--ink)" }) => {
  if (!data.length) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const step = width / (data.length - 1 || 1);
  const points = data.map((v, i) => `${i * step},${height - ((v - min) / range) * height}`).join(" ");
  const lastX = (data.length - 1) * step;
  const lastY = height - ((data[data.length - 1] - min) / range) * height;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={points} />
      <circle cx={lastX} cy={lastY} r="2.5" fill={color} />
    </svg>
  );
};

export const Bars = ({ data = [], width = 220, height = 60, color = "var(--ink)" }) => {
  if (!data.length) return null;
  const max = Math.max(...data);
  const bw = width / data.length - 2;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {data.map((v, i) => {
        const h = (v / max) * height;
        return <rect key={i} x={i * (bw + 2)} y={height - h} width={bw} height={h} rx={1} fill={color} opacity={0.4 + (i / data.length) * 0.6} />;
      })}
    </svg>
  );
};
