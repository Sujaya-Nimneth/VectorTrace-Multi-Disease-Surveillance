import { readPages, sinceDays } from "@/lib/pages";
import { REGIONS } from "@/lib/mock-data";
import { useNow } from "./use-now";
import { withinWindow } from "@/lib/time";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isDemoMode } from "@/lib/demo-mode";
import {
  DISEASES,
  DISEASE_TICKER_MAPPINGS,
  PHARMA_TICKER_BY_SYMBOL,
  isDiseaseSlug,
  type DiseaseSlug,
  type SectorRole,
} from "@/lib/diseases";
import { computeDiseaseNowcast, type DiseaseNowcastResult } from "@/lib/market-prediction";
import type {
  Case,
  DiseaseNowcastSignal,
  MarketDailyBar,
  TickerSignalSummary,
} from "@/lib/mock-data";
import { MOCK_CLIMATE_SCORES, MOCK_MARKET_BARS, MOCK_WIKI_ATTENTION_Z } from "@/lib/mock-market";
import { useCases } from "@/hooks/use-surveillance";

type DbMarketBar = Tables<"market_daily_bars">;
type DbNowcastSignal = Tables<"disease_nowcast_signals">;
type DbMapping = Tables<"disease_ticker_mappings">;
type DbTicker = Tables<"pharma_tickers">;

const mapMarketBar = (r: DbMarketBar): MarketDailyBar => ({
  ticker: r.ticker,
  tradeDate: r.trade_date,
  closePrice: Number(r.close_price),
  volume: Number(r.volume),
  return1d: Number(r.return_1d),
  abnormalReturn1d: Number(r.abnormal_return_1d),
  car7d: Number(r.car_7d),
  volumeZScore: Number(r.volume_zscore),
});

const mapNowcast = (r: DbNowcastSignal): DiseaseNowcastSignal => ({
  diseaseSlug: r.disease_slug as DiseaseSlug,
  region: r.region,
  signalDate: r.signal_date,
  pharmaBasketZScore: Number(r.pharma_basket_zscore),
  wikiAttentionZScore: Number(r.wiki_attention_zscore),
  climateSuitabilityScore: Number(r.climate_suitability_score),
  compositeOutbreakRisk: Number(r.composite_outbreak_risk),
});

async function fetchMarketBars(): Promise<MarketDailyBar[]> {
  if (isDemoMode()) return MOCK_MARKET_BARS;
  const since = sinceDays(140);
  const rows = await readPages<DbMarketBar>(
    (from, to) =>
      supabase
        .from("market_daily_bars")
        .select("*", { count: "exact" })
        .gte("trade_date", since)
        .order("trade_date", { ascending: false })
        .order("ticker")
        .range(from, to),
    (r) => r.ticker + ":" + r.trade_date,
  );
  return rows.reverse().map(mapMarketBar);
}

async function fetchStoredNowcasts(): Promise<DiseaseNowcastSignal[]> {
  if (isDemoMode()) return [];
  const since = sinceDays(3);
  const rows = await readPages<DbNowcastSignal>(
    (from, to) =>
      supabase
        .from("disease_nowcast_signals")
        .select("*", { count: "exact" })
        .eq("source_version", "experimental-v1")
        .gte("signal_date", since)
        .order("signal_date", { ascending: false })
        .order("disease_slug")
        .order("region")
        .range(from, to),
    (r) => JSON.stringify([r.signal_date, r.disease_slug, r.region]),
  );
  if (rows.some((row) => !isDiseaseSlug(row.disease_slug)))
    throw new Error("Unknown signal source.");
  return rows.map(mapNowcast);
}

async function fetchBasketMappings() {
  if (isDemoMode()) {
    return {
      mappings: DISEASE_TICKER_MAPPINGS,
      tickers: PHARMA_TICKER_BY_SYMBOL,
    };
  }
  const [mapRes, tickRes] = await Promise.all([
    supabase.from("disease_ticker_mappings").select("*"),
    supabase.from("pharma_tickers").select("*"),
  ]);
  if (mapRes.error || tickRes.error) throw new Error("Unable to load basket configuration.");
  if (mapRes.data.some((m) => !isDiseaseSlug(m.disease_slug)))
    throw new Error("Unknown basket configuration.");
  const dbMappings = (mapRes.data as DbMapping[]).map((m) => ({
    diseaseSlug: m.disease_slug as DiseaseSlug,
    ticker: m.ticker,
    weight: Number(m.weight),
    leadRole: m.lead_role,
    rationale: m.rationale,
  }));
  const dbTickers = Object.fromEntries(
    (tickRes.data as DbTicker[]).map((t) => [
      t.ticker,
      {
        ticker: t.ticker,
        companyName: t.company_name,
        exchange: t.exchange,
        sectorRole: t.sector_role as SectorRole,
        isPurePlay: t.is_pure_play,
      },
    ]),
  );
  return {
    mappings: dbMappings,
    tickers: dbTickers,
  };
}

