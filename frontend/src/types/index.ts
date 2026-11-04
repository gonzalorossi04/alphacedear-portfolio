// src/types/index.ts

export interface PortfolioKPI {
  total_value_ars: number;
  total_cost_ars: number;
  unrealized_pnl_ars: number;
  unrealized_pct_ars: number;
  total_value_usd_ccl?: number;
  total_cost_usd_ccl?: number;
  unrealized_pnl_usd_ccl?: number;
  unrealized_pct_usd_ccl?: number;
  total_value_usd_oficial?: number;
  total_cost_usd_oficial?: number;
  unrealized_pnl_usd_oficial?: number;
  unrealized_pct_usd_oficial?: number;
  total_value_usd: number;
  total_cost_usd: number;
  unrealized_pnl_usd: number;
  unrealized_pct_usd: number;
  realized_pnl_ars: number;
  median_ccl: number;
  dolar_oficial?: number;
  dolar_oficial_bna?: number;
  bna_rates?: {
    compra?: number;
    venta?: number;
    fecha?: string;
    fuente?: string;
  };
  day_change_ars?: number;
  day_change_usd?: number;
  day_change_pct?: number;
  total_pnl_ars?: number;
  total_return_pct_ars?: number;
  realized_pnl_usd_ccl?: number;
  total_pnl_usd_ccl?: number;
  total_return_pct_usd_ccl?: number;
  portfolio_beta?: number;
  open_count: number;
  closed_count: number;
  anomalies_count: number;
}

export interface OpenPosition {
  symbol_ba: string;
  underlying_usd: string;
  conversion_ratio: number;
  asset_type: string;
  sector: string;
  superinvestors: string[];
  open_qty: number;
  underlying_shares?: number;
  ppc_ars: number;
  open_cost_ars: number;
  current_price_ars: number;
  current_value_ars: number;
  unrealized_pnl_ars: number;
  unrealized_pct_ars: number;
  current_price_usd: number;
  day_change_pct?: number;
  day_change_ars?: number;
  day_change_usd?: number;
  ppc_usd: number;
  ppc_usd_underlying?: number;
  ppc_cedear_usd?: number;
  price_cedear_usd?: number;
  ppc_underlying_usd?: number;
  price_underlying_usd?: number;
  current_value_usd: number;
  cost_usd?: number;
  unrealized_pnl_usd: number;
  unrealized_pct_usd: number;
  current_value_usd_ccl?: number;
  cost_usd_ccl?: number;
  unrealized_pnl_usd_ccl?: number;
  unrealized_pct_usd_ccl?: number;
  current_value_usd_oficial?: number;
  cost_usd_oficial?: number;
  unrealized_pnl_usd_oficial?: number;
  unrealized_pct_usd_oficial?: number;
  implied_ccl: number;
  ccl_spread_pct: number;
  cedear_arbitrage_status: string;
  valuation_status: string;
  composite_fair_value_usd?: number;
  upside_potential_pct?: number;
  market_session?: 'REGULAR' | 'PRE' | 'POST';
  extended_change_pct?: number | null;
  extended_price_usd?: number | null;
  next_earnings_date?: string | null;
  earnings_business_days?: number | null;
  earnings_session?: 'PRE' | 'POST' | null;
  beta?: number;
}

export interface ClosedPosition {
  symbol_ba: string;
  underlying_usd: string;
  conversion_ratio: number;
  asset_type: string;
  sector: string;
  realized_pnl_ars: number;
  realized_pnl_usd?: number;
  realized_pnl_usd_ccl?: number;
  realized_pct_ars?: number;
  realized_pct_usd?: number;
}

export interface Anomaly {
  symbol: string;
  trade_date: string;
  missing_buy_qty: number;
  message: string;
}

export interface Transaction {
  id: number;
  portfolio_id: string;
  symbol: string;
  trade_date: string;
  transaction_type: 'BUY' | 'SELL';
  quantity: number;
  purchase_price: number;
  commission?: number;
  comment?: string;
  source: string;
  created_at: string;
}

