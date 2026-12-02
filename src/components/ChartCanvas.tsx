import React, { useEffect, useRef } from 'react';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

interface ChartCanvasProps {
  config: ChartConfiguration;
  height?: string | number;
  className?: string;
}

export const ChartCanvas: React.FC<ChartCanvasProps> = ({ config, height = '300px', className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const isDark = document.documentElement.classList.contains('dark');
    Chart.defaults.font.family = 'Cairo, Tahoma, sans-serif';
    Chart.defaults.color = isDark ? '#9aa3ad' : '#6b7280';
    Chart.defaults.borderColor = isDark ? '#333a42' : '#e5e1d8';

    const ctx = canvasRef.current.getContext('2d');
    if (ctx) {
      chartInstanceRef.current = new Chart(ctx, config);
    }

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [config]);

  return (
    <div style={{ position: 'relative', height, width: '100%' }} className={className}>
      <canvas ref={canvasRef} />
    </div>
  );
};