function buildDailyCaseCounts(cases: Case[], dates: string[]): number[] {
  const indexByDate = new Map(dates.map((d, i) => [d, i]));
  const counts = new Array<number>(dates.length).fill(0);
  for (const c of cases) {
    const dayKey = c.date.slice(0, 10);
    const idx = indexByDate.get(dayKey);
    if (idx !== undefined) counts[idx] += 1;
  }
  return counts;
}

function computePredictionForDisease(params: {
  diseaseSlug: DiseaseSlug;
  cases: Case[];
  barsByTicker: Map<string, MarketDailyBar[]>;
  storedSignals: DiseaseNowcastSignal[];
  mappings: typeof DISEASE_TICKER_MAPPINGS;
  tickers: typeof PHARMA_TICKER_BY_SYMBOL;
  regionFilter?: string;
}): {
  nowcast: DiseaseNowcastResult;
  tickerSummaries: TickerSignalSummary[];
} {
  const {
    diseaseSlug,
    cases,
    barsByTicker,
    storedSignals,
    mappings,
    tickers,
    regionFilter = "all",
  } = params;

  const diseaseCases = cases.filter(
    (c) =>
      (c.diseaseSlug ?? "hantavirus") === diseaseSlug &&
      (regionFilter === "all" || c.region === regionFilter),
  );

  const firstMapped = mappings.find((m) => m.diseaseSlug === diseaseSlug);
  const refBars = firstMapped ? (barsByTicker.get(firstMapped.ticker) ?? []) : [];
  const dates = refBars.map((b) => b.tradeDate);

  const dailyCases = buildDailyCaseCounts(diseaseCases, dates);

  const basketMappings = mappings.filter((m) => m.diseaseSlug === diseaseSlug);
  const basketCar7dSeries = new Array<number>(dates.length).fill(0);
  const basketVolZSeries = new Array<number>(dates.length).fill(0);
  const weightTotals = new Array<number>(dates.length).fill(0);

  const tickerSummaries: TickerSignalSummary[] = [];

  for (const mapping of basketMappings) {
    const tickerBars = barsByTicker.get(mapping.ticker) ?? [];
    const byDate = new Map(tickerBars.map((b) => [b.tradeDate, b]));
    const meta = tickers[mapping.ticker] ?? PHARMA_TICKER_BY_SYMBOL[mapping.ticker];

    for (let i = 0; i < dates.length; i++) {
      const bar = byDate.get(dates[i]);
      if (!bar) continue;
      basketCar7dSeries[i] += mapping.weight * bar.car7d;
      basketVolZSeries[i] += mapping.weight * bar.volumeZScore;
      weightTotals[i] += mapping.weight;
    }

    const latest = tickerBars[tickerBars.length - 1];
    const prior7 = tickerBars[Math.max(0, tickerBars.length - 8)];
    const return7d =
      latest && prior7 && prior7.closePrice > 0
        ? (latest.closePrice - prior7.closePrice) / prior7.closePrice
        : 0;
    const car7d = latest?.car7d ?? 0;
    const volumeZScore = latest?.volumeZScore ?? 0;
    const recentPeakCar = Math.max(...tickerBars.slice(-12).map((b) => b.car7d), car7d);
    const recentPeakVolZ = Math.max(
      ...tickerBars.slice(-12).map((b) => b.volumeZScore),
      volumeZScore,
    );

    const signalLabel: TickerSignalSummary["signalLabel"] =
      recentPeakCar >= 0.035 && recentPeakVolZ >= 1.8
        ? "Outbreak Accumulation"
        : recentPeakVolZ >= 1.6 || recentPeakCar >= 0.022
          ? "Supply Stress"
          : "Neutral";

    if (meta) {
      tickerSummaries.push({
        ticker: mapping.ticker,
        companyName: meta.companyName,
        exchange: meta.exchange,
        sectorRole: meta.sectorRole,
        isPurePlay: meta.isPurePlay,
        weight: mapping.weight,
        leadRole: mapping.leadRole,
        rationale: mapping.rationale,
        lastPrice: latest?.closePrice ?? 0,
        return7d: Number(return7d.toFixed(4)),
        car7d: Number(car7d.toFixed(4)),
        volumeZScore: Number(volumeZScore.toFixed(2)),
        signalLabel,
      });
    }
  }

  for (let i = 0; i < dates.length; i++) {
    if (weightTotals[i] > 0) {
      basketCar7dSeries[i] /= weightTotals[i];
      basketVolZSeries[i] /= weightTotals[i];
    }
  }

  const storedForDisease = storedSignals.filter(
    (s) => s.diseaseSlug === diseaseSlug && (regionFilter === "all" || s.region === regionFilter),
  );
  const wikiAttentionZ = isDemoMode()
    ? MOCK_WIKI_ATTENTION_Z[diseaseSlug]
    : storedForDisease[0].wikiAttentionZScore;
  const climateSuitability = !isDemoMode()
    ? storedForDisease.reduce((acc, s) => acc + s.climateSuitabilityScore, 0) /
      storedForDisease.length
    : MOCK_CLIMATE_SCORES[diseaseSlug];

  const nowcast = computeDiseaseNowcast({
    dates,
    dailyCases,
    basketCar7dSeries,
    basketVolZSeries,
    wikiAttentionZ,
    climateSuitability,
    horizonDays: 14,
  });

  tickerSummaries.sort(
    (a, b) => b.car7d + b.volumeZScore * 0.01 - (a.car7d + a.volumeZScore * 0.01),
  );

  return { nowcast, tickerSummaries };
}

