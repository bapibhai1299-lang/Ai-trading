export const PLANS = [
  {
    id: 'core',
    name: 'Core',
    deposit: 100,
    dailyAllocationPct: 40,
    sessionMinutes: 20,
    pauseHours: 11,
    profitFeePct: 10,
    maxSessionsPerDay: 2,
    badge: null,
    tagline: 'Entry automated session plan',
    perk: 'Standard 8-exchange scanner',
    features: [
      '20-minute sessions',
      '11-hour pause between sessions',
      '10% fee on profit only',
      '2 sessions a day at most',
      'Full deposit stays withdrawable'
    ]
  },
  {
    id: 'prime',
    name: 'Prime',
    deposit: 500,
    dailyAllocationPct: 60,
    sessionMinutes: 25,
    pauseHours: 11,
    profitFeePct: 7,
    maxSessionsPerDay: 2,
    badge: null,
    tagline: 'Wider daily capital allocation',
    perk: 'Faster spread refresh cadence',
    features: [
      '25-minute sessions',
      '11-hour pause between sessions',
      '7% fee on profit only',
      '2 sessions a day at most',
      'Priority route filtering'
    ]
  },
  {
    id: 'private',
    name: 'Private',
    deposit: 1000,
    dailyAllocationPct: 75,
    sessionMinutes: 30,
    pauseHours: 7,
    profitFeePct: 5,
    maxSessionsPerDay: 3,
    badge: 'Recommended',
    tagline: 'Balanced speed, low fee & perks',
    perk: 'Unlocks early access to new pairs',
    features: [
      '30-minute sessions',
      '7-hour pause between sessions',
      '5% fee on profit only',
      '3 sessions a day at most',
      'Early access to new pairs'
    ]
  },
  {
    id: 'elite',
    name: 'Elite',
    deposit: 2500,
    dailyAllocationPct: 85,
    sessionMinutes: 35,
    pauseHours: 4,
    profitFeePct: 3,
    maxSessionsPerDay: 5,
    badge: null,
    tagline: 'High-frequency daily session budget',
    perk: 'Unlocks priority support',
    features: [
      '35-minute sessions',
      '4-hour pause between sessions',
      '3% fee on profit only',
      '5 sessions a day at most',
      'Priority support channel'
    ]
  },
  {
    id: 'sovereign',
    name: 'Sovereign',
    deposit: 10000,
    dailyAllocationPct: 95,
    sessionMinutes: 40,
    pauseHours: 1,
    profitFeePct: 0,
    maxSessionsPerDay: 12,
    badge: 'Zero Fee',
    tagline: 'Maximum allocation & zero profit fee',
    perk: 'Unlocks personal manager support',
    features: [
      '40-minute sessions',
      '1-hour pause between sessions',
      '0% fee on profit (No fee)',
      '12 sessions a day at most',
      'Personal manager support'
    ]
  }
];

export const DEPOSIT_PRESETS = [100, 500, 1000, 2500, 10000];

export function getPlanForBalance(balance) {
  const num = Number(balance) || 0;
  let unlocked = null;
  for (const plan of PLANS) {
    if (num >= plan.deposit) unlocked = plan;
  }
  return unlocked;
}

export function getPlanById(id) {
  return PLANS.find((p) => p.id === id) || null;
}

export function getNextPlan(planId) {
  if (!planId) return PLANS[0];
  const idx = PLANS.findIndex((p) => p.id === planId);
  if (idx === -1 || idx === PLANS.length - 1) return null;
  return PLANS[idx + 1];
}

