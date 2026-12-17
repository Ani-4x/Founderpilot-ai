// Plain-English explanations for business jargon. The first time a term appears in AI-written text it is underlined
// and explains itself on hover, focus or tap.
export const GLOSSARY: { term: string; match: string; meaning: string }[] = [
  { term: "MVP", match: "MVPs?|minimum viable product", meaning: "Minimum viable product: the simplest first version you can put in front of real customers." },
  { term: "TAM", match: "TAM|total addressable market", meaning: "Total market: what everyone who could ever buy something like this spends per year." },
  { term: "SAM", match: "SAM|serviceable (?:available|addressable) market", meaning: "Reachable market: the part of the total market your product can actually serve." },
  { term: "SOM", match: "SOM|serviceable obtainable market", meaning: "Winnable market: the share you could realistically win in the first few years." },
  { term: "Painkiller", match: "painkillers?", meaning: "A product that removes a real problem people already want gone. People tend to pay for these first." },
  { term: "Early adopters", match: "early adopters?", meaning: "The first customers willing to try something new, even before it's polished." },
  { term: "CAC", match: "CAC|customer acquisition costs?", meaning: "Customer acquisition cost: how much you spend on ads, sales and so on to win one customer." },
  { term: "LTV", match: "LTV|CLV|(?:customer )?lifetime value", meaning: "Lifetime value: the total money one customer pays you while they stay." },
  { term: "Churn", match: "churn(?: rate)?", meaning: "Churn: the share of customers who stop paying each month or year." },
  { term: "Retention", match: "retention", meaning: "Retention: how many customers keep using or paying over time." },
  { term: "SaaS", match: "SaaS", meaning: "Software as a service: software people use online and pay for monthly or yearly." },
  { term: "B2B", match: "B2B", meaning: "Business to business: you sell to companies, not individual people." },
  { term: "B2C", match: "B2C|D2C|DTC", meaning: "Business to consumer: you sell directly to individual people." },
  { term: "MRR", match: "MRR|ARR", meaning: "Monthly (or annual) recurring revenue: the subscription income you can count on each month or year." },
  { term: "Freemium", match: "freemium", meaning: "Freemium: a free basic version, with extra features people pay for." },
  { term: "Margin", match: "(?:gross |profit )?margins?", meaning: "Margin: the share of each sale you keep after paying the direct costs." },
  { term: "Unit economics", match: "unit economics", meaning: "Unit economics: whether you make or lose money on each single customer or sale." },
  { term: "Value proposition", match: "value propositions?", meaning: "Value proposition: the main reason a customer should pick you, in one sentence." },
  { term: "Differentiation", match: "differentiat(?:ion|e|ors?)", meaning: "Differentiation: what makes you clearly different from the alternatives." },
  { term: "Go-to-market", match: "go-to-market|GTM", meaning: "Go-to-market: your plan for reaching customers and getting your first sales." },
  { term: "Customer segment", match: "(?:customer |market )?segments?", meaning: "Segment: a group of customers with similar needs, such as 'small cafés' or 'students'." },
  { term: "Acquisition channel", match: "acquisition channels?|channels? to test", meaning: "Acquisition channel: a way of finding customers, such as ads, social media or partnerships." },
  { term: "Conversion rate", match: "conversion(?: rate)?s?", meaning: "Conversion rate: the share of people who take the step you want, such as signing up or paying." },
  { term: "Willingness to pay", match: "willingness to pay", meaning: "Willingness to pay: how much customers would realistically pay for this." },
  { term: "Monetization", match: "moneti[sz]ation|monetize|monetise", meaning: "Monetization: how the product makes money, for example subscriptions, fees or ads." },
  { term: "Bootstrapped", match: "bootstrapped", meaning: "Bootstrapped: funded by the founders and sales, without outside investors." },
  { term: "Venture-backed", match: "venture[- ]backed|VC[- ]backed|venture capital", meaning: "Venture-backed: funded by investors who buy part of the company, expecting fast growth." },
  { term: "Runway", match: "runway", meaning: "Runway: how many months you can keep going before the money runs out." },
  { term: "Pivot", match: "pivot(?:s|ing)?", meaning: "Pivot: changing direction, such as a new customer or a new product idea." },
  { term: "Landing page", match: "landing pages?", meaning: "Landing page: a single web page that explains your product and asks visitors to sign up." },
  { term: "API", match: "APIs?", meaning: "API: a way for one piece of software to talk to another, such as getting weather data." },
  { term: "Bottom-up", match: "bottom-up", meaning: "Bottom-up: estimating from real counts (number of customers × what each pays), not from big industry totals." },
  { term: "Market share", match: "market share", meaning: "Market share: the slice of all customers or sales in a market that one company has." },
  { term: "Stockout", match: "stock-?outs?|sell-?outs?", meaning: "Stockout: running out of something before the day or week is over, so you lose sales." },
  { term: "Full-stack", match: "full-?stack", meaning: "Full-stack: covers everything, from the screens people use to the data behind them." },
  { term: "POS", match: "POS", meaning: "Point of sale: the till or card system a shop uses to take payments, which also records what sold." },
  { term: "Niche", match: "niches?", meaning: "Niche: a small, specific group of customers with a particular need." },
  { term: "Scalable", match: "scal(?:able|ability)", meaning: "Scalable: can grow to many more customers without costs growing just as fast." },
];

export type GlossaryEntry = (typeof GLOSSARY)[number];
export const GLOSSARY_RE = new RegExp(`\\b(${GLOSSARY.map((g, i) => `(?<g${i}>${g.match})`).join("|")})\\b`, "gi");

/** The entry a regex match refers to. Acronyms only count when written in capitals, so "Sam's café" is not "SAM". */
export function lookup(match: RegExpMatchArray): GlossaryEntry | null {
  for (const [k, v] of Object.entries(match.groups ?? {})) {
    if (v === undefined || !k.startsWith("g")) continue;
    const entry = GLOSSARY[Number(k.slice(1))];
    const acronym = /^[A-Z][A-Za-z0-9]{1,4}s?$/.test(v) && v.length <= 5 && /[A-Z].*[A-Z]/.test(v);
    const shortWord = v.length <= 5 && !acronym;
    if (shortWord && /^[A-Z0-9]{2,4}$|^SaaS$/.test(entry?.term ?? "")) return null;
    return entry ?? null;
  }
  return null;
}
