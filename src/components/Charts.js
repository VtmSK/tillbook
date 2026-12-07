import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { width as fontWidth } from '../theme';
import { t } from '../strings';

// Charts follow one set of rules: one blue for data, thin bars with 4px rounded ends,
// hairline grid, text in text colours (never the data colour), a hover tooltip,
// and a table view so every number can be read without the picture.

function useWidth() {
  const ref = useRef(null);
  const [size, setSize] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setSize(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

function niceMax(value) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= value);
  return step * power;
}

// A bar that grows from the baseline: square at the bottom, 4px rounded at the data end.
function columnPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

// A frame for one chart: title, a line on what it shows, and a switch to read it as a table.
export function ChartCard({ title, help, table, children, action }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={2} mb={2}>
        <Box minWidth={0}>
          <Typography variant="h6" component="h2">{title}</Typography>
          {help && <Typography variant="body2" color="text.secondary" mt={0.25}>{help}</Typography>}
        </Box>
        <Box display="flex" gap={1} flexShrink={0} alignItems="center">
          {action}
          {table && (
            <Button size="small" onClick={() => setAsTable((v) => !v)} sx={{ minHeight: 32 }}>
              {asTable ? t('showChart') : t('showTable')}
            </Button>
          )}
        </Box>
      </Box>
      {asTable && table ? <DataTable {...table} /> : children}
    </Box>
  );
}

