export const MIN_DEPOSIT_USD = 10;
export const MIN_WITHDRAW_USD = 10;

export const PLANS = [
  {
    id: 'starter',
    name: 'Starter',
    deposit: 10,
    dailyAllocationPct: 25,
    sessionMinutes: 15,
    pauseHours: 12,
    profitFeePct: 12,
    maxSessionsPerDay: 1,
    badge: 'Low-Risk Entry',
    tagline: 'First-time guided micro plan',
    perk: '1 guided session/day · Instant upgrade path',
    features: [
      '15-minute guided session',
      '12-hour pause between sessions',
      '12% fee on profit only',
      '1 session a day at most',
      'Upgrade anytime to Core ($100)'
    ]
  },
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

export const DEPOSIT_PRESETS = [10, 100, 500, 1000, 2500, 10000];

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
  { symbol: 'BNB', color: '#F3BA2F' },
  { symbol: 'ARB', color: '#28A0F0' },
  { symbol: 'BASE', color: '#0052FF' },
  { symbol: 'LTC', color: '#BFBBBB' }
];

// Direct Trust Wallet multi-network receiving addresses (exact verified strings)
export const CRYPTO_NETWORKS = [
  {
    id: 'bsc',
    asset: 'USDT / BNB',
    symbol: 'BSC',
    network: 'BNB Smart Chain',
    label: 'BSC (BNB Smart Chain)',
    address: '0x494cA63f0aCb18AD1d278c93DaCF1cE41Fe4bA00',
    color: '#F0B90B',
    feeUsd: 0.5,
    feeLabel: '~$0.50 fee',
    addressPlaceholder: '0x...',
    warning: 'Only send BSC (BEP-20 / BNB Smart Chain) assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^0x[a-fA-F0-9]{40}$/
  },
  {
    id: 'eth',
    asset: 'USDT / ETH',
    symbol: 'ETH',
    network: 'Ethereum',
    label: 'ETH (Ethereum)',
    address: '0x494cA63f0aCb18AD1d278c93DaCF1cE41Fe4bA00',
    color: '#627EEA',
    feeUsd: 3.5,
    feeLabel: '~$3.50 fee',
    addressPlaceholder: '0x...',
    warning: 'Only send Ethereum (ERC-20) assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^0x[a-fA-F0-9]{40}$/
  },
  {
    id: 'sol',
    asset: 'USDT / SOL',
    symbol: 'SOL',
    network: 'Solana',
    label: 'SOL (Solana)',
    address: 'BHjShmxNbYX98FBexx2BThrw8b7ayguBEF3mEMbRC2b1',
    color: '#14F195',
    feeUsd: 0.25,
    feeLabel: '~$0.25 fee',
    addressPlaceholder: 'Solana address (32–44 chars)',
    warning: 'Only send Solana (SPL) assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
  },
  {
    id: 'trx',
    asset: 'USDT / TRX',
    symbol: 'TRX',
    network: 'Tron',
    label: 'TRX (Tron)',
    address: 'THLsk6YbJnHcBXmAYYNFm6Ynw1vzMnETjL',
    color: '#EF0027',
    feeUsd: 1.0,
    feeLabel: '~$1.00 fee',
    addressPlaceholder: 'T...',
    warning: 'Only send Tron (TRC-20) assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/
  },
  {
    id: 'arb',
    asset: 'USDT / ETH',
    symbol: 'ARB',
    network: 'Arbitrum',
    label: 'ARB (Arbitrum)',
    address: '0x494cA63f0aCb18AD1d278c93DaCF1cE41Fe4bA00',
    color: '#28A0F0',
    feeUsd: 0.35,
    feeLabel: '~$0.35 fee',
    addressPlaceholder: '0x...',
    warning: 'Only send Arbitrum One assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^0x[a-fA-F0-9]{40}$/
  },
  {
    id: 'base',
    asset: 'USDC / ETH',
    symbol: 'BASE',
    network: 'Base',
    label: 'BASE (Base)',
    address: '0x494cA63f0aCb18AD1d278c93DaCF1cE41Fe4bA00',
    color: '#0052FF',
    feeUsd: 0.25,
    feeLabel: '~$0.25 fee',
    addressPlaceholder: '0x...',
    warning: 'Only send Base network assets to this address. Sending funds on another network may result in permanent loss.',
    pattern: /^0x[a-fA-F0-9]{40}$/
  },
  {
    id: 'btc',
    asset: 'BTC',
    symbol: 'BTC',
    network: 'Bitcoin',
    label: 'BTC (Bitcoin)',
    address: 'bc1qq4z5v36l42gvgaplycw2r3dx8kx37zyynzex0s',
    color: '#F7931A',
    feeUsd: 4.0,
    feeLabel: '~$4.00 fee',
    addressPlaceholder: 'bc1... / 1... / 3...',
    warning: 'Only send Bitcoin (BTC mainnet) to this address. Sending wrapped BTC or other assets may result in permanent loss.',
    pattern: /^(bc1[a-zA-HJ-NP-Z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/
  }
];

export function validateCryptoAddress(networkId, address) {
  const net = CRYPTO_NETWORKS.find((n) => n.id === networkId);
  const trimmed = String(address || '').trim();
  if (!net || !trimmed) {
    return { valid: false, message: 'Enter a destination wallet address.' };
  }
  if (!net.pattern.test(trimmed)) {
    return {
      valid: false,
      message: `That does not look like a valid ${net.network} (${net.symbol}) address.`
    };
  }
  return { valid: true, message: '' };
}

const TX_HASH_PATTERNS = {
  bsc: /^0x[a-fA-F0-9]{64}$/,
  eth: /^0x[a-fA-F0-9]{64}$/,
  arb: /^0x[a-fA-F0-9]{64}$/,
  base: /^0x[a-fA-F0-9]{64}$/,
  trx: /^[a-fA-F0-9]{64}$/,
  btc: /^[a-fA-F0-9]{64}$/,
  sol: /^[1-9A-HJ-NP-Za-km-z]{64,100}$/
};

export function validateTxHash(networkId, txHash, receivingAddress = '') {
  const trimmed = String(txHash || '').trim();
  // Transaction hash is optional — blank is valid
  if (!trimmed) {
    return { valid: true, message: '' };
  }

  const lower = trimmed.toLowerCase();
  const matchesReceiving =
    (receivingAddress && lower === String(receivingAddress).trim().toLowerCase()) ||
    CRYPTO_NETWORKS.some((n) => lower === n.address.toLowerCase());

  if (matchesReceiving) {
    return {
      valid: false,
      message:
        'That looks like our receiving wallet address, not a transaction hash. Paste your transaction hash/signature from your wallet, or leave this field blank.'
    };
  }

  // Catch users pasting any wallet address (EVM, Tron, BTC, or Solana) into Tx Hash
  const matchesAnyWalletAddress = CRYPTO_NETWORKS.some((n) => n.pattern.test(trimmed));
  if (matchesAnyWalletAddress) {
    return {
      valid: false,
      message:
        'That looks like a wallet address instead of a transaction hash. Paste a valid transaction hash/signature, or leave this field blank.'
    };
  }

  const net = CRYPTO_NETWORKS.find((n) => n.id === networkId);
  const pattern = TX_HASH_PATTERNS[networkId];
  if (pattern && !pattern.test(trimmed)) {
    const formatHint =
      networkId === 'sol'
        ? 'a valid Solana signature (64–100 base58 characters)'
        : networkId === 'trx' || networkId === 'btc'
        ? `a valid 64-character hex ${net?.symbol || ''} transaction hash`
        : `a valid ${net?.symbol || ''} transaction hash starting with 0x (66 characters)`;
    return {
      valid: false,
      message: `Please enter ${formatHint}, or leave this field blank.`
    };
  }

  return { valid: true, message: '' };
}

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
    note: 'Scanner standing by · Deposit $10+ to open Starter',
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
      'There is no subscription or separate fee to unlock a tier. Your verified crypto deposit automatically opens the matching Funding ai Bot tier: $10 opens Starter, $100 opens Core, $500 opens Prime, $1,000 opens Private, $2,500 opens Elite, and $10,000 opens Sovereign. Adding more balance upgrades your tier immediately.'
  },
  {
    id: 'auto-start',
    category: 'Deposit Verification',
    question: 'How does the 5-minute deposit verification window work?',
    answer:
      'Send crypto directly to our displayed Trust Wallet address on BSC, ETH, SOL, TRX, ARB, BASE, or BTC, then click "I\'ve Sent Payment" (with optional Tx Hash). Your deposit enters a 5-minute pending verification queue and is credited atomically to your ledger once confirmed—preventing duplicate credits or unverified clicks.'
  },
  {
    id: 'withdraw',
    category: 'Withdrawals',
    question: 'When can I withdraw my deposit or realized profits?',
    answer:
      'Your deposit stays yours on every plan. You can withdraw in crypto ($10+ minimum) anytime between sessions (Idle, Paused, or Cooldown) across BSC, ETH, SOL, TRX, ARB, BASE, or BTC. Withdrawals deduct from Realized Profit first, then Principal, and show live Pending → Processing → Completed status.'
  },
  {
    id: 'fees',
    category: 'Fees',
    question: 'What fees does Funding ai charge?',
    answer:
      'Fees apply strictly on realized session profits — never on your principal deposit and never as a monthly charge. Profit fees step down from 12% (Starter) → 10% (Core) → 7% (Prime) → 5% (Private) → 3% (Elite) → 0% (Sovereign).'
  },
  {
    id: 'pause',
    category: 'Cooldown',
    question: 'How do session lengths and cooldown locks work?',
    answer:
      'Each plan enforces its exact session length, daily max sessions, and cooldown pause between sessions — from 12 hours on Starter down to 1 hour on Sovereign. Both timers are anchored to UTC timestamps so refreshing or closing the browser keeps the countdown intact.'
  },
  {
    id: 'rails',
    category: 'Crypto Rails',
    question: 'Which deposit and withdrawal networks are supported?',
    answer:
      'Funding ai operates exclusively on 7 direct crypto networks: BSC (BNB Smart Chain), ETH (Ethereum), SOL (Solana), TRX (Tron), ARB (Arbitrum), BASE (Base), and BTC (Bitcoin).'
  }
];