export function formatCountdown(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatMoney(amount, decimals = 2) {
  const val = Number(amount) || 0;
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export const EXCHANGES = [
  { id: 'binance', name: 'Binance', symbol: 'BN', color: '#F0B90B' },
  { id: 'okx', name: 'OKX', symbol: 'OK', color: '#E2E8F0' },
  { id: 'bybit', name: 'Bybit', symbol: 'BY', color: '#F7A600' },
  { id: 'coinbase', name: 'Coinbase', symbol: 'CB', color: '#0052FF' },
  { id: 'kraken', name: 'Kraken', symbol: 'KR', color: '#7B61FF' },
  { id: 'kucoin', name: 'KuCoin', symbol: 'KC', color: '#24AE8F' },
  { id: 'mexc', name: 'MEXC', symbol: 'MX', color: '#1E88E5' },
  { id: 'gate', name: 'Gate', symbol: 'GT', color: '#2354E6' }
];

export const DEPOSIT_COINS = [
  { symbol: 'USDT', color: '#26A17B' },
  { symbol: 'USDC', color: '#2775CA' },
  { symbol: 'BTC', color: '#F7931A' },
  { symbol: 'ETH', color: '#627EEA' },
  { symbol: 'TRX', color: '#EF0027' },
  { symbol: 'SOL', color: '#14F195' },
  { symbol: 'XRP', color: '#E2E8F0' },
  { symbol: 'LTC', color: '#BFBBBB' },
  { symbol: 'DOGE', color: '#C2A633' },
  { symbol: 'BNB', color: '#F3BA2F' }
];

export const CRYPTO_NETWORKS = [
  { id: 'usdt-trc20', asset: 'USDT', network: 'TRC-20', label: 'USDT (TRC-20)', color: '#26A17B', feeLabel: 'Low fee' },
  { id: 'usdt-erc20', asset: 'USDT', network: 'ERC-20', label: 'USDT (ERC-20)', color: '#26A17B', feeLabel: 'Standard' },
  { id: 'btc', asset: 'BTC', network: 'Bitcoin', label: 'BTC', color: '#F7931A', feeLabel: 'Mainnet' },
  { id: 'eth', asset: 'ETH', network: 'ERC-20', label: 'ETH', color: '#627EEA', feeLabel: 'Mainnet' },
  { id: 'sol', asset: 'SOL', network: 'Solana', label: 'SOL', color: '#14F195', feeLabel: 'Fast' }
];

export const INITIAL_SPREADS = [
  {
    id: 'sol',
    coin: 'SOL',
    name: 'Solana',
    group: 'Layer 1',
    buyOn: 'MEXC',
    sellOn: 'OKX',
    buyColor: '#1E88E5',
    sellColor: '#E2E8F0',
    spreadPct: 1.07,
    onThousand: 9.33,
    coinColor: '#14F195'
  },
  {
    id: 'eth',
    coin: 'ETH',
    name: 'Ethereum',
    group: 'Layer 1',
    buyOn: 'MEXC',
    sellOn: 'Binance',
    buyColor: '#1E88E5',
    sellColor: '#F0B90B',
    spreadPct: 0.86,
    onThousand: 7.24,
    coinColor: '#818CF8'
  },
  {
    id: 'link',
    coin: 'LINK',
    name: 'Chainlink',
    group: 'DeFi',
    buyOn: 'OKX',
    sellOn: 'Kraken',
    buyColor: '#E2E8F0',
    sellColor: '#7B61FF',
    spreadPct: 0.82,
    onThousand: 6.84,
    coinColor: '#3B82F6'
  },
  {
    id: 'matic',
    coin: 'POL',
    name: 'Polygon',
    group: 'Layer 1',
    buyOn: 'MEXC',
    sellOn: 'KuCoin',
    buyColor: '#1E88E5',
    sellColor: '#24AE8F',
    spreadPct: 0.81,
    onThousand: 6.72,
    coinColor: '#A855F7'
  },
  {
    id: 'doge',
    coin: 'DOGE',
    name: 'Dogecoin',
    group: 'Top Spreads',
    buyOn: 'MEXC',
    sellOn: 'OKX',
    buyColor: '#1E88E5',
    sellColor: '#E2E8F0',
    spreadPct: 0.79,
    onThousand: 6.53,
    coinColor: '#EAB308'
  },
  {
    id: 'avax',
    coin: 'AVAX',
    name: 'Avalanche',
    group: 'DeFi',
    buyOn: 'Gate',
    sellOn: 'Coinbase',
    buyColor: '#2354E6',
    sellColor: '#0052FF',
    spreadPct: 0.74,
    onThousand: 6.08,
    coinColor: '#EF4444'
  }
];

export const BOT_PAIRS = [
  { pair: 'SOL/USDT', buy: 'MEXC', sell: 'OKX', spread: '1.07%', note: 'Spread > fee threshold' },
  { pair: 'LINK/USDT', buy: 'OKX', sell: 'Kraken', spread: '0.48%', note: 'Orderbook depth verified' },
  { pair: 'ETH/USDT', buy: 'Bybit', sell: 'MEXC', spread: '0.92%', note: 'Dual-leg execution filled' },
  { pair: 'BNB/USDT', buy: 'MEXC', sell: 'Bybit', spread: '0.46%', note: 'Auto-rebalanced quote' },
  { pair: 'LTC/USDT', buy: 'Gate', sell: 'OKX', spread: '0.60%', note: 'Low-slippage window' },
  { pair: 'AVAX/USDT', buy: 'Kraken', sell: 'Binance', spread: '0.74%', note: 'AI filter passed' },
  { pair: 'DOGE/USDT', buy: 'MEXC', sell: 'Coinbase', spread: '0.79%', note: 'Rapid delta neutral fill' }
];

export const INITIAL_ACTIVITY_LOGS = [
  {
    id: 'seed-1',
    time: 'Ready',
    pair: 'SOL/USDT',
    route: 'MEXC → OKX',
    spread: '1.07%',
    note: 'Scanner standing by · Deposit $100+ to auto-start',
    pnl: 0,
    positive: true,
    type: 'info'
  },
  {
    id: 'seed-2',
    time: 'Ready',
    pair: 'ETH/USDT',
    route: 'MEXC → Binance',
    spread: '0.86%',
    note: 'Spread alert indexed across 8 venues',
    pnl: 0,
    positive: true,
    type: 'info'
  }
];

export const FAQ_ITEMS = [
  {
    id: 'deposit-plan',
    category: 'Plans',
    question: 'How does "Your deposit opens your plan" work?',
    answer:
      'There is no subscription or separate fee to unlock a tier. Your crypto deposit balance automatically opens the matching Funding ai Bot tier: $100 opens Core, $500 opens Prime, $1,000 opens Private, $2,500 opens Elite, and $10,000 opens Sovereign. Adding more balance upgrades your tier immediately.'
  },
  {
    id: 'auto-start',
    category: 'AI Bot Sessions',
    question: 'What happens right after I confirm a deposit?',
    answer:
      'The Funding ai Bot automatically transitions into the Running state, opens a real-time locked session based on your unlocked plan (20 to 40 minutes), increments your daily session counter, and streams live cross-exchange spread telemetry logs directly inside your Bot Runner cabinet.'
  },
  {
    id: 'withdraw',
    category: 'Withdrawals',
    question: 'When can I withdraw my deposit or realized profits?',
    answer:
      'Your deposit stays yours on every plan. You can withdraw in crypto anytime between sessions (when the bot is Idle, Paused, or in Cooldown). Withdrawals are locked while a session is actively running to keep session accounting clean — pause the bot or wait for the real-time timer to finish.'
  },
  {
    id: 'fees',
    category: 'Fees',
    question: 'What fees does Funding ai charge?',
    answer:
      'Fees apply strictly on realized session profits — never on your principal deposit and never as a monthly charge. Profit fees step down from 10% (Core) → 7% (Prime) → 5% (Private) → 3% (Elite) → 0% (Sovereign).'
  },
  {
    id: 'pause',
    category: 'Cooldown',
    question: 'How do session lengths and cooldown locks work?',
    answer:
      'Each plan enforces its exact session length, daily max sessions, and cooldown pause between sessions — from 11 hours on Core and Prime down to 1 hour on Sovereign. Both timers are anchored to UTC timestamps and persisted locally so refreshing or closing the browser keeps the countdown intact.'
  },
  {
    id: 'rails',
    category: 'Crypto Rails',
    question: 'Which deposit and withdrawal networks are supported?',
    answer:
      'Funding ai operates exclusively on crypto rails for fast global settlement. Supported networks include USDT (TRC-20 / ERC-20), BTC, ETH, SOL, plus 10 indexed crypto assets across 8 major venues.'
  }
];

export const INFO_DOCS = {
  security: {
    title: 'Security & Architecture',
    badge: 'Platform Trust',
    body: [
      'Funding ai enforces strict session-boundary locking: withdrawals are blocked while an AI session is actively running so every trade log reconciles cleanly before funds move.',
      'Active session and cooldown countdowns are anchored to absolute UTC epoch timestamps in local storage so browser throttling or page reloads never alter or bypass locked timers.'
    ],
    bullets: [
      'Epoch-locked real-time session and cooldown timers',
      'Session-level withdrawal guard prevents mid-session balance drift',
      'Fee applies strictly to realized profit — never deducted from principal'
    ]
  },
  terms: {
    title: 'Terms of Service',
    badge: 'Legal',
    body: [
      'By accessing Funding ai, you acknowledge that all balances, plan tiers, real-time bot telemetry, and crypto settlement records are managed transparently inside your session cabinet.',
      'Users remain responsible for reviewing tier rules, profit fee percentages, and cooldown durations before initiating automated sessions.'
    ],
    bullets: [
      'Crypto-only deposits and withdrawals across supported networks',
      'Tier perks scale from Core through Sovereign automatically by balance',
      'Local session state can be cleared via Reset Account when idle'
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    badge: 'Legal',
    body: [
      'Your privacy is protected by default. Account details, balances, active tier, and bot logs are stored locally via browser storage and are never sold to third-party advertising networks.',
      'Clearing browser storage or using Reset Account removes all saved local session records.'
    ],
    bullets: [
      'No personal data sold or shared with advertisers',
      'Zero third-party ad tracking pixels',
      'Direct local storage control via Reset Account'
    ]
  },
  risk: {
    title: 'Risk Disclosure',
    badge: 'Important',
    body: [
      'Digital asset markets and automated spread strategies involve significant volatility, slippage, execution latency, and potential loss of capital.',
      'Displayed spreads, live telemetry, and session returns do not guarantee future performance. Always review market conditions before committing capital.'
    ],
    bullets: [
      'Historical or live session metrics never guarantee future returns',
      'Exchange spread opportunities can invert rapidly due to fees or latency',
      'Use disciplined allocation matching your risk tolerance'
    ]
  },
  cookies: {
    title: 'Cookie & Local Storage Policy',
    badge: 'Legal',
    body: [
      'Funding ai stores one functional local storage key (funding_ai_state_v2) in your browser so your unlocked plan, live balance, epoch-locked timers, and session chart history remain intact across reloads.'
    ],
    bullets: [
      'Strict functional storage only (no advertising trackers)',
      'Automatically synced whenever balance, plan, or session changes',
      'Removable anytime with Reset Account'
    ]
  },
  aml: {
    title: 'AML & Compliance Overview',
    badge: 'Compliance',
    body: [
      'Funding ai maintains transparent crypto settlement tracking with complete on-platform transaction history across every deposit, settled session, and withdrawal.',
      'Standard address screening and session reconciliation policies protect account integrity across all five plan tiers.'
    ],
    bullets: [
      'Complete audit trail inside the activity ledger',
      'Strict session-boundary locks on crypto withdrawals'
    ]
  },
  withdrawPolicy: {
    title: 'Withdrawal Policy',
    badge: 'Account Rules',
    body: [
      'Your deposit stays yours on every plan. You can withdraw part or all of your available crypto balance anytime between AI Bot sessions — while status is Idle, Paused, or Cooldown.',
      'While a session is actively Running, withdrawals are locked to protect mid-session accounting.'
    ],
    bullets: [
      '0% withdrawal penalty on principal across all 5 tiers',
      'Crypto-only rails (USDT TRC-20 / ERC-20, BTC, ETH, SOL)',
      'Remaining balance automatically maps to your highest qualifying tier'
    ]
  },
  referral: {
    title: 'Referral Program',
    badge: 'Partner Access',
    body: [
      'Invite fellow traders to Funding ai and earn a percentage of realized profit fees generated by referred plans — zero impact on the invited user’s deposit principal.'
    ],
    bullets: [
      'Core through Sovereign tiers all qualify for partner links',
      'Tracked transparently inside your Activity Ledger'
    ]
  },
  community: {
    title: 'Funding ai Community & Support',
    badge: 'Support Channels',
    body: [
      'Private unlocks early access to new trading pairs, Elite unlocks priority support, and Sovereign unlocks dedicated personal manager support.',
      'Use the floating Support Assistant in the bottom-right corner for instant answers and quick actions.'
    ],
    bullets: [
      '24/7 FAQ & interactive quick-action assistant',
      'Tier-based support SLA scaling from Core to Sovereign'
    ]
  }
};

export const FOOTER_COLUMNS = [
  {
    title: 'Product',
    links: [
      { label: 'How it works', type: 'scroll', target: '#how-it-works' },
      { label: 'Live spreads', type: 'scroll', target: '#live-spreads' },
      { label: 'Bot runner', type: 'scroll', target: '#bot-runner' },
      { label: 'Plans', type: 'scroll', target: '#plans' },
      { label: 'Security', type: 'info', target: 'security' }
    ]
  },
  {
    title: 'Plans',
    links: PLANS.map((p) => ({
      label: `${p.name} — $${p.deposit.toLocaleString('en-US')}`,
      type: 'deposit',
      target: p.deposit
    }))
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', type: 'auth', target: 'login' },
      { label: 'Create account', type: 'auth', target: 'signup' },
      { label: 'Crypto deposit', type: 'deposit', target: 1000 },
      { label: 'Withdraw crypto', type: 'withdraw', target: null },
      { label: 'Referral program', type: 'info', target: 'referral' }
    ]
  },
  {
    title: 'Help',
    links: [
      { label: 'FAQ', type: 'scroll', target: '#faq' },
      { label: 'Send inquiry', type: 'scroll', target: '#contact' },
      { label: 'Compare plans', type: 'compare', target: null },
      { label: 'Community & support', type: 'info', target: 'community' },
      { label: 'Reset account', type: 'reset', target: null }
    ]
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of Service', type: 'info', target: 'terms' },
      { label: 'Privacy Policy', type: 'info', target: 'privacy' },
      { label: 'Risk Disclosure', type: 'info', target: 'risk' },
      { label: 'Cookie Policy', type: 'info', target: 'cookies' },
      { label: 'AML & Compliance', type: 'info', target: 'aml' },
      { label: 'Withdrawal Policy', type: 'info', target: 'withdrawPolicy' }
    ]
  }
];
