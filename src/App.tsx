import { useEffect, useState } from "react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar,
} from "recharts";
import { Globe, Bot, Cpu, TrendingUp, Eye, Shield, Search } from "lucide-react";
import { fetchTrafficData, type TrafficSummary } from "./lib/api";

// Config — in production, move these to env vars
const CF_TOKEN = import.meta.env.VITE_CF_TOKEN || "";
const CF_ZONE_ID = import.meta.env.VITE_CF_ZONE_ID || "";

const NEON_GREEN = "#00ff88";
const NEON_BLUE = "#00d4ff";
const NEON_PURPLE = "#a855f7";
const NEON_PINK = "#ff006e";
const NEON_YELLOW = "#ffd600";
const CARD_BG = "#12121a";

const PIE_COLORS = [NEON_GREEN, NEON_BLUE, NEON_PURPLE];
const BAR_COLORS = [NEON_BLUE, NEON_PURPLE, NEON_PINK, NEON_GREEN, NEON_YELLOW, "#ff6b6b", "#4ecdc4", "#45b7d1"];

type TimeRange = 1 | 7 | 14 | 30;

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: typeof Globe; label: string; value: string; sub?: string; color: string;
}) {
  return (
    <div className="card card-glow flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm opacity-60">
        <Icon size={16} style={{ color }} />
        {label}
      </div>
      <div className="text-3xl font-bold" style={{ color }}>{value}</div>
      {sub && <div className="text-xs opacity-40">{sub}</div>}
    </div>
  );
}

function formatDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="card text-sm" style={{ background: "#1a1a2e", border: "1px solid #2a2a3e" }}>
      <div className="font-medium mb-1">{formatDate(label)}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="opacity-60 capitalize">{p.dataKey}:</span>
          <span className="font-medium">{p.value.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<TrafficSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<TimeRange>(7);

  useEffect(() => {
    if (!CF_TOKEN || !CF_ZONE_ID) {
      setError("Missing Cloudflare credentials. Set VITE_CF_TOKEN and VITE_CF_ZONE_ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchTrafficData(CF_TOKEN, CF_ZONE_ID, range)
      .then(setData)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [range]);

  if (error) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="card text-center max-w-md">
        <Shield size={48} className="mx-auto mb-4 opacity-40" />
        <h2 className="text-xl font-bold mb-2">Configuration Error</h2>
        <p className="opacity-60">{error}</p>
      </div>
    </div>
  );

  if (loading || !data) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: NEON_GREEN, borderTopColor: "transparent" }} />
        <span className="opacity-60">Loading analytics...</span>
      </div>
    </div>
  );

  const pieData = [
    { name: "Human", value: data.humanRequests },
    { name: "AI Crawlers", value: data.aiRequests },
    { name: "Other Bots", value: data.botRequests },
  ];

  return (
    <div className="min-h-screen p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3">
            <Cpu size={28} style={{ color: NEON_GREEN }} />
            <span>AI Traffic Analytics</span>
          </h1>
          <p className="text-sm opacity-40 mt-1">hiregains.com</p>
        </div>
        <div className="flex gap-2">
          {([1, 7, 14, 30] as TimeRange[]).map(d => (
            <button
              key={d}
              onClick={() => setRange(d)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                range === d
                  ? "text-black"
                  : "text-white/60 hover:text-white/80"
              }`}
              style={range === d ? { background: NEON_GREEN } : { background: "#1e1e2e" }}
            >
              {d === 1 ? "Today" : `${d}d`}
            </button>
          ))}
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
        <StatCard icon={Globe} label="Total Requests" value={data.totalRequests.toLocaleString()} color={NEON_GREEN} />
        <StatCard icon={Eye} label="Human Visitors" value={data.humanRequests.toLocaleString()} sub={`${data.humanPct}% of traffic`} color={NEON_BLUE} />
        <StatCard icon={Search} label="Via AI Search" value={data.aiReferralRequests.toLocaleString()} sub={`${data.aiReferralPct}% of human traffic`} color={NEON_YELLOW} />
        <StatCard icon={Cpu} label="AI Crawlers" value={data.aiRequests.toLocaleString()} sub={`${data.aiPct}% of traffic`} color={NEON_PURPLE} />
        <StatCard icon={Bot} label="Other Bots" value={data.botRequests.toLocaleString()} sub={`${data.botPct}% of traffic`} color={NEON_PINK} />
      </div>

      {/* Main Chart */}
      <div className="card card-glow mb-8">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <TrendingUp size={20} style={{ color: NEON_GREEN }} />
          Traffic Over Time
        </h2>
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={data.dailyData}>
            <defs>
              <linearGradient id="gradHuman" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={NEON_BLUE} stopOpacity={0.3} />
                <stop offset="95%" stopColor={NEON_BLUE} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradAI" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={NEON_PURPLE} stopOpacity={0.3} />
                <stop offset="95%" stopColor={NEON_PURPLE} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gradBot" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={NEON_PINK} stopOpacity={0.3} />
                <stop offset="95%" stopColor={NEON_PINK} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" tickFormatter={formatDate} stroke="#444" tick={{ fill: "#666", fontSize: 12 }} />
            <YAxis stroke="#444" tick={{ fill: "#666", fontSize: 12 }} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="human" stroke={NEON_BLUE} fill="url(#gradHuman)" strokeWidth={2} />
            <Area type="monotone" dataKey="ai" stroke={NEON_PURPLE} fill="url(#gradAI)" strokeWidth={2} />
            <Area type="monotone" dataKey="bot" stroke={NEON_PINK} fill="url(#gradBot)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom Row */}
      <div className="grid md:grid-cols-4 gap-4">
        {/* Traffic Composition */}
        <div className="card card-glow">
          <h3 className="text-sm font-semibold mb-4 opacity-60 uppercase tracking-wider">Traffic Composition</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={80}
                dataKey="value"
                stroke="none"
              >
                {pieData.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: "#1a1a2e", border: "1px solid #2a2a3e", borderRadius: 8 }}
                itemStyle={{ color: "#e2e8f0" }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex justify-center gap-4 mt-2">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center gap-1.5 text-xs">
                <span className="w-2 h-2 rounded-full" style={{ background: PIE_COLORS[i] }} />
                <span className="opacity-60">{d.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* AI Referral Sources */}
        <div className="card card-glow">
          <h3 className="text-sm font-semibold mb-4 opacity-60 uppercase tracking-wider">AI Search Sources</h3>
          {data.aiReferrals.length === 0 ? (
            <p className="text-sm opacity-40 text-center mt-8">No AI referrals detected in this period</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.aiReferrals.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 10 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={100}
                  tick={{ fill: "#999", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ background: "#1a1a2e", border: "1px solid #2a2a3e", borderRadius: 8 }}
                  itemStyle={{ color: "#e2e8f0" }}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {data.aiReferrals.slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={[NEON_YELLOW, NEON_GREEN, NEON_BLUE, NEON_PURPLE, NEON_PINK][i % 5]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* AI Crawler Breakdown */}
        <div className="card card-glow">
          <h3 className="text-sm font-semibold mb-4 opacity-60 uppercase tracking-wider">AI Crawlers</h3>
          {data.aiCrawlers.length === 0 ? (
            <p className="text-sm opacity-40 text-center mt-8">No AI crawlers detected in this period</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data.aiCrawlers.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 10 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fill: "#999", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ background: "#1a1a2e", border: "1px solid #2a2a3e", borderRadius: 8 }}
                  itemStyle={{ color: "#e2e8f0" }}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {data.aiCrawlers.slice(0, 8).map((_, i) => (
                    <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top Pages */}
        <div className="card card-glow">
          <h3 className="text-sm font-semibold mb-4 opacity-60 uppercase tracking-wider">Top Pages</h3>
          <div className="space-y-2">
            {data.topPages.slice(0, 8).map((p, i) => (
              <div key={p.path} className="flex items-center justify-between text-sm">
                <span className="truncate opacity-70 flex-1 mr-2" title={p.path}>
                  {p.path}
                </span>
                <span className="font-mono text-xs" style={{ color: NEON_GREEN }}>
                  {p.count.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center mt-12 mb-4 text-xs opacity-30">
        Powered by Cloudflare Analytics | HireGains.ai
      </div>
    </div>
  );
}