export const INFO_DOCS = {
  security: {
    title: 'Security & Architecture',
    badge: 'Platform Trust',
    body: [
      'Funding ai uses direct crypto wallet deposits with server-side idempotent ledger approval: submitting "I\'ve Sent Payment" starts a 5-minute pending review window and NEVER auto-credits client-side balances.',
      'Active session and cooldown countdowns are anchored to absolute UTC epoch timestamps so browser throttling or page reloads never alter locked timers.'
    ],
    bullets: [
      'Idempotent Postgres RPCs prevent duplicate credits or replay attacks',
      'Session-level withdrawal guard prevents mid-session balance drift',
      'Profit-only fees — zero monthly subscriptions across all 6 tiers'
    ]
  },
  terms: {
    title: 'Terms of Service',
    badge: 'Legal',
    body: [
      'By accessing Funding ai, you acknowledge that all balances, plan tiers, real-time bot telemetry, and crypto settlement records are managed inside your account ledger.',
      'Always verify you are sending funds on the exact matching network (BSC, ETH, SOL, TRX, ARB, BASE, or BTC) before submitting a transfer.'
    ],
    bullets: [
      'Direct crypto deposits verified server-side within a 5-minute window',
      'Tier perks scale from Starter ($10) through Sovereign ($10,000)',
      'Immutable double-entry ledger protects deposits, profits, and withdrawals'
    ]
  },
  privacy: {
    title: 'Privacy Policy',
    badge: 'Legal',
    body: [
      'Your privacy is protected by default. Account details, balances, active tier, and bot logs are stored securely and never sold to third-party advertising networks.',
      'Request account deletion through the inquiry form anytime.'
    ],
    bullets: [
      'No personal data sold or shared with advertisers',
      'Zero third-party ad tracking pixels',
      'Row-level security isolates every user account'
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
      'Sending crypto on the wrong network can result in permanent loss',
      'Use disciplined allocation matching your risk tolerance'
    ]
  },
  cookies: {
    title: 'Cookie & Local Storage Policy',
    badge: 'Legal',
    body: [
      'Funding ai stores functional browser storage solely to persist your session chart candles, auth session, and UI preferences cleanly across reloads.'
    ],
    bullets: [
      'Strict functional storage only (no advertising trackers)',
      'Automatically synced whenever balance, plan, or session changes',
      'Scoped per authenticated account for strict privacy'
    ]
  },
  aml: {
    title: 'AML & Compliance Overview',
    badge: 'Compliance',
    body: [
      'Funding ai maintains transparent crypto settlement tracking with complete on-platform transaction history across every pending/confirmed deposit, settled session, and withdrawal.',
      'Standard address validation and idempotency checks protect account integrity across all six plan tiers.'
    ],
    bullets: [
      'Complete audit trail inside the double-entry ledger',
      'Strict session-boundary locks on crypto withdrawals'
    ]
  },
  withdrawPolicy: {
    title: 'Withdrawal Policy',
    badge: 'Account Rules',
    body: [
      'Your deposit stays yours on every plan. You can withdraw $10+ in crypto anytime between AI Bot sessions (Idle, Paused, or Cooldown).',
      'Withdrawals progress cleanly through Pending → Processing → Completed status and deduct from Realized Profit first, then Principal.'
    ],
    bullets: [
      'Supported networks: BSC, ETH, SOL, TRX, ARB, BASE, BTC',
      'Clear network fee preview and net receive calculation before confirming',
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
      'Starter through Sovereign tiers all qualify for partner links',
      'Tracked transparently inside your Activity Ledger'
    ]
  },
  community: {
    title: 'Funding ai Community & Support',
    badge: 'Support Channels',
    body: [
      'Private unlocks early access to new trading pairs, Elite unlocks priority support, and Sovereign unlocks dedicated personal manager support.',
      'Use the floating Support Assistant in the bottom-right corner for instant answers and inquiries.'
    ],
    bullets: [
      '24/7 FAQ & interactive inquiry assistant',
      'Tier-based support SLA scaling from Starter to Sovereign'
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
      { label: 'Crypto deposit', type: 'deposit', target: 10 },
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
      { label: 'Community & support', type: 'info', target: 'community' }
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
