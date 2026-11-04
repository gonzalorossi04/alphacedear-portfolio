import { 
  PortfolioResponse, 
  ScreenerResponse, 
  Asset360Response, 
  SwingResponse, 
  PerformanceResponse,
  PortfolioMetaItem,
  ScreenerAsset,
  MarketSummaryResponse,
  BotDashboardResponse,
  BotSignal,
  BotSettings,
  AlpacaAccountInfo,
  FinanceTransaction,
  FinanceSummaryResponse,
  NewFinanceTransaction
} from '../types';

const API_BASE =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' &&
  (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ? 'http://127.0.0.1:8000/api'
    : '/api');

export async function fetchPortfolios(): Promise<{ portfolios: PortfolioMetaItem[] }> {
  const res = await fetch(`${API_BASE}/portfolios`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchPortfolio(portfolioId = 'portfolio_1', refresh = false): Promise<PortfolioResponse> {
  const url = `${API_BASE}/portfolio?portfolio_id=${encodeURIComponent(portfolioId)}${refresh ? '&refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function addTransaction(data: {
  portfolio_id: string;
  symbol: string;
  trade_date: string;
  transaction_type: 'BUY' | 'SELL';
  quantity: number;
  purchase_price: number;
  commission?: number;
  comment?: string;
}): Promise<any> {
  const res = await fetch(`${API_BASE}/portfolio/transaction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function updateTransaction(
  txId: number,
  data: {
    portfolio_id: string;
    symbol: string;
    trade_date: string;
    transaction_type: 'BUY' | 'SELL';
    quantity: number;
    purchase_price: number;
    commission?: number;
    comment?: string;
  }
): Promise<any> {
  const res = await fetch(`${API_BASE}/portfolio/transactions/${txId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function deleteTransaction(txId: number, portfolioId: string): Promise<any> {
  const res = await fetch(`${API_BASE}/portfolio/transaction/${txId}?portfolio_id=${encodeURIComponent(portfolioId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function uploadPortfolioCsv(file: File, portfolioId = 'portfolio_1', mode = 'replace'): Promise<PortfolioResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch(`${API_BASE}/portfolio/upload?portfolio_id=${encodeURIComponent(portfolioId)}&mode=${encodeURIComponent(mode)}`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchPerformance(
  portfolioId = 'portfolio_1',
  period = 'YTD',
  currency = 'ARS',
  refresh = false,
  startDate?: string,
  endDate?: string
): Promise<PerformanceResponse> {
  let url = `${API_BASE}/portfolio/performance?portfolio_id=${encodeURIComponent(portfolioId)}&period=${encodeURIComponent(period)}&currency=${encodeURIComponent(currency)}${refresh ? '&refresh=true' : ''}`;
  if (startDate) url += `&start_date=${encodeURIComponent(startDate)}`;
  if (endDate) url += `&end_date=${encodeURIComponent(endDate)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchScreener(refresh = false): Promise<ScreenerResponse> {
  const url = `${API_BASE}/screener${refresh ? '?refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchTheses(refresh = false): Promise<ScreenerResponse> {
  const url = `${API_BASE}/theses${refresh ? '?refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function searchScreener(query: string): Promise<{ asset: ScreenerAsset }> {
  const url = `${API_BASE}/screener/search?q=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchAsset360(
  ticker: string,
  period = '5y',
  interval = '1d',
  refresh = false
): Promise<Asset360Response> {
  const clean = ticker.trim().toUpperCase();
  const url = `${API_BASE}/asset/${clean}?period=${encodeURIComponent(period)}&interval=${encodeURIComponent(interval)}${refresh ? '&refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchFundamentalChart(
  ticker: string,
  compare?: string,
  period = 'annual'
): Promise<any> {
  const clean = ticker.trim().toUpperCase();
  let url = `${API_BASE}/fundamental-chart/${clean}?period=${encodeURIComponent(period)}`;
  if (compare) {
    url += `&compare=${encodeURIComponent(compare)}`;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchSwing(refresh = false): Promise<SwingResponse> {
  const url = `${API_BASE}/swing${refresh ? '?refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function checkHealth(): Promise<{ status: string; service: string }> {
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { status: 'offline', service: 'Error' };
    return res.json();
  } catch {
    return { status: 'offline', service: 'Backend Desconectado' };
  }
}

export async function fetchMarketSummary(): Promise<MarketSummaryResponse> {
  try {
    const res = await fetch(`${API_BASE}/market-summary`);
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return res.json();
  } catch {
    return {
      oficial_bna: { name: 'Oficial BNA', venta: 1020.50, compra: 980.00 },
      spy: { name: 'SPY', price: 585.20, change_pct: '+0.38%', is_pos: true },
      qqq: { name: 'QQQ', price: 498.40, change_pct: '+0.52%', is_pos: true },
      timestamp: new Date().toISOString()
    };
  }
}

export async function fetchCedearCatalog(): Promise<{
  count: number;
  items: Array<{
    ticker_ba: string;
    ticker_usd: string;
    name: string;
    ratio: number;
    sector: string;
    region: string;
    type: string;
  }>;
}> {
  const res = await fetch(`${API_BASE}/cedears/catalog`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

// ── Bot de Trading Algorítmico ────────────────────────────────────────────────
export async function fetchBotDashboard(refresh = false): Promise<BotDashboardResponse> {
  const url = `${API_BASE}/bot/dashboard${refresh ? '?refresh=true' : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function triggerBotScan(): Promise<{ status: string; active_signals_count: number; signals: BotSignal[] }> {
  const res = await fetch(`${API_BASE}/bot/scan`, { method: 'POST' });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchAlpacaAccount(): Promise<AlpacaAccountInfo> {
  const res = await fetch(`${API_BASE}/trading/alpaca/account`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function executeBotTrade(payload: {
  ticker: string;
  direction: 'LONG' | 'SHORT';
  setup_name: string;
  confidence_pct: number;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  capital_usd?: number;
  quantity?: number;
  risk_r?: number;
  risk_usd?: number;
}): Promise<any> {
  const res = await fetch(`${API_BASE}/bot/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function closeBotTrade(tradeId: number): Promise<any> {
  const res = await fetch(`${API_BASE}/bot/close/${tradeId}`, { method: 'POST' });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchBotSettings(): Promise<BotSettings> {
  const res = await fetch(`${API_BASE}/bot/settings`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function saveBotSettings(settings: BotSettings): Promise<any> {
  const res = await fetch(`${API_BASE}/bot/settings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function testBotNotification(payload?: Partial<BotSettings>): Promise<any> {
  const res = await fetch(`${API_BASE}/bot/test-notification`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  if (!res.ok) {
    let errText = await res.text();
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.detail) errText = parsed.detail;
    } catch {
      // keep raw text
    }
    throw new Error(errText || `Error ${res.status}`);
  }
  return res.json();
}

// ── Finanzas Personales (Personal Cashflow Tracker) ───────────────────────────

export async function fetchFinanceSummary(
  currency: 'USD' | 'ARS' = 'USD',
  year?: number,
  month?: number
): Promise<FinanceSummaryResponse> {
  const params = new URLSearchParams({ currency });
  if (year) params.append('year', year.toString());
  if (month) params.append('month', month.toString());
  const res = await fetch(`${API_BASE}/finance/summary?${params.toString()}`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchFinanceTransactions(
  currency?: string,
  year?: number,
  month?: number,
  type?: string
): Promise<FinanceTransaction[]> {
  const params = new URLSearchParams();
  if (currency) params.append('currency', currency);
  if (year) params.append('year', year.toString());
  if (month) params.append('month', month.toString());
  if (type) params.append('type', type);
  const res = await fetch(`${API_BASE}/finance/transactions?${params.toString()}`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function addFinanceTransaction(
  payload: NewFinanceTransaction
): Promise<{ ok: boolean; transaction: FinanceTransaction }> {
  const res = await fetch(`${API_BASE}/finance/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function updateFinanceTransaction(
  id: number,
  payload: NewFinanceTransaction
): Promise<{ ok: boolean; transaction: FinanceTransaction }> {
  const res = await fetch(`${API_BASE}/finance/transactions/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function deleteFinanceTransaction(
  id: number
): Promise<{ ok: boolean; deleted_id: number }> {
  const res = await fetch(`${API_BASE}/finance/transactions/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}

export async function fetchFinanceInstallments(
  currency: string = 'ARS'
): Promise<any[]> {
  const res = await fetch(`${API_BASE}/finance/installments?currency=${encodeURIComponent(currency)}`);
  if (!res.ok) throw new Error(`Error ${res.status}: ${await res.text()}`);
  return res.json();
}


