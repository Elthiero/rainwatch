import React from 'react';

export function PrecipChart({ rows, cityName }) {
  if (!rows || rows.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs font-mono text-light-on-surface-variant">
        No precipitation series available for {cityName}.
      </div>
    );
  }

  // Normalize rows to { date, rain } in chronological left-to-right order
  const chronological = [...rows]
    .map((r) => ({
      date: r.obs_date || r.date,
      rain: Number(r.precip_mm ?? r.rain ?? 0),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const maxRain = Math.max(...chronological.map((d) => d.rain), 10);
  const svgW = 720;
  const svgH = 190;
  const padL = 36;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;
  const barStep = chartW / chronological.length;
  const barW = Math.max(14, barStep * 0.56);

  const points = chronological.map((d, i) => ({
    x: padL + i * barStep + barStep / 2,
    y: padT + chartH - (d.rain / maxRain) * chartH,
    d,
  }));

  const areaPath = [
    `M ${points[0].x} ${padT + chartH}`,
    ...points.map((p) => `L ${p.x} ${p.y}`),
    `L ${points[points.length - 1].x} ${padT + chartH}`,
    'Z',
  ].join(' ');

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-auto block"
      role="img"
      aria-label={`14-day precipitation bar and area chart for ${cityName}`}
    >
      <line
        x1={padL}
        y1={padT}
        x2={svgW - padR}
        y2={padT}
        stroke="#BDC9C6"
        strokeDasharray="3 3"
        strokeWidth="1"
      />
      <line
        x1={padL}
        y1={padT + chartH / 2}
        x2={svgW - padR}
        y2={padT + chartH / 2}
        stroke="#BDC9C6"
        strokeDasharray="3 3"
        strokeWidth="1"
      />
      <line
        x1={padL}
        y1={padT + chartH}
        x2={svgW - padR}
        y2={padT + chartH}
        stroke="#BDC9C6"
        strokeWidth="1"
      />
      <text
        x={padL - 6}
        y={padT + 4}
        textAnchor="end"
        fill="#3E4947"
        fontFamily="Geist Mono, monospace"
        fontSize="10"
      >
        {maxRain.toFixed(0)}
      </text>
      <text
        x={padL - 6}
        y={padT + chartH / 2 + 4}
        textAnchor="end"
        fill="#3E4947"
        fontFamily="Geist Mono, monospace"
        fontSize="10"
      >
        {(maxRain / 2).toFixed(0)}
      </text>
      <text
        x={padL - 6}
        y={padT + chartH + 4}
        textAnchor="end"
        fill="#3E4947"
        fontFamily="Geist Mono, monospace"
        fontSize="10"
      >
        0
      </text>
      <path d={areaPath} fill="#027CBC" fillOpacity="0.12" />
      <path
        d={linePath}
        fill="none"
        stroke="#006398"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      {points.map((p) => {
        const barH = Math.max(2, (p.d.rain / maxRain) * chartH);
        const barX = p.x - barW / 2;
        const barY = padT + chartH - barH;
        return (
          <g key={p.d.date}>
            <rect
              x={barX.toFixed(1)}
              y={barY.toFixed(1)}
              width={barW.toFixed(1)}
              height={barH.toFixed(1)}
              rx="3"
              fill="#027CBC"
              fillOpacity="0.82"
            />
            <text
              x={p.x.toFixed(1)}
              y={svgH - 8}
              textAnchor="middle"
              fill="#3E4947"
              fontFamily="Geist Mono, monospace"
              fontSize="10"
            >
              {p.d.date.slice(5)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