export function DataTable({ columns, rows }) {
  return (
    <Box sx={{ overflowX: 'auto', maxHeight: 320 }}>
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            {columns.map((column, index) => (
              <TableCell key={column} align={index ? 'right' : 'left'} sx={{ bgcolor: 'background.paper' }}>{column}</TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row[0]}>
              {row.map((cell, index) => (
                <TableCell key={`${row[0]}-${columns[index]}`} align={index ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

// Columns over time. rows: [{ key, label, value, tooltip: [lines] }]
// A key for charts with more than one colour.
export function Legend({ items }) {
  return (
    <Box display="flex" flexWrap="wrap" columnGap={2.5} rowGap={0.5} mb={1.5}>
      {items.map((item) => (
        <Box key={item.label} display="flex" alignItems="center" gap={0.75}>
          <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: item.color, flexShrink: 0 }} />
          <Typography variant="body2" color="text.secondary">{item.label}</Typography>
        </Box>
      ))}
    </Box>
  );
}

export function ColumnChart({ rows, formatTick, height = 200, labelEvery = 1, emptyText }) {
  const [ref, size] = useWidth();
  const [hover, setHover] = useState(null);
  const max = niceMax(Math.max(0, ...rows.map((row) => row.value)));
  const hasData = rows.some((row) => row.value > 0);

  const pad = { top: 12, right: 4, bottom: 26, left: 52 };
  const innerW = Math.max(0, size - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const band = rows.length ? innerW / rows.length : 0;
  const barW = Math.max(2, Math.min(24, band - 2));
  const ticks = [0, max / 2, max];
  const y = (value) => pad.top + innerH - (value / max) * innerH;

  return (
    <Box ref={ref} position="relative" sx={{ userSelect: 'none' }}>
      {size > 0 && (
        <Box
          component="svg"
          width={size}
          height={height}
          role="img"
          aria-label={rows.map((row) => `${row.label}: ${row.tooltip?.[0] ?? row.value}`).join('; ')}
          sx={{ display: 'block', overflow: 'visible' }}
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <Box component="line" x1={pad.left} x2={size - pad.right} y1={y(tick)} y2={y(tick)} sx={(theme) => ({ stroke: theme.palette.book.rule })} strokeWidth="1" shapeRendering="crispEdges" />
              <Box component="text" x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" sx={(theme) => ({ fill: theme.palette.book.faint, fontSize: 11, fontStretch: fontWidth.narrow })}>
                {formatTick(tick)}
              </Box>
            </g>
          ))}
          {rows.map((row, index) => {
            const x = pad.left + index * band + (band - barW) / 2;
            const h = row.value > 0 ? Math.max(2, (row.value / max) * innerH) : 0;
            const dim = hover != null && hover !== index;
            const showLabel = index % labelEvery === 0 || index === rows.length - 1;
            return (
              <g key={row.key}>
                {h > 0 && (row.parts && row.parts.length > 1 ? (() => {
                  // Bottom to top; a 2px surface gap between parts, rounded end on the top part only.
                  const shown = row.parts.filter((part) => part.value > 0);
                  const total = shown.reduce((sum, part) => sum + part.value, 0) || 1;
                  let top = pad.top + innerH;
                  return shown.map((part, partIndex) => {
                    const last = partIndex === shown.length - 1;
                    const full = (part.value / total) * h;
                    const ph = Math.max(1, full - (last ? 0 : 2));
                    top -= full;
                    const y0 = last ? top : top + 2;
                    return (
                      <Box
                        key={part.key}
                        component="path"
                        d={last ? columnPath(x, y0, barW, ph) : `M${x},${y0 + ph}V${y0}H${x + barW}V${y0 + ph}Z`}
                        sx={{ fill: part.color, opacity: dim ? 0.45 : 1, transition: 'opacity 120ms' }}
                      />
                    );
                  });
                })() : (
                  <Box
                    component="path"
                    d={columnPath(x, pad.top + innerH - h, barW, h)}
                    sx={(theme) => ({ fill: row.color || theme.palette.book.chart, opacity: dim ? 0.45 : 1, transition: 'opacity 120ms' })}
                  />
                ))}
                {showLabel && (
                  <Box component="text" x={pad.left + index * band + band / 2} y={height - 8} textAnchor="middle" sx={(theme) => ({ fill: theme.palette.book.faint, fontSize: 11, fontStretch: fontWidth.narrow })}>
                    {row.label}
                  </Box>
                )}
                {/* Hit target: the whole column, much bigger than the bar. */}
                <rect
                  x={pad.left + index * band}
                  y={pad.top}
                  width={band}
                  height={innerH}
                  fill="transparent"
                  onMouseEnter={() => setHover(index)}
                  onTouchStart={() => setHover(index)}
                />
              </g>
            );
          })}
        </Box>
      )}
      {!hasData && emptyText && (
        <Typography variant="body2" color="text.secondary" sx={{ position: 'absolute', top: '40%', left: pad.left, right: 0, textAlign: 'center' }}>
          {emptyText}
        </Typography>
      )}
      {hover != null && rows[hover] && (
        <Box
          role="status"
          sx={(theme) => {
            const center = pad.left + hover * band + band / 2;
            const left = Math.min(Math.max(center, 80), size - 80);
            return {
              position: 'absolute',
              left,
              top: 0,
              transform: 'translate(-50%, -100%)',
              mt: -0.5,
              px: 1.25,
              py: 0.75,
              bgcolor: theme.palette.book.carbon,
              color: theme.palette.book.sheet,
              borderRadius: '4px',
              fontSize: 12,
              lineHeight: 1.45,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              zIndex: 2,
            };
          }}
        >
          <Box fontWeight={650}>{rows[hover].title || rows[hover].label}</Box>
          {(rows[hover].tooltip || []).map((line) => <Box key={line}>{line}</Box>)}
        </Box>
      )}
    </Box>
  );
}

// A ranked list with one thin bar each and the amount at the bar's end.
// rows: [{ key, label, sub, value, display, color }]
export function RankBars({ rows, emptyText, onSelect }) {
  const max = Math.max(0, ...rows.map((row) => row.value));
  if (!rows.length) return <Typography variant="body2" color="text.secondary">{emptyText}</Typography>;
  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {rows.map((row) => {
        const pct = max > 0 ? Math.max(1.5, (row.value / max) * 100) : 0;
        return (
          <Box
            component="li"
            key={row.key}
            title={row.title}
            onClick={onSelect ? () => onSelect(row) : undefined}
            sx={{ cursor: onSelect ? 'pointer' : 'default' }}
          >
            <Box display="flex" justifyContent="space-between" gap={2} mb={0.5} minWidth={0}>
              <Typography variant="body2" noWrap fontWeight={550} minWidth={0}>{row.label}</Typography>
              {row.sub && <Typography variant="body2" color="text.secondary" noWrap flexShrink={0} sx={{ fontStretch: fontWidth.narrow }}>{row.sub}</Typography>}
            </Box>
            <Box display="flex" alignItems="center" gap={1}>
              <Box flex={1} minWidth={0}>
                <Box sx={(theme) => ({ width: `${pct}%`, height: 10, bgcolor: row.color || theme.palette.book.chart, borderRadius: '0 4px 4px 0' })} />
              </Box>
              <Typography variant="body2" fontWeight={650} flexShrink={0} sx={{ minWidth: 72, textAlign: 'right' }}>{row.display}</Typography>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

// One bar split into parts of a whole, with a legend. segments: [{ label, value, display, tone }]
export function SplitBar({ segments }) {
  const total = segments.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const shown = segments.filter((row) => row.value > 0);
  return (
    <Box>
      <Box display="flex" gap="2px" height={20} role="img" aria-label={segments.map((row) => `${row.label}: ${row.display}`).join(', ')}>
        {total > 0 ? shown.map((row, index) => (
          <Box
            key={row.label}
            title={`${row.label}: ${row.display}`}
            sx={(theme) => ({
              flexGrow: row.value,
              flexBasis: 0,
              minWidth: 4,
              bgcolor: theme.palette.book[row.tone],
              borderRadius: `${index === 0 ? 4 : 0}px ${index === shown.length - 1 ? 4 : 0}px ${index === shown.length - 1 ? 4 : 0}px ${index === 0 ? 4 : 0}px`,
            })}
          />
        )) : <Box flex={1} sx={(theme) => ({ bgcolor: theme.palette.book.rule, borderRadius: '4px' })} />}
      </Box>
      <Box display="flex" flexWrap="wrap" columnGap={3} rowGap={1} mt={1.5}>
        {segments.map((row) => (
          <Box key={row.label} display="flex" alignItems="center" gap={1}>
            <Box sx={(theme) => ({ width: 10, height: 10, borderRadius: '2px', bgcolor: theme.palette.book[row.tone], flexShrink: 0 })} />
            <Typography variant="body2" color="text.secondary">{row.label}</Typography>
            <Typography variant="body2" fontWeight={650}>{row.display}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