export interface PortfolioMetaItem {
  portfolio_id: string;
  name: string;
  created_at: string;
  total_transactions: number;
  total_buys: number;
  total_sells: number;
  symbols: string[];
}

export interface PortfolioResponse {
  portfolio_id?: string;
  portfolio_beta?: number;
  kpi: PortfolioKPI;
  open_positions: OpenPosition[];
  closed_positions: ClosedPosition[];
  anomalies: Anomaly[];
  transactions?: Transaction[];
  updated_at: string;
}

export interface PerformancePoint {
  date: string;
  return_pct: number;
  portfolio_value: number;
  invested_capital: number;
  benchmark_pct?: number | null;
  benchmark_spy_pct?: number | null;
  benchmark_qqq_pct?: number | null;
}

export interface MonthlyReturnItem {
  year: number;
  month: number | string;
  month_num?: number;
  month_name?: string;
  label: string;
  return_pct: number;
  portfolio?: number;
  sp500?: number;
  nasdaq?: number;
  spy_pct?: number;
  qqq_pct?: number;
}

export interface YearlyReturnItem {
  year: number;
  label: string;
  return_pct: number;
  portfolio?: number;
  sp500?: number;
  nasdaq?: number;
  spy_pct?: number;
  qqq_pct?: number;
}

export interface PerformanceResponse {
  period: string;
  currency: string;
  currency_label?: string;
  available_years?: number[];
  period_return_pct: number;
  period_pnl_amount: number;
  benchmark_return_pct?: number | null;
  benchmark_spy_pct?: number | null;
  benchmark_qqq_pct?: number | null;
  alpha_pct?: number | null;
  alpha_sp500?: number | null;
  alpha_nasdaq?: number | null;
  alpha_spy_pct?: number | null;
  alpha_qqq_pct?: number | null;
  series: PerformancePoint[];
  monthly_returns?: MonthlyReturnItem[];
  yearly_returns?: YearlyReturnItem[];
  computed_at: string;
}

export interface ScreenerAsset {
  ticker_ba: string;
  ticker_usd: string;
  company_name: string;
  sector: string;
  region?: string;
  day_change_pct?: number;
  price_usd: number;
  ratio: number;
  ws_target_mean?: number;
  math_intrinsic?: number;
  composite_fair_value?: number;
  upside_pct: number;
  margin_of_safety_pct?: number;
  drawdown_52w_pct?: number;
  valuation_status: string;
  ccl_spread_pct?: number;
  cedear_arbitrage_status?: string;
  hybrid_score: number;
  opportunity_score?: number;
  rsi?: number;
  dist_sma200_pct?: number;
  dist_sma50_pct?: number;
  fundamental_pts?: number;
  technical_pts?: number;
  signal: string;
  catalyst?: string;
  setup_label?: string;
  superinvestors?: string[];
}

export interface GlobalMarketCardItem {
  id: string;
  name: string;
  symbol: string;
  currency: 'USD' | 'ARS';
  is_index?: boolean;
  price: number;
  change_pct: number;
  change_abs?: number;
  is_pos: boolean;
  sparkline: number[];
}

export interface FearGreedData {
  score: number;
  zone: 'EXTREME_FEAR' | 'FEAR' | 'NEUTRAL' | 'GREED' | 'EXTREME_GREED' | string;
  label: string;
  label_en?: string;
  previous_close?: number;
  previous_1_week?: number;
  previous_1_month?: number;
  source?: string;
  updated_at?: string;
}

export interface InvestmentThesisItem {
  id: string;
  ticker_usd: string;
  ticker_ba: string;
  company_name: string;
  sector: string;
  investor_style: string;
  issued_date: string;
  horizon: string;
  status: 'Tesis Activa' | 'En Zona de Acumulación' | string;
  moat_type: string;
  moat_summary: string;
  thesis_summary: string;
  catalysts: string[];
  roic_pct: number;
  operating_margin_pct: number;
  eps_growth_proj_pct: number;
  fcf_yield_pct: number;
  price_usd: number;
  day_change_pct: number;
  fair_value_usd: number;
  upside_pct: number;
  margin_of_safety_pct: number;
}

