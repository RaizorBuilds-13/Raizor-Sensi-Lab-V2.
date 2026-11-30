import React from 'react';

interface CurvePoint {
  dragSpeed: string;
  outputGain: number;
}

export const SensitivityChart: React.FC<{
  points: CurvePoint[];
  maxSens: number;
}> = ({ points, maxSens }) => {
  const width = 560;
  const height = 190;
  const padL = 40;
  const padR = 40;
  const padT = 22;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const coords = points.map((pt, idx) => {
    const x = padL + (idx / Math.max(1, points.length - 1)) * innerW;
    const y = padT + innerH - (Math.min(maxSens, pt.outputGain) / Math.max(1, maxSens)) * innerH;
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1]?.x ?? padL} ${padT + innerH} L ${padL} ${padT + innerH} Z`;

  const gridTicks = [0, 50, 100, 150, 200].filter((t) => t <= maxSens);

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label="OB55 Drag Velocity Response Curve"
      >
        <defs>
          <linearGradient id="crimsonArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DC2626" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#DC2626" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridTicks.map((tick) => {
          const y = padT + innerH - (tick / maxSens) * innerH;
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#23252f" strokeWidth="1" />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-zinc-500 text-[10px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#crimsonArea)" />
        <path d={linePath} fill="none" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {coords.map((pt) => (
          <g key={pt.dragSpeed}>
            <circle cx={pt.x} cy={pt.y} r="4.5" fill="#070709" stroke="#EF4444" strokeWidth="2.5" />
            <text
              x={pt.x}
              y={pt.y - 10}
              textAnchor="middle"
              className="fill-zinc-200 text-[10px] font-mono font-semibold"
            >
              {pt.outputGain}
            </text>
            <text
              x={pt.x}
              y={height - 10}
              textAnchor="middle"
              className="fill-zinc-400 text-[10px]"
            >
              {pt.dragSpeed}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};