export function useMarketBars(enabled = true) {
  return useQuery({
    queryKey: ["market_daily_bars"],
    queryFn: fetchMarketBars,
    enabled,
    staleTime: 120_000,
    refetchInterval: isDemoMode() ? false : 300_000,
  });
}

export function useAllDiseaseNowcasts(enabled = true) {
  const cases = useCases();
  const bars = useMarketBars(enabled);
  const stored = useQuery({
    queryKey: ["disease_nowcast_signals"],
    queryFn: fetchStoredNowcasts,
    staleTime: 120_000,
    refetchInterval: isDemoMode() ? false : 300_000,
    enabled,
  });
  const config = useQuery({
    queryKey: ["disease_ticker_mappings"],
    queryFn: fetchBasketMappings,
    staleTime: 300_000,
    refetchInterval: isDemoMode() ? false : 300_000,
    enabled,
  });
  const loading = cases.loading || bars.isPending || stored.isPending || config.isPending;
  const error = cases.error || bars.error || stored.error || config.error;
  const now = useNow();
  const data = useMemo(() => {
    if (!enabled || loading || error || !bars.data || !stored.data || !config.data) return [];
    const barsByTicker = new Map<string, MarketDailyBar[]>();
    for (const bar of bars.data) {
      const list = barsByTicker.get(bar.ticker) ?? [];
      list.push(bar);
      barsByTicker.set(bar.ticker, list);
    }
    const { mappings, tickers } = config.data;
    const result = [];
    for (const disease of DISEASES) {
      const basket = mappings.filter((m) => m.diseaseSlug === disease.slug);
      const signals = stored.data.filter((row) => row.diseaseSlug === disease.slug);
      const asOf = signals[0]?.signalDate;
      const latest = signals.filter((row) => row.signalDate === asOf);
      if (
        !isDemoMode() &&
        (!asOf ||
          !withinWindow(asOf, 3, now) ||
          !REGIONS.every((r) => latest.some((s) => s.region === r.name)))
      )
        continue;
      if (
        !basket.length ||
        !basket.every(({ ticker }) => {
          const rows = barsByTicker.get(ticker);
          return (
            tickers[ticker] &&
            rows &&
            rows.length >= 14 &&
            withinWindow(rows[rows.length - 1].tradeDate, 7, now)
          );
        })
      )
        continue;
      result.push({
        disease,
        asOf,
        leadTickers: basket.slice(0, 3).map((m) => m.ticker),
        ...computePredictionForDisease({
          diseaseSlug: disease.slug,
          cases: cases.allCases,
          barsByTicker,
          storedSignals: latest,
          mappings,
          tickers,
        }),
      });
    }
    return result.sort((a, b) => b.nowcast.compositeOutbreakRisk - a.nowcast.compositeOutbreakRisk);
  }, [enabled, loading, error, bars.data, stored.data, config.data, cases.allCases, now]);
  return {
    data,
    loading,
    error,
    refetch: () => {
      void cases.refetch();
      void bars.refetch();
      void stored.refetch();
      void config.refetch();
    },
  };
}