export interface ScreenerResponse {
  total_assets: number;
  median_ccl: number;
  global_markets?: GlobalMarketCardItem[];
  fear_greed?: FearGreedData;
  theses?: InvestmentThesisItem[];
  top_10?: ScreenerAsset[];
  top_20?: ScreenerAsset[];
  assets: ScreenerAsset[];
  updated_at: string;
}

export interface QuarterReport {
  quarter: string;
  eps_estimate?: number;
  eps_actual?: number;
  surprise_pct?: number;
  beat_miss: string;
}

export interface NewsArticle {
  title: string;
  summary: string;
  published: string;
  sentiment: 'ALCISTA' | 'NEUTRAL' | 'BAJISTA';
  url: string;
}

export interface TopFund {
  holder: string;
  shares: number;
  pct_out: number;
  value: number;
}

export interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Asset360Response {
  ba_symbol: string;
  usd_ticker: string;
  company_name: string;
  sector: string;
  earnings: {
    last_4_quarters: QuarterReport[];
    forward_estimates: {
      forward_eps?: number;
      forward_pe?: number;
      revenue_growth_yoy?: number;
      earnings_growth_yoy?: number;
      peg_ratio?: number;
      analyst_target_mean?: number;
      analyst_target_low?: number;
      analyst_target_high?: number;
    };
    next_earnings_date?: string;
    days_to_earnings?: number;
  };
  smart_money: {
    institutional_pct?: number;
    insider_pct?: number;
    top10_funds: TopFund[];
    superinvestors_13f: string[];
    insider_transactions: Array<{
      date: string;
      insider: string;
      shares: number;
      value: number;
      type: string;
    }>;
    analyst_consensus: {
      strong_buy?: number;
      buy?: number;
      hold?: number;
      sell?: number;
      strong_sell?: number;
    };
    upgrades_downgrades: Array<{
      date: string;
      firm: string;
      to_grade: string;
      action: string;
    }>;
  };
  news: {
    articles: NewsArticle[];
    sentiment_summary: {
      alcista: number;
      neutral: number;
      bajista: number;
      flow: string;
    };
  };
  chart_candles: Candle[];
  valuation: {
    current_price_usd: number;
    ws_target_mean_usd?: number;
    ws_target_range_usd?: [number, number];
    graham_intrinsic_usd?: number;
    dcf_intrinsic_usd?: number;
    math_intrinsic_usd?: number;
    composite_fair_value_usd?: number;
    upside_potential_pct: number;
    margin_of_safety_pct: number;
    valuation_status: string;
    drawdown_52w_pct: number;
    implied_ccl_ars?: number;
    ccl_spread_vs_market_pct: number;
    cedear_arbitrage_status: string;
  };
  score: {
    hybrid_score: number;
    fundamental_pts: number;
    technical_pts: number;
    signal: string;
    fundamental_detail: Record<string, any>;
    technical_detail: Record<string, any>;
  };
  swing?: {
    longs: SwingSetup[];
    shorts: SwingSetup[];
    smc: Record<string, any>;
  };
  bloomberg?: {
    profile: {
      ticker: string;
      display_symbol: string;
      company_name: string;
      exchange: string;
      sector: string;
      industry: string;
      price_usd: number;
      day_change_pct: number;
      market_cap?: number;
      beta?: number;
      high_52w?: number;
      low_52w?: number;
      dist_high_52w_pct?: number;
      dist_low_52w_pct?: number;
    };
    valuation: {
      fair_value_usd: number;
      upside_potential_pct: number;
      margin_of_safety_pct: number;
      valuation_status: string;
      pe_ttm?: number;
      forward_pe?: number;
      ps_ratio?: number;
      pb_ratio?: number;
      ev_ebitda?: number;
      peg_ratio?: number;
      pfcf?: number;
    };
    profitability: {
      gross_margin?: number | null;
      operating_margin?: number | null;
      net_margin?: number | null;
      roe?: number | null;
      roic?: number | null;
      debt_to_equity?: number | null;
      revenue_growth_yoy?: number | null;
      earnings_growth_yoy?: number | null;
    };
    technicals: {
      ema_21?: number;
      ema_52?: number;
      ema_200?: number;
      sma_50?: number;
      sma_200?: number;
      dist_ema_21_pct?: number;
      dist_ema_52_pct?: number;
      dist_ema_200_pct?: number;
      rsi_14?: number;
      macd?: number;
      macd_signal?: number;
      macd_hist?: number;
      atr?: number;
      rvol_30d?: number;
      rs_spy?: number;
    };
    hist_avg?: {
      pe_ttm?: number;
      forward_pe?: number;
      peg_ratio?: number;
      ev_ebitda?: number;
      ps_ratio?: number;
      pb_ratio?: number;
      pfcf?: number;
      gross_margin?: number;
      operating_margin?: number;
      net_margin?: number;
      roe?: number;
      roic?: number;
      debt_to_equity?: number;
      revenue_growth_yoy?: number;
      earnings_growth_yoy?: number;
    };
    hist_avg_10y?: {
      pe_ttm?: number;
      forward_pe?: number;
      peg_ratio?: number;
      ev_ebitda?: number;
      ps_ratio?: number;
      pb_ratio?: number;
      pfcf?: number;
      gross_margin?: number;
      operating_margin?: number;
      net_margin?: number;
      roe?: number;
      roic?: number;
      debt_to_equity?: number;
      revenue_growth_yoy?: number;
      earnings_growth_yoy?: number;
    };
    analyst_forecast?: {
      target_high: number;
      target_mean: number;
      target_low: number;
      upside_high_pct: number;
      upside_mean_pct: number;
      upside_low_pct: number;
      analyst_count: number;
      recommendation: string;
    };
  };
  updated_at: string;
}

