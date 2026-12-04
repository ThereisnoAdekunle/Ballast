const KEY = 'tailguard:metrics:v1';

type Counts = { walletViews: number; swapExecutions: number; swapAttempts: number };

function read(): Counts {
 try {
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return { walletViews: 0, swapExecutions: 0, swapAttempts: 0 };
  const parsed = JSON.parse(raw) as Partial<Counts>;
  return {
   walletViews: Number(parsed.walletViews) || 0,
   swapExecutions: Number(parsed.swapExecutions) || 0,
   swapAttempts: Number(parsed.swapAttempts) || 0,
  };
 } catch {
  return { walletViews: 0, swapExecutions: 0, swapAttempts: 0 };
 }
}

function write(next: Counts) {
 try {
  window.localStorage.setItem(KEY, JSON.stringify(next));
 } catch {
  // storage unavailable; metrics are best-effort
 }
}

function bump(field: keyof Counts) {
 const c = read();
 c[field] += 1;
 write(c);
 return c;
}

export function trackWalletView() {
 return bump('walletViews');
}

export function trackSwapAttempt() {
 return bump('swapAttempts');
}

export function trackSwapExecution() {
 return bump('swapExecutions');
}

export function readMetrics() {
 return read();
}

export function conversionRate(): number | null {
 const c = read();
 if (c.walletViews === 0) return null;
 return c.swapExecutions / c.walletViews;
}
