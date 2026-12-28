import type { Channel, Transaction, TransactionStatus } from '@shared/types';
import { createRng, round } from '@shared/utils/random';
import { computeAnomalyScore, FRAUD_PATTERN, scoreTransaction } from '@shared/utils/simulation';
import { getRiskLevel } from '@shared/utils/risk';

/* =========================================================================
 * Mock transaction dataset (deterministic).
 * Structure mirrors the anonymised credit-card dataset (Time, V1..V28,
 * Amount) enriched with the operational metadata a monitoring UI needs.
 * ========================================================================= */

const rng = createRng(20261225);

interface MerchantProfile {
  name: string;
  category: string;
  channel: Channel;
  risky?: boolean;
}

const MERCHANTS: MerchantProfile[] = [
  { name: 'Amazon Marketplace', category: 'E-commerce', channel: 'Online' },
  { name: 'Whole Foods Market', category: 'Groceries', channel: 'Card Present' },
  { name: 'Shell Station #4471', category: 'Fuel', channel: 'Card Present' },
  { name: 'Uber Trip', category: 'Transport', channel: 'Mobile Wallet' },
  { name: 'Starbucks', category: 'Food & Beverage', channel: 'Mobile Wallet' },
  { name: 'Walmart Supercenter', category: 'Retail', channel: 'Card Present' },
  { name: 'Netflix.com', category: 'Subscriptions', channel: 'Online' },
  { name: 'Delta Air Lines', category: 'Travel', channel: 'Online' },
  { name: 'Marriott Hotels', category: 'Travel', channel: 'Card Present' },
  { name: 'CVS Pharmacy', category: 'Health', channel: 'Card Present' },
  { name: 'Target', category: 'Retail', channel: 'Card Present' },
  { name: 'Apple.com/Bill', category: 'Digital Goods', channel: 'Online' },
  { name: 'Costco Wholesale', category: 'Retail', channel: 'Card Present' },
  { name: 'Lyft Ride', category: 'Transport', channel: 'Mobile Wallet' },
  { name: 'Chase ATM #2210', category: 'Cash Withdrawal', channel: 'ATM' },
  { name: 'Home Depot', category: 'Home Improvement', channel: 'Card Present' },
  { name: 'Spotify', category: 'Subscriptions', channel: 'Online' },
  { name: 'Airbnb', category: 'Travel', channel: 'Online' },
  { name: 'Best Buy', category: 'Electronics', channel: 'Card Present', risky: true },
  { name: 'Steam Games', category: 'Digital Goods', channel: 'Online', risky: true },
  { name: 'CryptoNova Exchange', category: 'Cryptocurrency', channel: 'Online', risky: true },
  { name: 'GiftCardHub', category: 'Gift Cards', channel: 'Online', risky: true },
  { name: 'Wise Transfer', category: 'Money Transfer', channel: 'Online', risky: true },
  { name: 'ElectroDeals Online', category: 'Electronics', channel: 'Online', risky: true },
  { name: 'Euronet ATM', category: 'Cash Withdrawal', channel: 'ATM', risky: true },
  { name: 'LuxeWatch Boutique', category: 'Luxury Goods', channel: 'Online', risky: true },
];

const SAFE_MERCHANTS = MERCHANTS.filter((m) => !m.risky);
const RISKY_MERCHANTS = MERCHANTS.filter((m) => m.risky);

const DOMESTIC_LOCATIONS = [
  'New York, US',
  'San Francisco, US',
  'Chicago, US',
  'Austin, US',
  'Seattle, US',
  'Boston, US',
  'Miami, US',
  'Denver, US',
  'Atlanta, US',
  'Los Angeles, US',
];

const FOREIGN_LOCATIONS = [
  'Lagos, NG',
  'Bucharest, RO',
  'Manila, PH',
  'Kyiv, UA',
  'SÃ£o Paulo, BR',
  'Jakarta, ID',
  'Minsk, BY',
  'Ho Chi Minh City, VN',
];

type Pattern = 'normal' | 'fraud' | 'borderline' | 'outlier';

const TRANSACTION_COUNT = 260;
const DAY_MS = 86_400_000;
const WINDOW_DAYS = 14;
const DATASET_WINDOW_SEC = 172_800; // two days â€“ mirrors the reference dataset "Time" span

const now = Date.now();
const windowStart = (() => {
  const d = new Date(now - (WINDOW_DAYS - 1) * DAY_MS);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
})();