export interface SwingSetup {
  ticker_usd?: string;
  ticker_ba?: string;
  sector?: string;
  direction: 'LONG' | 'SHORT';
  setup_name: string;
  conviction: number;
  entry_price: number;
  stop_loss: number;
  take_profit1: number;
  take_profit2: number;
  risk_reward: number;
  risk_reward_tp1?: number;
  atr14: number;
  notes: string[];
}

export interface SwingResponse {
  scanned_assets: number;
  total_longs: number;
  total_shorts: number;
  long_opportunities: SwingSetup[];
  short_opportunities: SwingSetup[];
  updated_at: string;
}

export interface MarketSummaryResponse {
  oficial_bna: {
    name: string;
    venta: number;
    compra: number;
    fecha?: string;
    change_pct?: string;
    is_pos?: boolean;
  };
  ccl?: {
    name: string;
    venta: number;
    change_pct: string;
    is_pos: boolean;
  };
  mep?: {
    name: string;
    venta: number;
    change_pct: string;
    is_pos: boolean;
  };
  spy: {
    name: string;
    price: number;
    change_pct: string;
    is_pos: boolean;
  };
  qqq: {
    name: string;
    price: number;
    change_pct: string;
    is_pos: boolean;
  };
  market_session?: 'REGULAR' | 'PRE' | 'POST';
  market_hours_art?: {
    pre_open: string;
    regular_open: string;
    regular_close: string;
    post_close: string;
  };
  holiday?: MarketHolidayInfo;
  timestamp: string;
}

export interface MarketHolidayInfo {
  date?: string;
  is_arg_holiday: boolean;
  arg_name?: string | null;
  is_us_holiday: boolean;
  us_name?: string | null;
}

