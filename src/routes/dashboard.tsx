import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Layout, LayoutContent, LayoutHeader } from "@astryxdesign/core/Layout";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { VStack } from "@astryxdesign/core/VStack";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Icon } from "@astryxdesign/core/Icon";
import { Banner } from "@astryxdesign/core/Banner";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { FilePlus2, MapPin, TrendingUp } from "lucide-react";

import { MetricCard } from "@/components/MetricCard";
import { EpidemicCurve } from "@/components/EpidemicCurve";
import { AlertsFeed } from "@/components/AlertsFeed";
import { RiskTable } from "@/components/RiskTable";
import { QueryError } from "@/components/QueryError";
import { useReportCounts, useRodents } from "@/hooks/use-surveillance";
import { useDiseaseFilter } from "@/hooks/use-disease-filter";
import { useAllDiseaseNowcasts } from "@/hooks/use-market-signals";
import { getDiseaseProfile } from "@/lib/diseases";
import { useNow } from "@/hooks/use-now";
import { inReportWindow } from "@/lib/time";

export const Route = createFileRoute("/dashboard")({ component: DashboardPage });

const CURVE_RANGES: Array<{ days: 7 | 30 | 90; label: string }> = [
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
];

function DashboardPage() {
  const [curveRange, setCurveRange] = useState<7 | 30 | 90>(90);
  const [curveGroupBy, setCurveGroupBy] = useState<"pathogen" | "region">("pathogen");
  const { disease } = useDiseaseFilter();
  const {
    data: cases = [],
    loading: casesLoading,
    error: casesError,
    refetch: refetchCases,
  } = useReportCounts(disease);
  const {
    data: rodents = [],
    loading: rodentsLoading,
    error: rodentsError,
    refetch: refetchRodents,
  } = useRodents(disease);
  const { data: allNowcasts, error: signalError, refetch: retrySignals } = useAllDiseaseNowcasts();
  const now = useNow();

  const activeProfile = disease === "all" ? null : getDiseaseProfile(disease);
  const effectiveGroupBy = disease === "all" ? curveGroupBy : "region";

  const topForecast = useMemo(() => {
    if (allNowcasts.length === 0) return null;
    if (disease !== "all") {
      return allNowcasts.find((n) => n.disease.slug === disease) ?? null;
    }
    return [...allNowcasts].sort(
      (a, b) => b.nowcast.compositeOutbreakRisk - a.nowcast.compositeOutbreakRisk,
    )[0];
  }, [allNowcasts, disease]);

  const metrics = useMemo(() => {
    const sum = (rows: typeof cases) => rows.reduce((total, row) => total + row.total, 0);
    const inWindow = (iso: string, minDays: number, maxDays: number) => {
      const offset = Math.max(0, minDays);
      return inReportWindow(iso, maxDays - offset, now, offset);
    };
    const delta = (curr: number, prev: number): number | null => {
      if (prev === 0) return curr === 0 ? 0 : null;
      return Math.round(((curr - prev) / prev) * 100);
    };

    const last30Cases = cases.filter((c) => inWindow(c.date, 0, 30));
    const prior30Cases = cases.filter((c) => inWindow(c.date, 30, 60));

    const last30Rodents = rodents.filter((r) => inWindow(r.date, 0, 30));
    const prior30Rodents = rodents.filter((r) => inWindow(r.date, 30, 60));

    const confirmedCases = cases.filter((c) => c.status === "Confirmed");
    const last30Confirmed = confirmedCases.filter((c) => inWindow(c.date, 0, 30));
    const prior30Confirmed = confirmedCases.filter((c) => inWindow(c.date, 30, 60));

    const pendingCases = cases.filter((c) => c.status === "Pending");
    const last30Pending = pendingCases.filter((c) => inWindow(c.date, 0, 30));
    const prior30Pending = pendingCases.filter((c) => inWindow(c.date, 30, 60));

    const yearStart = Date.UTC(new Date(now).getUTCFullYear(), 0, 1);
    const ytdConfirmed = sum(
      confirmedCases.filter((c) => +new Date(c.date) >= yearStart && +new Date(c.date) <= now),
    );

    const regionCounts = last30Cases.reduce<Record<string, number>>((acc, c) => {
      acc[c.region] = (acc[c.region] ?? 0) + c.total;
      return acc;
    }, {});
    const topRegion = Object.entries(regionCounts).sort((a, b) => b[1] - a[1])[0];

    return {
      active: {
        value: sum(last30Cases),
        delta: delta(sum(last30Cases), sum(prior30Cases)),
      },
      rodents: {
        value: last30Rodents.length,
        delta: delta(last30Rodents.length, prior30Rodents.length),
      },
      ytd: {
        value: ytdConfirmed,
        delta: delta(sum(last30Confirmed), sum(prior30Confirmed)),
      },
      pending: {
        value: sum(last30Pending),
        delta: delta(sum(last30Pending), sum(prior30Pending)),
      },
      leadFinding: topRegion
        ? `${topRegion[0]} accounts for ${topRegion[1]} of ${sum(last30Cases)} ${activeProfile ? `${activeProfile.shortName} ` : ""}notifications in the last 30 days.`
        : `Monitoring 6 regional corridors across ${activeProfile ? activeProfile.name : "multi-pathogen sentinel and bio-financial"} feeds.`,
    };
  }, [cases, rodents, now, activeProfile]);

  const loading = casesLoading || rodentsLoading;
  const queryError = casesError || rodentsError;

  return (
    <Layout padding={6} contentWidth={1360} height="auto">
      <LayoutHeader hasDivider>
        <HStack justify="between" align="end" gap={4} wrap="wrap" paddingBlockEnd={4}>
          <VStack gap={1}>
            <Heading level={1}>
              {activeProfile ? `${activeProfile.name} Surveillance` : "Surveillance Overview"}
            </Heading>
            <Text type="supporting">
              {loading || queryError ? "Reporting calendar · UTC" : metrics.leadFinding}
            </Text>
          </VStack>
          <HStack gap={2} align="center" wrap="wrap">
            <Button
              label="Outbreak predictor"
              variant="secondary"
              size="md"
              icon={<Icon icon={TrendingUp} size="sm" />}
              href={disease === "all" ? "/predictions" : `/predictions?disease=${disease}`}
            />
            <Button
              label="Open map"
              variant="secondary"
              size="md"
              icon={<Icon icon={MapPin} size="sm" />}
              href="/map"
            />
            <Button
              label="Submit case"
              variant="primary"
              size="md"
              icon={<Icon icon={FilePlus2} size="sm" />}
              href="/intake"
            />
          </HStack>
        </HStack>
      </LayoutHeader>

      <LayoutContent>
        <VStack gap={6}>
          {queryError && (
            <QueryError
              what="surveillance metrics"
              error={queryError}
              onRetry={() => {
                void refetchCases();
                void refetchRodents();
              }}
            />
          )}

          {signalError && (
            <QueryError what="experimental forecast" error={signalError} onRetry={retrySignals} />
          )}
          {topForecast && topForecast.nowcast.compositeOutbreakRisk >= 60 && (
            <Banner
              status={topForecast.nowcast.compositeOutbreakRisk >= 75 ? "error" : "warning"}
              title={`${topForecast.disease.name}: ${topForecast.nowcast.compositeOutbreakRisk.toFixed(0)}/100 experimental composite risk (${topForecast.nowcast.riskTier})`}
              description={`Leading ${topForecast.disease.shortName} basket (${topForecast.leadTickers.join(", ")}) shows ${topForecast.nowcast.latestCar7d * 100 >= 0 ? "+" : ""}${(topForecast.nowcast.latestCar7d * 100).toFixed(1)}% 7-day abnormal alpha at ${topForecast.nowcast.optimalLeadDays}d lead window.`}
              endContent={
                <Button
                  label="Inspect predictor"
                  variant="secondary"
                  size="sm"
                  icon={<Icon icon={TrendingUp} size="sm" />}
                  href={`/predictions?disease=${topForecast.disease.slug}`}
                />
              }
            />
          )}

          {!queryError && (
            <Card padding={5}>
              {loading ? (
                <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={5}>
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} width="100%" height={84} index={i} />
                  ))}
                </Grid>
              ) : (
                <Grid columns={{ minWidth: 180, max: 4, repeat: "fit" }} gap={5}>
                  <MetricCard
                    label="Active notifications (30d)"
                    value={String(metrics.active.value)}
                    delta={metrics.active.delta}
                    tone="alert"
                  />
                  <MetricCard
                    label={activeProfile ? activeProfile.sentinelLabel : "Active sentinel sites"}
                    value={String(metrics.rodents.value)}
                    delta={metrics.rodents.delta}
                    tone="warning"
                    invertDelta
                  />
                  <MetricCard
                    label="YTD confirmed (UTC)"
                    windowLabel="last 30d vs prior 30d"
                    value={String(metrics.ytd.value)}
                    delta={metrics.ytd.delta}
                    tone="info"
                  />
                  <MetricCard
                    label="Pending (30d)"
                    value={String(metrics.pending.value)}
                    delta={metrics.pending.delta}
                    tone="teal"
                  />
                </Grid>
              )}
            </Card>
          )}

          <Grid columns={{ minWidth: 340, max: 2, repeat: "fit" }} gap={4} align="start">
            <Card padding={5}>
              <VStack gap={4}>
                <HStack justify="between" align="center" gap={3} wrap="wrap">
                  <VStack gap={0.5}>
                    <Heading level={2}>Epidemic Curve</Heading>
                    <Text type="supporting">
                      {effectiveGroupBy === "pathogen"
                        ? "Report dates (UTC) grouped by monitored pathogen"
                        : `Report counts (UTC) by corridor${activeProfile ? ` · ${activeProfile.shortName}` : ""}`}
                    </Text>
                  </VStack>
                  <HStack gap={2} align="center" wrap="wrap">
                    {disease === "all" && (
                      <SegmentedControl
                        label="Curve series grouping"
                        size="sm"
                        value={curveGroupBy}
                        onChange={(val) => setCurveGroupBy(val as "pathogen" | "region")}
                      >
                        <SegmentedControlItem value="pathogen" label="Pathogen" />
                        <SegmentedControlItem value="region" label="Region" />
                      </SegmentedControl>
                    )}
                    <SegmentedControl
                      label="Epidemic curve window"
                      size="sm"
                      value={String(curveRange)}
                      onChange={(val) => setCurveRange(Number(val) as 7 | 30 | 90)}
                    >
                      {CURVE_RANGES.map((r) => (
                        <SegmentedControlItem key={r.days} value={String(r.days)} label={r.label} />
                      ))}
                    </SegmentedControl>
                  </HStack>
                </HStack>
                <EpidemicCurve days={curveRange} groupBy={effectiveGroupBy} />
              </VStack>
            </Card>

            <Card padding={5}>
              <VStack gap={4}>
                <VStack gap={0.5}>
                  <Heading level={2}>Alerts Feed</Heading>
                  <Text type="supporting">
                    Select any alert to center the geospatial map on the affected region
                  </Text>
                </VStack>
                <AlertsFeed />
              </VStack>
            </Card>
          </Grid>

          <Card padding={5}>
            <VStack gap={4}>
              <VStack gap={0.5}>
                <Heading level={2}>Regional Incidence &amp; Risk Ranking</Heading>
                <Text type="supporting">
                  Population-adjusted incidence per 100k inhabitants over the selected window
                </Text>
              </VStack>
              <RiskTable />
            </VStack>
          </Card>
        </VStack>
      </LayoutContent>
    </Layout>
  );
}
