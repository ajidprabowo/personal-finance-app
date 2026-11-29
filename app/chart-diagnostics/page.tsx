'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

const DATA = [
  { label: 'Jan', amount: 120, expense: 70 },
  { label: 'Feb', amount: 185, expense: 95 },
  { label: 'Mar', amount: 150, expense: 88 },
  { label: 'Apr', amount: 230, expense: 110 },
];
const PIE = [{ name: 'Cash', value: 42 }, { name: 'Investments', value: 38 }, { name: 'Other', value: 20 }];
const COLORS = ['#4edea3', '#7bd0ff', '#ffb95f'];

function DiagnosticChart({ title, type, children }: { title: string; type: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, changes: 0 });
  const [svg, setSvg] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const updateViewport = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    updateViewport();
    window.addEventListener('resize', updateViewport);
    const node = ref.current;
    if (!node) return () => window.removeEventListener('resize', updateViewport);
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize((current) => ({ width: entry.contentRect.width, height: entry.contentRect.height, changes: current.changes + 1 }));
    });
    observer.observe(node);
    const timer = window.setInterval(() => {
      const element = node.querySelector('svg');
      const rect = element?.getBoundingClientRect();
      setSvg({ width: rect?.width ?? 0, height: rect?.height ?? 0 });
    }, 400);
    return () => { observer.disconnect(); window.clearInterval(timer); window.removeEventListener('resize', updateViewport); };
  }, []);

  return <section className="min-w-0 rounded-2xl border border-line bg-surface p-4">
    <header className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">{title} · {type}</h2><span className="text-xs text-ink-muted">data: {DATA.length} points</span></header>
    <div ref={ref} data-chart-host={type} className="h-56 w-full min-w-0" aria-label={`${title} chart`}>
      <ResponsiveContainer width="100%" height="100%" minWidth={1} initialDimension={{ width: 320, height: 224 }}>
        {children}
      </ResponsiveContainer>
    </div>
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-ink-muted sm:grid-cols-3">
      <div><dt>Host</dt><dd>{size.width.toFixed(0)} × {size.height.toFixed(0)} px</dd></div>
      <div><dt>SVG</dt><dd>{svg.width.toFixed(0)} × {svg.height.toFixed(0)} px</dd></div>
      <div><dt>ResizeObserver</dt><dd>{size.changes} observations</dd></div>
      <div><dt>Mounted</dt><dd>{svg.width > 0 && svg.height > 0 ? 'SVG detected' : 'Waiting for SVG'}</dd></div>
      <div><dt>Dataset</dt><dd>{DATA.length > 0 ? 'available, finite values' : 'empty'}</dd></div>
      <div><dt>Viewport</dt><dd>{viewport.width} × {viewport.height} px</dd></div>
    </dl>
  </section>;
}

export default function ChartDiagnosticsPage() {
  return <main className="dark min-h-dvh bg-canvas p-3 pb-10 text-ink sm:p-6">
    <div className="mx-auto max-w-4xl space-y-4">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-brand-primary">Temporary diagnostic</p><h1 className="mt-1 text-2xl font-bold">Mobile chart rendering check</h1><p className="mt-2 text-sm text-ink-muted">Deterministic test values only. This page does not read IndexedDB or application financial data.</p></div>
      <DiagnosticChart title="Line" type="LineChart"><LineChart data={DATA} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)"/><XAxis dataKey="label"/><YAxis width={36}/><Tooltip/><Line dataKey="amount" stroke="#4edea3" strokeWidth={3} dot/></LineChart></DiagnosticChart>
      <DiagnosticChart title="Bar" type="BarChart"><BarChart data={DATA} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)"/><XAxis dataKey="label"/><YAxis width={36}/><Tooltip/><Bar dataKey="amount" fill="#4edea3" radius={[5,5,0,0]}/></BarChart></DiagnosticChart>
      <DiagnosticChart title="Pie" type="PieChart"><PieChart><Tooltip/><Pie data={PIE} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={82} label>{PIE.map((entry, index) => <Cell key={entry.name} fill={COLORS[index]}/>)}</Pie></PieChart></DiagnosticChart>
      <DiagnosticChart title="Area" type="AreaChart"><AreaChart data={DATA} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)"/><XAxis dataKey="label"/><YAxis width={36}/><Tooltip/><Area dataKey="amount" stroke="#7bd0ff" fill="#7bd0ff" fillOpacity={0.2}/></AreaChart></DiagnosticChart>
    </div>
  </main>;
}
