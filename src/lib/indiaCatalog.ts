export interface IndianStateOption {
  id: string;
  label: string;
  queryTerms: string;
  defaultLang: "en" | "hi" | "kn";
}

export interface CategoryOption {
  id: string;
  label: string;
  rssKeywords: string;
  viralCue: string;
}

export const INDIAN_STATES: IndianStateOption[] = [
  { id: "national", label: "All India (National)", queryTerms: "India", defaultLang: "en" },
  { id: "karnataka", label: "Karnataka / Bengaluru", queryTerms: "Karnataka OR Bengaluru", defaultLang: "kn" },
  { id: "maharashtra", label: "Maharashtra / Mumbai", queryTerms: "Maharashtra OR Mumbai OR Pune", defaultLang: "hi" },
  { id: "delhi", label: "Delhi NCR", queryTerms: "Delhi OR NCR OR Noida OR Gurugram", defaultLang: "hi" },
  { id: "tamil_nadu", label: "Tamil Nadu / Chennai", queryTerms: "\"Tamil Nadu\" OR Chennai", defaultLang: "en" },
  { id: "telangana", label: "Telangana / Hyderabad", queryTerms: "Telangana OR Hyderabad", defaultLang: "en" },
  { id: "andhra", label: "Andhra Pradesh", queryTerms: "\"Andhra Pradesh\" OR Amaravati OR Visakhapatnam", defaultLang: "en" },
  { id: "kerala", label: "Kerala", queryTerms: "Kerala OR Kochi OR Thiruvananthapuram", defaultLang: "en" },
  { id: "gujarat", label: "Gujarat", queryTerms: "Gujarat OR Ahmedabad OR Surat", defaultLang: "hi" },
  { id: "uttar_pradesh", label: "Uttar Pradesh", queryTerms: "\"Uttar Pradesh\" OR Lucknow OR Varanasi", defaultLang: "hi" },
  { id: "west_bengal", label: "West Bengal / Kolkata", queryTerms: "\"West Bengal\" OR Kolkata", defaultLang: "en" },
  { id: "rajasthan", label: "Rajasthan / Jaipur", queryTerms: "Rajasthan OR Jaipur", defaultLang: "hi" },
  { id: "punjab_haryana", label: "Punjab & Haryana", queryTerms: "Punjab OR Haryana OR Chandigarh", defaultLang: "hi" },
  { id: "bihar_jharkhand", label: "Bihar & Jharkhand", queryTerms: "Bihar OR Patna OR Jharkhand", defaultLang: "hi" },
  { id: "madhya_pradesh", label: "Madhya Pradesh", queryTerms: "\"Madhya Pradesh\" OR Bhopal OR Indore", defaultLang: "hi" },
  { id: "odisha", label: "Odisha", queryTerms: "Odisha OR Bhubaneswar", defaultLang: "en" },
  { id: "northeast", label: "Assam & Northeast", queryTerms: "Assam OR Guwahati OR Northeast India", defaultLang: "en" },
];

export const REEL_CATEGORIES: CategoryOption[] = [
  {
    id: "breaking_policy",
    label: "Breaking & Policy",
    rssKeywords: "(RBI OR Supreme Court OR government scheme OR rule change OR UPI OR Aadhaar)",
    viralCue: "Direct impact on daily rules, citizen rights, or compliance",
  },
  {
    id: "tech_ai",
    label: "Tech, AI & Space",
    rssKeywords: "(AI OR startup OR ISRO OR smartphone OR semiconductor OR cybersecurity)",
    viralCue: "Future shock, AI tools, or India tech breakthrough",
  },
  {
    id: "finance_markets",
    label: "Finance & Markets",
    rssKeywords: "(Nifty OR Sensex OR gold price OR tax OR mutual fund OR salary OR rupee)",
    viralCue: "Wallet impact, money-saving angle, high DM-share potential",
  },
  {
    id: "cricket_sports",
    label: "Cricket & Sports",
    rssKeywords: "(IPL OR Team India OR BCCI OR Virat Kohli OR Rohit Sharma OR cricket)",
    viralCue: "Passionate fan debate, stats showdown, dramatic comeback",
  },
  {
    id: "cinema_pop",
    label: "Cinema & Pop Culture",
    rssKeywords: "(Bollywood OR Kannada cinema OR Tollywood OR OTT OR box office OR viral)",
    viralCue: "Celebrity buzz, trailer breakdown, nostalgia or controversy",
  },
  {
    id: "auto_ev",
    label: "Auto, EV & Infra",
    rssKeywords: "(EV OR electric car OR Tata OR Mahindra OR expressway OR metro OR bullet train)",
    viralCue: "Visual hardware reveal, before/after infra transformation",
  },
  {
    id: "jobs_youth",
    label: "Jobs, Exams & Youth",
    rssKeywords: "(UPSC OR NEET OR JEE OR hiring OR layoff OR visa OR salary hike)",
    viralCue: "High student/young-professional urgency & save-for-later utility",
  },
  {
    id: "crime_alert",
    label: "Scam Alerts & Mystery",
    rssKeywords: "(cyber scam OR fraud alert OR digital arrest OR mystery OR rescue)",
    viralCue: "Warning format ('Send this to parents') -> massive DM Shares",
  },
];

export const VIRAL_ANGLES = [
  { id: "all", label: "All Viral Angles" },
  { id: "dm_share", label: "High DM-Share (Wallet / Warning)" },
  { id: "shock_stat", label: "Shocking Stat / Data Reveal" },
  { id: "debate", label: "Hot Debate / Contrarian" },
  { id: "explainer", label: "60s Rapid Explainer" },
] as const;

export const TIME_WINDOWS = [
  { id: "6h", label: "Last 6h (Breaking)", googleWhen: "6h" },
  { id: "24h", label: "Last 24h", googleWhen: "1d" },
  { id: "7d", label: "Last 7d (Deep)", googleWhen: "7d" },
] as const;
