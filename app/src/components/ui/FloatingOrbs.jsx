export const FloatingOrbs = () => {
  const orbs = [
    { color: "214 243 61",  size: 700, x: "8%",  y: "12%", dur: 20, delay: 0   },
    { color: "184 163 255", size: 560, x: "72%", y: "3%",  dur: 24, delay: -7  },
    { color: "255 181 154", size: 480, x: "55%", y: "68%", dur: 18, delay: -12 },
    { color: "21  22  59",  size: 420, x: "2%",  y: "55%", dur: 26, delay: -5  },
    { color: "23 138 90",   size: 360, x: "82%", y: "80%", dur: 16, delay: -9  },
  ];
  return (
    <div className="orbs-layer" aria-hidden="true">
      {orbs.map((o, i) => (
        <div
          key={i}
          className="orb"
          style={{
            "--orb-r": `rgb(${o.color})`,
            "--orb-size": `${o.size}px`,
            "--orb-dur": `${o.dur}s`,
            "--orb-delay": `${o.delay}s`,
            left: o.x,
            top: o.y,
          }}
        />
      ))}
    </div>
  );
};
