import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, TrendingUp } from 'lucide-react';
import { useFunding } from '../context/FundingContext.jsx';
import { formatCountdown, formatMoney } from '../data/fundingData.js';

function applyFee(gross, feePct) {
  const g = Number(gross) || 0;
  if (g <= 0) return Number(g.toFixed(2));
  return Number((g - (g * feePct) / 100).toFixed(2));
}

function fmtSigned(val, decimals = 2) {
  const n = Number(val) || 0;
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}$${formatMoney(Math.abs(n), decimals)}`;
}

function fmtTick(val) {
  const n = Math.round(val);
  if (n === 0) return '$0';
  return n > 0 ? `+$${n}` : `-$${Math.abs(n)}`;
}

export default function SessionPnlChart() {
  const {
    sessionSeries,
    lastSessionMeta,
    activePlan,
    botStatus,
    sessionRemainingSec,
    sessionDurationSec,
    sessionPnl
  } = useFunding();

  const [mode, setMode] = useState('candles'); // 'candles' | 'line'
  const [hoverIdx, setHoverIdx] = useState(null);

  const feePct =
    botStatus === 'running' || botStatus === 'paused'
      ? activePlan?.profitFeePct ?? 0
      : lastSessionMeta?.feePct ?? activePlan?.profitFeePct ?? 0;

  // Convert raw gross series into after-fee series for accurate "Session P&L after fee" view
  const chartPoints = useMemo(() => {
    const raw = Array.isArray(sessionSeries) ? sessionSeries : [];
    return raw.map((pt) => {
      const openNet = applyFee(pt.open, feePct);
      const closeNet = applyFee(pt.close, feePct);
      const highNet = Math.max(applyFee(pt.high, feePct), openNet, closeNet);
      const lowNet = Math.min(applyFee(pt.low, feePct), openNet, closeNet);
      return {
        ...pt,
        openNet,
        closeNet,
        highNet,
        lowNet,
        netPnl: applyFee(pt.cumulativePnl, feePct)
      };
    });
  }, [sessionSeries, feePct]);

  const fills = useMemo(() => chartPoints.filter((pt) => !pt.isAnchor), [chartPoints]);
  const totalFills = fills.length;
  const winCount = fills.filter((pt) => pt.tradePnl >= 0).length;
  const winRate = totalFills > 0 ? Math.round((winCount / totalFills) * 100) : 0;

  const worstTrade = useMemo(() => {
    if (!totalFills) return lastSessionMeta?.worstTrade ?? 0;
    return Math.min(...fills.map((pt) => pt.tradePnl));
  }, [fills, totalFills, lastSessionMeta]);

  const avgSpread = useMemo(() => {
    if (!totalFills) return lastSessionMeta?.avgSpread ?? 0;
    return Number(
      (fills.reduce((sum, pt) => sum + (pt.spreadPct || 0), 0) / totalFills).toFixed(2)
    );
  }, [fills, totalFills, lastSessionMeta]);

  const elapsedMinutes = useMemo(() => {
    if (botStatus === 'running' || botStatus === 'paused') {
      const sec = Math.max(15, (sessionDurationSec || 0) - (sessionRemainingSec || 0));
      return sec / 60;
    }
    if (lastSessionMeta?.elapsedSec) {
      return Math.max(0.25, lastSessionMeta.elapsedSec / 60);
    }
    return 1;
  }, [botStatus, sessionDurationSec, sessionRemainingSec, lastSessionMeta]);

  const pacePerMin = totalFills > 0 ? (totalFills / elapsedMinutes).toFixed(1) : '0.0';

  const displayNetPnl = useMemo(() => {
    if (botStatus === 'running' || botStatus === 'paused') {
      return applyFee(sessionPnl, feePct);
    }
    if (chartPoints.length > 0) {
      return chartPoints[chartPoints.length - 1].netPnl;
    }
    return 0;
  }, [botStatus, sessionPnl, feePct, chartPoints]);

  const isPositive = displayNetPnl >= 0;

  // Chart SVG dimensions & padding
  const W = 900;
  const H = 250;
  const PAD_L = 16;
  const PAD_R = 76;
  const PAD_T = 22;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  // Dynamic Y domain with clean margins around $0 and min/max values
  const { yMin, yMax, ticks } = useMemo(() => {
    if (!chartPoints.length) {
      return { yMin: -20, yMax: 60, ticks: [60, 40, 20, 0, -20] };
    }
    let minVal = 0;
    let maxVal = 0;
    chartPoints.forEach((p) => {
      if (p.lowNet < minVal) minVal = p.lowNet;
      if (p.highNet > maxVal) maxVal = p.highNet;
    });

    const span = Math.max(20, maxVal - minVal);
    const padTop = Math.max(6, span * 0.16);
    const padBot = Math.max(6, span * 0.18);
    const rawMin = minVal - padBot;
    const rawMax = maxVal + padTop;

    // Choose clean tick step
    const roughStep = (rawMax - rawMin) / 4;
    const niceSteps = [5, 10, 20, 25, 50, 100, 200, 500, 1000, 2500];
    const step = niceSteps.find((s) => s >= roughStep) || Math.ceil(roughStep / 100) * 100;

    const minT = Math.floor(rawMin / step) * step;
    const maxT = Math.ceil(rawMax / step) * step;
    const list = [];
    for (let v = maxT; v >= minT; v -= step) list.push(v);
    if (!list.includes(0) && minT < 0 && maxT > 0) {
      list.push(0);
      list.sort((a, b) => b - a);
    }

    return { yMin: minT, yMax: maxT, ticks: list.slice(0, 7) };
  }, [chartPoints]);

  const toY = (val) => {
    const ratio = (val - yMin) / Math.max(1e-6, yMax - yMin);
    return PAD_T + plotH - ratio * plotH;
  };

  // Reserve small space on the right for the vertical countdown marker
  const livePlotW = plotW * 0.88;
  const count = chartPoints.length;
  const toX = (idx) => {
    if (count <= 1) return PAD_L + 16;
    return PAD_L + (idx / (count - 1)) * livePlotW;
  };

  const markerX = count > 0 ? Math.min(PAD_L + plotW - 14, toX(count - 1) + 18) : PAD_L + livePlotW;
  const candleWidth = Math.max(5, Math.min(18, (livePlotW / Math.max(6, count)) * 0.58));

  const linePath = useMemo(() => {
    if (!chartPoints.length) return '';
    return chartPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(pt.netPnl).toFixed(1)}`)
      .join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartPoints, yMin, yMax]);

  const areaPath = useMemo(() => {
    if (!chartPoints.length) return '';
    const zeroY = Math.min(PAD_T + plotH, Math.max(PAD_T, toY(0)));
    const firstX = toX(0).toFixed(1);
    const lastX = toX(count - 1).toFixed(1);
    return `${linePath} L ${lastX} ${zeroY.toFixed(1)} L ${firstX} ${zeroY.toFixed(1)} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linePath, chartPoints, yMin, yMax]);

  const hovered = hoverIdx !== null && chartPoints[hoverIdx] ? chartPoints[hoverIdx] : null;
  const latestY = chartPoints.length ? toY(displayNetPnl) : toY(0);

  const badgeText =
    botStatus === 'running'
      ? 'Live'
      : botStatus === 'paused'
      ? 'Paused'
      : botStatus === 'cooldown'
      ? 'Last session'
      : chartPoints.length > 0
      ? 'Last session'
      : 'Standby';

  const statusColor =
    botStatus === 'running'
      ? 'text-[#00E599] bg-[#00E599]/15 border-[#00E599]/35'
      : botStatus === 'paused'
      ? 'text-[#00B8FF] bg-[#00B8FF]/15 border-[#00B8FF]/35'
      : botStatus === 'cooldown'
      ? 'text-amber-300 bg-amber-400/15 border-amber-400/35'
      : 'text-coolGray bg-white/[0.06] border-white/15';

  const countdownLabel =
    botStatus === 'running' || botStatus === 'paused'
      ? `${formatCountdown(sessionRemainingSec)} to go`
      : botStatus === 'cooldown'
      ? 'Session closed'
      : 'Ready';

  // Bottom time axis labels
  const bottomLabels = useMemo(() => {
    if (chartPoints.length === 0) return [];
    if (chartPoints.length === 1) return [{ x: toX(0), label: chartPoints[0].time }];
    const mid = Math.floor((chartPoints.length - 1) / 2);
    const items = [
      { x: toX(0), label: chartPoints[0].time },
      { x: toX(chartPoints.length - 1), label: chartPoints[chartPoints.length - 1].time }
    ];
    if (chartPoints.length >= 4) {
      items.splice(1, 0, { x: toX(mid), label: chartPoints[mid].time });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartPoints]);

  return (
    <div className="border-t border-white/[0.07] bg-[#080C15]/80 p-5 sm:p-7">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs sm:text-[13px] font-medium text-coolGray">
              Session P&amp;L after fee
              {feePct > 0 ? ` (${feePct}%)` : ' (0% fee)'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase ${statusColor}`}
            >
              {botStatus === 'running' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#00E599] animate-pulse" />
              )}
              {badgeText}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span
              className={`font-mono text-[2rem] sm:text-[2.4rem] font-bold tracking-tight tabular-nums leading-none ${
                displayNetPnl > 0
                  ? 'text-[#00E599]'
                  : displayNetPnl < 0
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {fmtSigned(displayNetPnl)}
            </span>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-mono text-coolGray">
              <span>
                {botStatus === 'running' || botStatus === 'paused'
                  ? `${formatCountdown(sessionRemainingSec)} left`
                  : lastSessionMeta?.planName
                  ? `${lastSessionMeta.planName} closed ${lastSessionMeta.completedAt}`
                  : 'Deposit $100+ to start'}
              </span>
              <span className="text-white/20">·</span>
              <span>
                <strong className="text-white">{totalFills}</strong> fills
              </span>
              <span className="text-white/20">·</span>
              <span>
                Win rate <strong className={winRate >= 50 ? 'text-[#00E599]' : 'text-white'}>{winRate}%</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Candles | Line Segmented Toggle */}
        <div className="self-start inline-flex items-center p-1 rounded-full bg-[#0F1420] border border-white/[0.08]">
          {[
            { id: 'candles', label: 'Candles', icon: BarChart3 },
            { id: 'line', label: 'Line', icon: TrendingUp }
          ].map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  active ? 'text-[#04110C]' : 'text-coolGray hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="session-chart-mode"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#00E599]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SVG Chart Canvas */}
      <div
        className="relative rounded-2xl bg-[#060910] border border-white/[0.06] overflow-hidden select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {chartPoints.length === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center px-6">
            <p className="font-mono text-sm text-white/85">No session data recorded yet</p>
            <p className="mt-1.5 text-xs text-coolGray max-w-sm">
              Deposit $100+ to unlock a tier and auto-start the bot — live candles and equity ticks
              will stream right here.
            </p>
          </div>
        ) : (
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-[220px] sm:h-[260px] block"
              role="img"
              aria-label="Live session P&L chart after fee"
            >
              <defs>
                <linearGradient id="pnlAreaPos" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00E599" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#00E599" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="pnlAreaNeg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Dashed Horizontal Reference Gridlines + Right Y-Axis Labels */}
              {ticks.map((tick) => {
                const y = toY(tick);
                const isZero = tick === 0;
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + plotW}
                      y2={y}
                      stroke={isZero ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)'}
                      strokeDasharray={isZero ? '4 3' : '3 5'}
                      strokeWidth={isZero ? 1.2 : 1}
                    />
                    <text
                      x={PAD_L + plotW + 10}
                      y={y + 4}
                      fill={isZero ? '#E2E8F0' : '#64748B'}
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {fmtTick(tick)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Dashed Countdown Marker */}
              <line
                x1={markerX}
                y1={PAD_T}
                x2={markerX}
                y2={PAD_T + plotH}
                stroke="rgba(0, 184, 255, 0.4)"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
              <rect
                x={Math.min(markerX - 42, PAD_L + plotW - 88)}
                y={PAD_T + 2}
                width="84"
                height="18"
                rx="9"
                fill="#0D1626"
                stroke="rgba(0,184,255,0.45)"
                strokeWidth="0.9"
              />
              <text
                x={Math.min(markerX, PAD_L + plotW - 46)}
                y={PAD_T + 14}
                textAnchor="middle"
                fill="#7DD3FC"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="600"
              >
                {countdownLabel}
              </text>

              {/* Horizontal live value dashed guide */}
              <line
                x1={PAD_L}
                y1={latestY}
                x2={PAD_L + plotW}
                y2={latestY}
                stroke={isPositive ? 'rgba(0,229,153,0.42)' : 'rgba(244,63,94,0.42)'}
                strokeDasharray="2 3"
                strokeWidth="1"
              />

              {/* Hover vertical crosshair */}
              {hovered && hoverIdx !== null && (
                <line
                  x1={toX(hoverIdx)}
                  y1={PAD_T}
                  x2={toX(hoverIdx)}
                  y2={PAD_T + plotH}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth="1"
                />
              )}

              {/* Data Series: Candles OR Line */}
              {mode === 'line' ? (
                <>
                  <path
                    d={areaPath}
                    fill={isPositive ? 'url(#pnlAreaPos)' : 'url(#pnlAreaNeg)'}
                  />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={isPositive ? '#00E599' : '#F43F5E'}
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {chartPoints.map((pt, i) => {
                    const isLast = i === count - 1;
                    const isHov = i === hoverIdx;
                    if (!isLast && !isHov) return null;
                    const cx = toX(i);
                    const cy = toY(pt.netPnl);
                    return (
                      <g key={pt.id}>
                        {isLast && botStatus === 'running' && (
                          <circle cx={cx} cy={cy} r="9" fill={isPositive ? 'rgba(0,229,153,0.28)' : 'rgba(244,63,94,0.28)'}>
                            <animate attributeName="r" values="6;13;6" dur="2s" repeatCount="indefinite" />
                            <animate attributeName="opacity" values="0.9;0.2;0.9" dur="2s" repeatCount="indefinite" />
                          </circle>
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isHov ? 5 : 4}
                          fill={pt.netPnl >= 0 ? '#00E599' : '#F43F5E'}
                          stroke="#060910"
                          strokeWidth="1.5"
                        />
                      </g>
                    );
                  })}
                </>
              ) : (
                chartPoints.map((pt, i) => {
                  const x = toX(i);
                  const yOpen = toY(pt.openNet);
                  const yClose = toY(pt.closeNet);
                  const yHigh = toY(pt.highNet);
                  const yLow = toY(pt.lowNet);
                  const bodyTop = Math.min(yOpen, yClose);
                  const bodyH = Math.max(pt.isAnchor ? 2 : 4, Math.abs(yClose - yOpen));
                  const bull = pt.closeNet >= pt.openNet;
                  const fill = pt.isAnchor ? '#64748B' : bull ? '#00E599' : '#F43F5E';
                  const isHov = i === hoverIdx;

                  return (
                    <g key={pt.id} opacity={hoverIdx === null || isHov ? 1 : 0.65}>
                      <line
                        x1={x}
                        y1={yHigh}
                        x2={x}
                        y2={yLow}
                        stroke={fill}
                        strokeWidth={isHov ? 2 : 1.4}
                        strokeOpacity="0.85"
                      />
                      <rect
                        x={x - candleWidth / 2}
                        y={bodyTop}
                        width={candleWidth}
                        height={bodyH}
                        rx="2"
                        fill={fill}
                        stroke={isHov ? '#FFFFFF' : 'none'}
                        strokeWidth={isHov ? 1 : 0}
                      />
                    </g>
                  );
                })
              )}

              {/* Right Axis Live P&L Pill Tag */}
              <g>
                <rect
                  x={PAD_L + plotW + 6}
                  y={Math.min(PAD_T + plotH - 12, Math.max(PAD_T - 2, latestY - 10))}
                  width="66"
                  height="20"
                  rx="6"
                  fill={isPositive ? '#00E599' : '#F43F5E'}
                />
                <text
                  x={PAD_L + plotW + 39}
                  y={Math.min(PAD_T + plotH + 2, Math.max(PAD_T + 12, latestY + 4))}
                  textAnchor="middle"
                  fill={isPositive ? '#04110C' : '#FFFFFF'}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {fmtSigned(displayNetPnl, Math.abs(displayNetPnl) >= 100 ? 0 : 2)}
                </text>
              </g>

              {/* Bottom Time Axis Labels */}
              {bottomLabels.map((lbl, idx) => (
                <text
                  key={`${lbl.label}-${idx}`}
                  x={lbl.x}
                  y={H - 10}
                  textAnchor={idx === 0 ? 'start' : idx === bottomLabels.length - 1 ? 'end' : 'middle'}
                  fill="#64748B"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {lbl.label}
                </text>
              ))}

              {/* Invisible Hit Areas for Smooth Pointer Hover */}
              {chartPoints.map((pt, i) => {
                const hitW = Math.max(12, livePlotW / Math.max(1, count));
                return (
                  <rect
                    key={`hit-${pt.id}`}
                    x={toX(i) - hitW / 2}
                    y={PAD_T}
                    width={hitW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIdx(i)}
                    onTouchStart={() => setHoverIdx(i)}
                  />
                );
              })}
            </svg>

            {/* Floating Crosshair Tooltip */}
            {hovered && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-xl bg-[#0B111E]/95 border border-white/15 backdrop-blur-md px-3.5 py-2.5 text-[11px] font-mono shadow-xl space-y-1 min-w-[180px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-white font-bold">{hovered.pair}</span>
                  <span className="text-coolGray">{hovered.time}</span>
                </div>
                {!hovered.isAnchor && (
                  <>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-coolGray">Route</span>
                      <span className="text-[#00B8FF]">{hovered.route}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-coolGray">Spread</span>
                      <span className="text-white">{hovered.spreadPct.toFixed(2)}%</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-coolGray">Fill P&amp;L</span>
                      <span className={hovered.tradePnl >= 0 ? 'text-[#00E599]' : 'text-rose-400'}>
                        {fmtSigned(hovered.tradePnl)}
                      </span>
                    </div>
                  </>
                )}
                <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-4">
                  <span className="text-coolGray">Net Cum.</span>
                  <span className={`font-bold ${hovered.netPnl >= 0 ? 'text-[#00E599]' : 'text-rose-400'}`}>
                    {fmtSigned(hovered.netPnl)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom 3-Metric Strip + Live Market Feed Badge */}
      <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-2.5 flex-1">
          <div className="rounded-xl bg-[#0B101B] border border-white/[0.06] px-3.5 py-2.5">
            <p className="text-[10.5px] font-mono text-coolGray">Worst trade</p>
            <p
              className={`mt-0.5 text-sm font-mono font-bold tabular-nums ${
                worstTrade < 0 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {totalFills > 0 || lastSessionMeta?.totalFills ? fmtSigned(worstTrade) : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B101B] border border-white/[0.06] px-3.5 py-2.5">
            <p className="text-[10.5px] font-mono text-coolGray">Average spread</p>
            <p className="mt-0.5 text-sm font-mono font-bold text-[#00B8FF] tabular-nums">
              {totalFills > 0 || lastSessionMeta?.totalFills ? `${avgSpread.toFixed(2)}%` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B101B] border border-white/[0.06] px-3.5 py-2.5">
            <p className="text-[10.5px] font-mono text-coolGray">Pace</p>
            <p className="mt-0.5 text-sm font-mono font-bold text-white tabular-nums">
              {pacePerMin} <span className="text-[10.5px] font-normal text-coolGray">trades/min</span>
            </p>
          </div>
        </div>

        <div className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 font-mono text-[10.5px] text-coolGray shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00B8FF]" />
          <span>Live market feed</span>
        </div>
      </div>
    </div>
  );
}