export interface BotSignal {
  signal_id: string;
  ticker: string;
  name: string;
  exchange: string;
  direction: 'LONG' | 'SHORT';
  setup_name: string;
  confidence_pct: number;
  current_price: number;
  entry_price: number;
  entry_zone_min: number;
  entry_zone_max: number;
  stop_loss: number;
  stop_loss_pct: number;
  take_profit_1: number;
  take_profit_2: number;
  tp1_pct: number;
  tp2_pct: number;
  profit_range_usd: string;
  profit_range_pct: string;
  risk_reward_ratio: number;
  justifications: string[];
  triggered_at: string;
  next_earnings_date?: string | null;
  earnings_business_days?: number | null;
  earnings_warning?: string | null;
}

export interface AlpacaAccountInfo {
  equity: number;
  cash: number;
  buying_power: number;
  portfolio_value: number;
  daytrade_count: number;
  multiplier: string;
  shorting_enabled: boolean;
  day_change_usd?: number;
  day_change_pct?: number;
  paper_mode?: boolean;
  configured?: boolean;
  reg_t_ok?: boolean;
}

export interface BotTradeItem {
  id: number;
  ticker: string;
  direction: 'LONG' | 'SHORT';
  setup_name: string;
  confidence_pct: number;
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  capital_usd: number;
  quantity: number;
  status: 'OPEN' | 'CLOSED';
  alpaca_order_id?: string | null;
  break_even_active?: boolean;
  current_price?: number;
  live_pnl_usd?: number;
  live_pnl_pct?: number;
  progress_pct?: number;
  exit_price?: number;
  pnl_usd?: number;
  pnl_pct?: number;
  close_reason?: string;
  opened_at: string;
  closed_at?: string;
}

export interface BotSettings {
  bot_enabled?: boolean;
  telegram_bot_token?: string;
  telegram_chat_id?: string;
  telegram_configured?: boolean;
  email_alerts_enabled: boolean;
  email_recipient?: string;
  alpaca_api_key?: string;
  alpaca_secret_key?: string;
  alpaca_configured?: boolean;
  alpaca_paper_mode?: boolean;
}

export interface BotDashboardResponse {
  status: string;
  bot_enabled?: boolean;
  scanner_filter: string;
  last_scan: string;
  active_signals_count: number;
  signals: BotSignal[];
  open_trades: BotTradeItem[];
  closed_trades: BotTradeItem[];
  performance: {
    win_rate_pct: number;
    profit_factor: number;
    net_pnl_usd: number;
    total_closed_trades: number;
    winning_trades: number;
    losing_trades: number;
    live_open_pnl_usd: number;
    total_net_pnl_usd: number;
    expectancy_r?: number;
    max_drawdown_pct?: number;
  };
  settings: BotSettings;
}

export interface FinanceTransaction {
  id: number;
  date: string;
  type: 'income' | 'expense';
  category: string;
  description: string;
  amount: number;
  currency: 'USD' | 'ARS';
  account: string;
  installment_group_id?: string | null;
  installment_number?: number;
  total_installments?: number;
  is_installment?: boolean;
  is_recurring?: boolean;
  recurring_group_id?: string | null;
  created_at?: string;
}

export interface FinanceCategorySummary {
  category: string;
  amount: number;
  percentage: number;
}

export interface FinanceMonthlyHistory {
  month: string;
  month_name?: string;
  income: number;
  expense: number;
  savings: number;
}

export interface FinanceSummaryResponse {
  currency: string;
  year?: number;
  period: string;
  total_income: number;
  total_expense: number;
  net_savings: number;
  savings_rate_pct: number;
  ccl_rate?: number;
  categories: FinanceCategorySummary[];
  monthly_history: FinanceMonthlyHistory[];
}

export interface NewFinanceTransaction {
  date?: string;
  type: 'income' | 'expense';
  category: string;
  description?: string;
  amount: number;
  currency?: 'USD' | 'ARS';
  account?: string;
  total_installments?: number;
  is_installment?: boolean;
  is_recurring?: boolean;
}

export interface FinanceInstallmentPlan {
  installment_group_id: string;
  description: string;
  category: string;
  account: string;
  amount_per_installment: number;
  total_amount: number;
  total_installments: number;
  paid_installments: number;
  remaining_installments: number;
  remaining_balance: number;
  start_date: string;
  end_date: string;
}