const LOW_WEIGHT_FEATURES = [4, 5, 7, 19, 21, 22, 23, 24, 25];

function pickPattern(): Pattern {
  const r = rng.next();
  if (r < 0.06) return 'fraud';
  if (r < 0.16) return 'borderline';
  if (r < 0.2) return 'outlier';
  return 'normal';
}

function generateFeatures(pattern: Pattern): number[] {
  const features = Array.from({ length: 28 }, () => rng.normal(0, 0.8));
  if (pattern === 'fraud' || pattern === 'borderline') {
    const factor = pattern === 'fraud' ? rng.range(0.55, 1.05) : rng.range(0.18, 0.45);
    Object.entries(FRAUD_PATTERN).forEach(([idx, shift]) => {
      features[Number(idx)] += (shift ?? 0) * factor + rng.normal(0, 0.35);
    });
  }
  if (pattern === 'outlier') {
    for (let k = 0; k < 3; k += 1) {
      const idx = rng.pick(LOW_WEIGHT_FEATURES);
      features[idx] += (rng.chance(0.5) ? 1 : -1) * rng.range(3.5, 6.5);
    }
  }
  return features.map((v) => round(v, 4));
}

function generateAmount(pattern: Pattern): number {
  let amount: number;
  switch (pattern) {
    case 'fraud':
      amount = rng.chance(0.45) ? rng.range(0.89, 14.99) : Math.exp(rng.normal(5.6, 0.9));
      break;
    case 'outlier':
      amount = Math.exp(rng.normal(6.6, 0.8));
      break;
    case 'borderline':
      amount = Math.exp(rng.normal(4.6, 1.1));
      break;
    default:
      amount = Math.exp(rng.normal(3.95, 1.05));
  }
  return round(Math.min(Math.max(amount, 0.5), 12_500), 2);
}

function decideStatus(probability: number): TransactionStatus {
  if (probability >= 0.85) return 'fraudulent';
  if (probability >= 0.6) return 'suspicious';
  if (probability >= 0.35) return 'under_review';
  if (probability >= 0.15 && rng.chance(0.4)) return 'under_review';
  return 'legitimate';
}

function generateTransactions(): Transaction[] {
  // Timestamps skewed towards the recent past.
  const timestamps = Array.from({ length: TRANSACTION_COUNT }, (_, i) =>
    i === 0 ? now - rng.range(2, 9) * 60_000 : now - Math.pow(rng.next(), 1.35) * (now - windowStart),
  ).sort((a, b) => a - b);

  let sequence = 4_812_000;

  const records = timestamps.map((ts): Transaction => {
    sequence += rng.int(3, 41);
    const pattern = pickPattern();
    const features = generateFeatures(pattern);
    const amount = generateAmount(pattern);
    const time = Math.round(((ts - windowStart) / 1000) % DATASET_WINDOW_SEC);
    const { probability } = scoreTransaction(features, amount, time, 'XGBoost');
    const riskScore = Math.min(100, Math.max(1, Math.round(probability * 100)));
    const suspiciousContext = pattern === 'fraud' || (pattern === 'borderline' && rng.chance(0.5));
    const merchant = suspiciousContext && rng.chance(0.75) ? rng.pick(RISKY_MERCHANTS) : rng.pick(SAFE_MERCHANTS);
    const location = suspiciousContext && rng.chance(0.55) ? rng.pick(FOREIGN_LOCATIONS) : rng.pick(DOMESTIC_LOCATIONS);

    return {
      id: `TXN-${sequence}`,
      amount,
      currency: 'USD',
      timestamp: new Date(ts).toISOString(),
      time,
      features,
      riskScore,
      riskLevel: getRiskLevel(riskScore),
      status: decideStatus(probability),
      prediction: {
        label: probability >= 0.5 ? 'fraud' : 'legitimate',
        probability: round(probability, 4),
        model: 'XGBoost',
        threshold: 0.5,
      },
      merchant: merchant.name,
      merchantCategory: merchant.category,
      channel: merchant.channel,
      location,
      cardLast4: String(rng.int(1000, 9999)),
      anomalyScore: computeAnomalyScore(features, amount, rng.normal(0, 0.025)),
    };
  });

  return records.reverse(); // newest first
}

export const mockTransactions: Transaction[] = generateTransactions();

export const findMockTransaction = (id: string): Transaction | undefined => mockTransactions.find((t) => t.id === id);
