import { useState, useEffect } from 'react';
import ReactECharts from 'echarts-for-react';
import { api, ApplicationData } from '../services/api';

export default function Analytics() {
  const [applications, setApplications] = useState<ApplicationData[]>([]);

  useEffect(() => {
    api.getApplications().then(setApplications).catch(console.error);
  }, []);

  // 1. Calculations: Applications by Platform (Bar Chart)
  const platformCounts: Record<string, number> = {};
  applications.forEach(app => {
    platformCounts[app.platform] = (platformCounts[app.platform] || 0) + 1;
  });
  const platformNames = Object.keys(platformCounts);
  const platformValues = Object.values(platformCounts);

  const barChartOption = {
    title: {
      text: 'Applications by Platform',
      textStyle: { color: '#71717a', fontSize: 14, fontFamily: 'Inter, sans-serif' },
      left: 'center'
    },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: platformNames.length > 0 ? platformNames : ['No Data'],
      axisLine: { lineStyle: { color: '#888' } }
    },
    yAxis: {
      type: 'value',
      axisLine: { lineStyle: { color: '#888' } }
    },
    series: [
      {
        data: platformValues.length > 0 ? platformValues : [0],
        type: 'bar',
        color: '#10b981',
        barWidth: '40%',
        itemStyle: { borderRadius: [4, 4, 0, 0] }
      }
    ],
    grid: { left: '10%', right: '10%', bottom: '15%', top: '20%' }
  };

  // 2. Calculations: Match Score over Time (Line Chart)
  const sortedApps = [...applications].sort((a, b) => new Date(a.date_applied).getTime() - new Date(b.date_applied).getTime());
  const dates = sortedApps.map(a => new Date(a.date_applied).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));
  const scores = sortedApps.map(a => a.match_score);

  const lineChartOption = {
    title: {
      text: 'Average Match Score Trend',
      textStyle: { color: '#71717a', fontSize: 14, fontFamily: 'Inter, sans-serif' },
      left: 'center'
    },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: dates.length > 0 ? dates : ['No Data'],
      axisLine: { lineStyle: { color: '#888' } }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      axisLine: { lineStyle: { color: '#888' } }
    },
    series: [
      {
        data: scores.length > 0 ? scores : [0],
        type: 'line',
        color: '#3b82f6',
        smooth: true,
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(59, 130, 246, 0.4)' },
              { offset: 1, color: 'rgba(59, 130, 246, 0)' }
            ]
          }
        }
      }
    ],
    grid: { left: '10%', right: '10%', bottom: '15%', top: '20%' }
  };

  // 3. Calculations: Application Status Ratio (Donut Chart)
  const appliedCount = applications.filter(a => a.status === 'applied').length;
  const failedCount = applications.filter(a => a.status === 'failed').length;
  const skippedCount = applications.filter(a => a.status === 'skipped').length;

  const donutChartOption = {
    title: {
      text: 'Application Submission Status Ratio',
      textStyle: { color: '#71717a', fontSize: 14, fontFamily: 'Inter, sans-serif' },
      left: 'center'
    },
    tooltip: { trigger: 'item' },
    legend: { bottom: '0', textStyle: { color: '#888' } },
    series: [
      {
        name: 'Status',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#0c0c0f',
          borderWidth: 2
        },
        label: { show: false },
        data: [
          { value: appliedCount, name: 'Applied', itemStyle: { color: '#10b981' } },
          { value: failedCount, name: 'Failed', itemStyle: { color: '#ef4444' } },
          { value: skippedCount, name: 'Dry-Run / Skipped', itemStyle: { color: '#6366f1' } }
        ]
      }
    ],
    grid: { bottom: '10%' }
  };

  return (
    <div className="space-y-8">
      {/* Description */}
      <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
        <h3 className="font-extrabold text-lg text-zinc-950 dark:text-white tracking-tight mb-1">Performance Analytics</h3>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm">
          Track automation engine performance, success metrics, and match score statistics over time.
        </p>
      </div>

      {/* Grid containing ECharts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
          <ReactECharts option={barChartOption} style={{ height: '350px' }} />
        </div>

        <div className="bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
          <ReactECharts option={donutChartOption} style={{ height: '350px' }} />
        </div>

        <div className="md:col-span-2 bg-white dark:bg-[#0c0c0f] border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 shadow-sm">
          <ReactECharts option={lineChartOption} style={{ height: '350px' }} />
        </div>
      </div>
    </div>
  );
}
