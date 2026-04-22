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

export interface AIReferralBreakdown {
  name: string;
  count: number;
  percentage: number;
}

export interface TrafficSummary {
  totalRequests: number;
  humanRequests: number;
  aiRequests: number;
  botRequests: number;
  aiReferralRequests: number;
  humanPct: number;
  aiPct: number;
  botPct: number;
  aiReferralPct: number;
  dailyData: TrafficDataPoint[];
  aiCrawlers: AICrawlerBreakdown[];
  aiReferrals: AIReferralBreakdown[];
  topPages: { path: string; count: number }[];
}

// AI search engine referrer patterns
const AI_REFERRER_NAMES: Record<string, RegExp> = {
  "ChatGPT": /chatgpt\.com|chat\.openai\.com/i,
  "Perplexity": /perplexity\.ai/i,
  "Google AI Overview": /google\.(com|co\.[a-z]{2})/i,
  "Bing Copilot": /copilot\.microsoft\.com|bing\.com/i,
  "Claude": /claude\.ai/i,
  "Gemini": /gemini\.google\.com/i,
  "Meta AI": /meta\.ai/i,
  "You.com": /you\.com/i,
  "Phind": /phind\.com/i,
  "Kagi": /kagi\.com/i,
  "Brave AI": /search\.brave\.com/i,
};

// Referrers that are definitely AI-driven (not traditional search)
const PURE_AI_REFERRERS = /chatgpt\.com|chat\.openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|meta\.ai|you\.com|phind\.com|copilot\.microsoft\.com/i;

function classifyUA(ua: string): TrafficType {
  if (AI_PATTERNS.some(p => p.test(ua))) return "ai";
  if (BOT_PATTERNS.some(p => p.test(ua))) return "bot";
  return "human";
}

function identifyAIReferrer(refHost: string): string | null {
  for (const [name, pattern] of Object.entries(AI_REFERRER_NAMES)) {
    if (pattern.test(refHost)) return name;
  }
  return null;
}

function isAIReferral(refHost: string): boolean {
  return PURE_AI_REFERRERS.test(refHost);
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
            clientRefererHost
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
  const aiReferralCounts: Record<string, number> = {};
  const pageCounts: Record<string, number> = {};
  let totalHuman = 0, totalAI = 0, totalBot = 0, totalAIReferral = 0;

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

        let aiRef = 0;

        for (const g of groups) {
          const ua = g.dimensions?.userAgent || "";
          const path = g.dimensions?.clientRequestPath || "/";
          const refHost = g.dimensions?.clientRefererHost || "";
          const type = classifyUA(ua);

          // Check AI referral (human visitors arriving via AI search)
          if (type === "human" && refHost && isAIReferral(refHost)) {
            aiRef += g.count;
            const refName = identifyAIReferrer(refHost);
            if (refName) {
              aiReferralCounts[refName] = (aiReferralCounts[refName] || 0) + g.count;
            }
          }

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
        totalAIReferral += aiRef;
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

  // Build AI referral breakdown
  const totalAIRef = Object.values(aiReferralCounts).reduce((s, c) => s + c, 0) || 1;
  const aiReferrals = Object.entries(aiReferralCounts)
    .map(([name, count]) => ({ name, count, percentage: Math.round((count / totalAIRef) * 100) }))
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
    aiReferralRequests: totalAIReferral,
    humanPct: Math.round((totalHuman / total) * 100),
    aiPct: Math.round((totalAI / total) * 100),
    botPct: Math.round((totalBot / total) * 100),
    aiReferralPct: totalHuman > 0 ? Math.round((totalAIReferral / totalHuman) * 100) : 0,
    dailyData,
    aiCrawlers,
    aiReferrals,
    topPages,
  };
}
