// Cloudflare Analytics API client
// Pulls traffic data and classifies into Human / AI / Bot

const CF_API = "https://api.cloudflare.com/client/v4/graphql";

// AI crawler user agent patterns
const AI_PATTERNS = [
  /gptbot/i, /chatgpt/i, /oai-searchbot/i,
  /perplexitybot/i, /perplexity/i,
  /claudebot/i, /anthropic/i,
  /bytespider/i, /bytedance/i,
  /cohere-ai/i,
  /google-extended/i, /googleother/i,
  /meta-externalagent/i,
  /amazonbot/i,
  /youbot/i, /you\.com/i,
  /applebot/i,
  /diffbot/i,
  /omgili/i,
  /ccbot/i,
  /commoncrawl/i,
  /facebookexternalhit/i,
  /ia_archiver/i,
];

const BOT_PATTERNS = [
  /bot\b/i, /crawler/i, /spider/i, /scraper/i,
  /curl/i, /wget/i, /python/i, /go-http/i,
  /headless/i, /phantomjs/i, /selenium/i,
  /linkedinbot/i, /slackbot/i, /twitterbot/i,
  /whatsapp/i, /telegrambot/i, /discordbot/i,
  /uptimerobot/i, /pingdom/i, /statuscake/i,
  /semrush/i, /ahrefs/i, /mj12bot/i,
  /yandex/i, /baiduspider/i, /duckduckbot/i,
];

// Known AI crawler names for display
const AI_CRAWLER_NAMES: Record<string, RegExp> = {
  "GPTBot (OpenAI)": /gptbot|oai-searchbot/i,
  "ChatGPT User": /chatgpt-user/i,
  "PerplexityBot": /perplexitybot|perplexity/i,
  "ClaudeBot (Anthropic)": /claudebot|anthropic/i,
  "ByteSpider (TikTok)": /bytespider|bytedance/i,
  "Google Extended": /google-extended|googleother/i,
  "Meta AI": /meta-externalagent/i,
  "AmazonBot": /amazonbot/i,
  "AppleBot": /applebot/i,
  "CCBot (Common Crawl)": /ccbot|commoncrawl/i,
  "Cohere AI": /cohere-ai/i,
  "DiffBot": /diffbot/i,
  "FacebookBot": /facebookexternalhit/i,
};

export type TrafficType = "human" | "ai" | "bot";

export interface TrafficDataPoint {
  date: string;
  human: number;
  ai: number;
  bot: number;
  total: number;
}

export interface AICrawlerBreakdown {
  name: string;
  count: number;
  percentage: number;
}

export interface TrafficSummary {
  totalRequests: number;
  humanRequests: number;
  aiRequests: number;
  botRequests: number;
  humanPct: number;
  aiPct: number;
  botPct: number;
  dailyData: TrafficDataPoint[];
  aiCrawlers: AICrawlerBreakdown[];
  topPages: { path: string; count: number }[];
}

function classifyUA(ua: string): TrafficType {
  if (AI_PATTERNS.some(p => p.test(ua))) return "ai";
  if (BOT_PATTERNS.some(p => p.test(ua))) return "bot";
  return "human";
}

function identifyAICrawler(ua: string): string | null {
  for (const [name, pattern] of Object.entries(AI_CRAWLER_NAMES)) {
    if (pattern.test(ua)) return name;
  }
  if (AI_PATTERNS.some(p => p.test(ua))) return "Other AI";
  return null;
}

async function fetchDay(token: string, zoneId: string, date: string) {
  const query = `query {
    viewer {
      zones(filter: {zoneTag: "${zoneId}"}) {
        httpRequestsAdaptiveGroups(
          filter: {date: "${date}"}
          limit: 500
          orderBy: [count_DESC]
        ) {
          count
          dimensions {
            userAgent
            clientRequestPath
          }
        }
      }
    }
  }`;

  const res = await fetch(CF_API, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });

  const data = await res.json();
  if (data.errors?.length) {
    console.error("Cloudflare API error:", data.errors);
    return [];
  }
  return data.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups || [];
}

export async function fetchTrafficData(
  token: string,
  zoneId: string,
  days: number = 7
): Promise<TrafficSummary> {
  const dailyData: TrafficDataPoint[] = [];
  const aiCrawlerCounts: Record<string, number> = {};
  const pageCounts: Record<string, number> = {};
  let totalHuman = 0, totalAI = 0, totalBot = 0;

  // Fetch each day (Cloudflare free plan limits to 1 day per query)
  const today = new Date();
  const promises: Promise<void>[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];

    promises.push(
      fetchDay(token, zoneId, dateStr).then(groups => {
        let human = 0, ai = 0, bot = 0;

        for (const g of groups) {
          const ua = g.dimensions?.userAgent || "";
          const path = g.dimensions?.clientRequestPath || "/";
          const type = classifyUA(ua);

          if (type === "human") human += g.count;
          else if (type === "ai") {
            ai += g.count;
            const crawler = identifyAICrawler(ua);
            if (crawler) {
              aiCrawlerCounts[crawler] = (aiCrawlerCounts[crawler] || 0) + g.count;
            }
          } else bot += g.count;

          // Track top pages (human + AI only, skip static assets)
          if ((type === "human" || type === "ai") && !path.match(/\.(js|css|png|jpg|svg|ico|woff)/)) {
            pageCounts[path] = (pageCounts[path] || 0) + g.count;
          }
        }

        dailyData.push({ date: dateStr, human, ai, bot, total: human + ai + bot });
        totalHuman += human;
        totalAI += ai;
        totalBot += bot;
      })
    );
  }

  await Promise.all(promises);

  // Sort daily data by date
  dailyData.sort((a, b) => a.date.localeCompare(b.date));

  // Build AI crawler breakdown
  const totalAICrawler = Object.values(aiCrawlerCounts).reduce((s, c) => s + c, 0) || 1;
  const aiCrawlers = Object.entries(aiCrawlerCounts)
    .map(([name, count]) => ({ name, count, percentage: Math.round((count / totalAICrawler) * 100) }))
    .sort((a, b) => b.count - a.count);

  // Top pages
  const topPages = Object.entries(pageCounts)
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const total = totalHuman + totalAI + totalBot || 1;

  return {
    totalRequests: total,
    humanRequests: totalHuman,
    aiRequests: totalAI,
    botRequests: totalBot,
    humanPct: Math.round((totalHuman / total) * 100),
    aiPct: Math.round((totalAI / total) * 100),
    botPct: Math.round((totalBot / total) * 100),
    dailyData,
    aiCrawlers,
    topPages,
  };
}
