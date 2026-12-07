"use client";

import { useEffect, useRef, useState } from "react";

import type { AnalyticsTrendPoint } from "@/lib/live-analytics";

const HEIGHT = 200;
const PAD = { top: 16, right: 8, bottom: 26, left: 34 };

const dayFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function parseDay(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

function niceMax(value: number): number {
  if (value <= 5) return 5;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value / 4) ?? 10;
  return Math.ceil(value / (step * magnitude)) * step * magnitude;
}

function linePath(points: [number, number][]): string {
  return points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/**
 * 14 günlük ziyaretçi + sayfa görüntüleme grafiği (saf SVG, kütüphanesiz).
 * Genişlik ResizeObserver ile ölçülür, yazılar telefonda küçülmez.
 */
export default function TrafficChart({ trend }: { trend: AnalyticsTrendPoint[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const count = trend.length;
  const innerW = Math.max(10, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const max = niceMax(Math.max(1, ...trend.map((point) => Math.max(point.visitors, point.pageViews))));
  const x = (index: number) => PAD.left + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW);
  const y = (value: number) => PAD.top + innerH - (value / max) * innerH;

  const visitors = trend.map((point, index) => [x(index), y(point.visitors)] as [number, number]);
  const views = trend.map((point, index) => [x(index), y(point.pageViews)] as [number, number]);
  const area = `${linePath(visitors)} L${x(count - 1).toFixed(1)},${(PAD.top + innerH).toFixed(1)} L${x(0).toFixed(1)},${(PAD.top + innerH).toFixed(1)} Z`;
  const ticks = [0, 0.5, 1].map((ratio) => Math.round(max * ratio));
  const labelEvery = width < 420 ? 4 : width < 640 ? 2 : 1;
  const slot = count > 1 ? innerW / (count - 1) : innerW;

  const hovered = hover !== null ? trend[hover] : null;
  const tipW = 150;
  const tipX = hover !== null ? Math.min(Math.max(x(hover) - tipW / 2, 0), width - tipW) : 0;

  const summary = trend
    .map((point) => `${dayFormat.format(parseDay(point.date))}: ${point.visitors} ziyaretçi, ${point.pageViews} görüntüleme`)
    .join("; ");

  return (
    <div ref={wrapRef} onMouseLeave={() => setHover(null)}>
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label={`Son ${count} günün trafiği. ${summary}`}
      >
        <defs>
          <linearGradient id="adash-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e2b100" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#e2b100" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g className="adash-chart__grid">
          {ticks.map((tick) => (
            <line key={tick} x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
          ))}
        </g>
        <g className="adash-chart__axis">
          {ticks.map((tick) => (
            <text key={tick} x={PAD.left - 8} y={y(tick) + 3.5} textAnchor="end">
              {tick.toLocaleString("tr-TR")}
            </text>
          ))}
          {trend.map((point, index) =>
            (count - 1 - index) % labelEvery === 0 ? (
              <text key={point.date} x={x(index)} y={HEIGHT - 6} textAnchor="middle">
                {dayFormat.format(parseDay(point.date))}
              </text>
            ) : null,
          )}
        </g>

        <path d={area} fill="url(#adash-area)" />
        <path d={linePath(views)} fill="none" stroke="#14130f" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d={linePath(visitors)} fill="none" stroke="#c99d00" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />

        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="#14130f" strokeOpacity="0.15" />
        )}
        {visitors.map(([cx, cy], index) =>
          index === hover || index === count - 1 ? (
            <circle key={index} className="adash-chart__dot" cx={cx} cy={cy} r={4} stroke="#c99d00" />
          ) : null,
        )}

        {trend.map((point, index) => (
          <rect
            key={point.date}
            className="adash-chart__hit"
            x={x(index) - slot / 2}
            y={PAD.top}
            width={slot}
            height={innerH}
            onMouseEnter={() => setHover(index)}
            onTouchStart={() => setHover(index)}
          />
        ))}

        {hovered && (
          <g className="adash-chart__tip" transform={`translate(${tipX}, 0)`}>
            <rect width={tipW} height={52} rx={8} />
            <text x={10} y={17} className="is-muted">
              {weekdayFormat.format(parseDay(hovered.date))}
            </text>
            <text x={10} y={32}>
              {hovered.visitors.toLocaleString("tr-TR")} ziyaretçi
            </text>
            <text x={10} y={45} className="is-muted">
              {hovered.pageViews.toLocaleString("tr-TR")} görüntüleme
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
