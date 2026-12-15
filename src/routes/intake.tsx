import { clearDraft, readDraft, saveDraft as storeDraft } from "@/lib/intake-draft";
import { useState, useRef } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ShieldAlert, UserCheck } from "lucide-react";

import { Layout, LayoutContent, LayoutHeader } from "@astryxdesign/core/Layout";
import { Stepper, Step } from "@astryxdesign/core/Stepper";
import { Card } from "@astryxdesign/core/Card";
import { Banner } from "@astryxdesign/core/Banner";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Grid } from "@astryxdesign/core/Grid";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { VStack } from "@astryxdesign/core/VStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Divider } from "@astryxdesign/core/Divider";

import { REGIONS } from "@/lib/mock-data";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useRoles } from "@/hooks/use-roles";
import { useDiseaseFilter } from "@/hooks/use-disease-filter";
import { DISEASES, getDiseaseProfile, isDiseaseSlug, type DiseaseSlug } from "@/lib/diseases";
import { SYMPTOMS, getSymptomsForDisease } from "@/lib/intake-data";
import { newIntake, intakeSchema, type IntakeForm } from "@/lib/intake-schema";
import { Step2Clinical } from "@/components/Step2Clinical";
import { QueryError } from "@/components/QueryError";
import { requireAuth } from "@/lib/auth-gate";
import { GateCard } from "@/components/GateCard";

export const Route = createFileRoute("/intake")({
  component: Intake,
  beforeLoad: async ({ location }) => requireAuth(location.href),
  head: () => ({ meta: [{ title: "Case Intake · VectorTrace" }] }),
});

const STEPS = [
  { n: 1, label: "Demographics" },
  { n: 2, label: "Clinical" },
  { n: 3, label: "Exposure" },
  { n: 4, label: "Review" },
];

function fieldStep(field: string) {
  if (["syndrome", "symptoms", "onsetDate"].includes(field)) return 2;
  return ["exposure", "status"].includes(field) ? 3 : 1;
}
function Intake() {
  const { user, loading } = useAuth();
  const { isClinician, error: rolesError, loading: rolesLoading } = useRoles();
  if (loading || rolesLoading) {
    return (
      <Layout padding={6} contentWidth={720} height="auto">
        <VStack gap={4}>
          <Skeleton width="45%" height={32} />
          <Skeleton width="100%" height={320} />
        </VStack>
      </Layout>
    );
  }

  if (!user) {
    return (
      <GateCard
        icon={UserCheck}
        title="Sign in required"
        body="Authenticated clinician or epidemiologist credentials are required to submit case notifications."
        action={{ to: "/login", label: "Go to sign in", primary: true }}
      />
    );
  }

  if (rolesError) {
    return (
      <Layout padding={6} contentWidth={720} height="auto">
        <QueryError what="your roles" error={rolesError} onRetry={() => window.location.reload()} />
      </Layout>
    );
  }

  if (!isClinician) {
    return (
      <GateCard
        icon={ShieldAlert}
        title="Clinician role required"
        body="Your account currently holds viewer access only. Contact a surveillance administrator to request field intake permissions."
        action={{ to: "/dashboard", label: "Back to dashboard" }}
      />
    );
  }

  return <IntakeFormPage key={user.id} owner={user.id} />;
}

function IntakeFormPage({ owner }: { owner: string }) {
  const { disease: globalDisease } = useDiseaseFilter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const initialDisease = globalDisease === "all" ? "hantavirus" : globalDisease;
  const [draft] = useState(() => readDraft(owner));
  const [form, setForm] = useState<IntakeForm>(() => draft?.form ?? newIntake(initialDisease));
  const [draftRestored, setDraftRestored] = useState(Boolean(draft));
  const submission = useRef(draft?.id ?? null);
  const sending = useRef(false);
  const id = () => submission.current ?? (submission.current = crypto.randomUUID());
  const discardDraft = () => {
    clearDraft(owner);
    submission.current = null;
    setForm(newIntake(initialDisease));
    setDraftRestored(false);
    setStep(1);
    setErr(null);
    toast.info("Draft discarded");
  };
  const goTo = (next: number) => {
    if (sending.current) return;
    setErr(null);
    if (next > step) {
      const result = intakeSchema.safeParse(form);
      if (!result.success) {
        const issue = result.error.issues.find((i) => fieldStep(String(i.path[0])) < next);
        if (issue) {
          setStep(fieldStep(String(issue.path[0])));
          setErr(issue.message);
          requestAnimationFrame(() => document.getElementById("intake-error")?.focus());
          return;
        }
      }
    }
    setStep(next);
  };
  const upd = <K extends keyof IntakeForm>(k: K, v: IntakeForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
  };

  const setDisease = (diseaseSlug: DiseaseSlug) => {
    const profile = getDiseaseProfile(diseaseSlug);
    const allowedSymptoms = new Set(profile.symptoms);
    setForm((prev) => ({
      ...prev,
      diseaseSlug,
      syndrome: profile.syndromes[0]?.code ?? prev.syndrome,
      symptoms: prev.symptoms.filter((s) => allowedSymptoms.has(s)),
    }));
  };

  const setRegion = (regionName: string) => {
    const found = REGIONS.find((r) => r.name === regionName);
    setForm((prev) => ({
      ...prev,
      region: regionName,
      lat: found ? String(found.lat) : prev.lat,
      lng: found ? String(found.lng) : prev.lng,
    }));
  };

  const saveDraft = () => {
    try {
      storeDraft(owner, id(), form);
      setDraftRestored(true);
      toast.success("Draft saved in this tab for up to 24 hours");
    } catch {
      toast.error("Unable to save draft to local storage");
    }
  };

  const submit = async () => {
    const parsed = intakeSchema.safeParse(form);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErr(firstIssue ? `${firstIssue.path.join(".")}: ${firstIssue.message}` : "Invalid entry");
      return;
    }

    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setErr(null);
    try {
      const value = parsed.data;
      const profile = getDiseaseProfile(value.diseaseSlug);
      const case_id = profile.casePrefix + "-" + id();
      // Keep the id stable if the connection drops or the tab reloads mid-request.
      try {
        storeDraft(owner, id(), form);
      } catch {
        /* The in-memory id still protects retries. */
      }
      const payload = {
        case_id,
        disease_slug: value.diseaseSlug,
        region: value.region,
        lat: value.lat,
        lng: value.lng,
        syndrome: value.syndrome,
        status: value.status,
        age: value.age,
        sex: value.sex || null,
        symptoms: value.symptoms,
        exposure: value.exposure.trim() || null,
        onset_date: value.onsetDate || null,
      };
      const { error } = await supabase.from("hanta_cases").insert(payload);
      if (error) {
        if (error.code !== "23505") throw error;
        const existing = await supabase
          .from("hanta_cases")
          .select("*")
          .eq("case_id", case_id)
          .single();
        const row = existing.data;
        if (
          !row ||
          !Object.entries(payload).every(
            ([k, v]) => JSON.stringify(row[k as keyof typeof row]) === JSON.stringify(v),
          )
        )
          throw new Error(
            "A previous save may have completed. Check the registry before submitting again.",
          );
      }
      clearDraft(owner);
      void queryClient.invalidateQueries({ queryKey: ["hanta_cases"] });
      toast.success(`Case ${case_id} (${profile.shortName}) submitted to surveillance registry`);
      void navigate({ to: "/dashboard", search: { disease: value.diseaseSlug } });
    } catch (e: unknown) {
      try {
        storeDraft(owner, id(), form);
        setDraftRestored(true);
      } catch {
        /* Keep the form in memory. */
      }
      setErr(
        e instanceof Error ? e.message : "Unable to submit. Your entries are still available.",
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const activeProfile = getDiseaseProfile(form.diseaseSlug);
  const availableSymptoms = getSymptomsForDisease(activeProfile.slug);
  const symptomLabels = form.symptoms
    .map(
      (k) =>
        availableSymptoms.find((s) => s.k === k)?.label ??
        SYMPTOMS.find((s) => s.k === k)?.label ??
        k,
    )
    .join(", ");

  return (
    <Layout padding={6} contentWidth={720} height="auto">
      <LayoutHeader hasDivider>
        <VStack gap={1} paddingBlockEnd={4}>
          <Heading level={1}>Rapid Case Intake</Heading>
          <Text type="supporting">
            Submit a new {activeProfile.name} case notification directly into the multi-pathogen
            surveillance registry.
          </Text>
        </VStack>
      </LayoutHeader>

      <LayoutContent>
        <VStack gap={5}>
          {draftRestored && (
            <Banner
              status="info"
              title="Draft saved in this tab"
              description="Review the prefilled fields below or discard to start a fresh notification."
              endContent={
                <Button
                  label="Discard draft"
                  variant="secondary"
                  size="sm"
                  isDisabled={busy}
                  onClick={discardDraft}
                />
              }
            />
          )}

          {err && (
            <section id="intake-error" tabIndex={-1} role="alert">
              <Banner status="error" title="Check your notification" description={err} />
            </section>
          )}
          <Stepper
            label="Case intake progress"
            activeStep={step - 1}
            onStepClick={(idx) => goTo(idx + 1)}
          >
            {STEPS.map((s) => (
              <Step key={s.n} step={s.n - 1} label={s.label} />
            ))}
          </Stepper>

          <Card padding={6}>
            <VStack gap={5}>
              {step === 1 && (
                <FormLayout>
                  <Selector
                    label="Target pathogen"
                    isRequired
                    options={DISEASES.map((d) => ({
                      value: d.slug,
                      label: `${d.name} (${d.casePrefix})`,
                    }))}
                    value={form.diseaseSlug}
                    onChange={(val) => {
                      if (isDiseaseSlug(val)) setDisease(val);
                    }}
                  />

                  <NumberInput
                    label="Patient age"
                    isOptional
                    min={0}
                    max={120}
                    placeholder="Years"
                    value={form.age.trim() === "" ? null : Number(form.age)}
                    onChange={(val) =>
                      upd("age", val == null || Number.isNaN(val) ? "" : String(val))
                    }
                  />

                  <RadioList
                    label="Patient sex"
                    isOptional
                    orientation="horizontal"
                    value={form.sex}
                    onChange={(val) => upd("sex", val as "M" | "F")}
                  >
                    <RadioListItem value="M" label="Male (M)" />
                    <RadioListItem value="F" label="Female (F)" />
                  </RadioList>

                  <Selector
                    label="Reporting region"
                    isRequired
                    options={REGIONS.map((r) => ({ value: r.name, label: r.name }))}
                    value={form.region}
                    onChange={setRegion}
                  />

                  <Grid columns={{ minWidth: 180, max: 2, repeat: "fit" }} gap={3}>
                    <TextInput
                      label="Latitude"
                      isRequired
                      value={form.lat}
                      onChange={(val) => upd("lat", val)}
                    />
                    <TextInput
                      label="Longitude"
                      isRequired
                      value={form.lng}
                      onChange={(val) => upd("lng", val)}
                    />
                  </Grid>
                </FormLayout>
              )}

              {step === 2 && (
                <Step2Clinical
                  diseaseSlug={form.diseaseSlug}
                  syndrome={form.syndrome}
                  symptoms={form.symptoms}
                  onsetDate={form.onsetDate}
                  onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
                />
              )}

              {step === 3 && (
                <FormLayout>
                  <TextArea
                    label="Suspected exposure"
                    isOptional
                    rows={4}
                    placeholder="Rural lodging, stagnant water containers, poultry contact, healthcare/travel cluster, etc."
                    value={form.exposure}
                    onChange={(val) => upd("exposure", val)}
                  />

                  <RadioList
                    label="Lab classification status"
                    orientation="horizontal"
                    value={form.status}
                    onChange={(val) => upd("status", val as IntakeForm["status"])}
                  >
                    <RadioListItem value="Suspected" label="Suspected" />
                    <RadioListItem value="Pending" label="Pending" />
                    <RadioListItem value="Confirmed" label="Confirmed" />
                  </RadioList>
                </FormLayout>
              )}

              {step === 4 && (
                <VStack gap={4}>
                  <MetadataList columns={2} title="Review case notification">
                    <MetadataListItem label="Pathogen">{activeProfile.name}</MetadataListItem>
                    <MetadataListItem label="Patient age">
                      {form.age ? `${form.age} years` : "Not recorded"}
                    </MetadataListItem>
                    <MetadataListItem label="Sex">{form.sex || "Not recorded"}</MetadataListItem>
                    <MetadataListItem label="Region">{form.region}</MetadataListItem>
                    <MetadataListItem label="Coordinates">
                      {form.lat}, {form.lng}
                    </MetadataListItem>
                    <MetadataListItem label="Syndrome">{form.syndrome}</MetadataListItem>
                    <MetadataListItem label="Symptom onset">
                      {form.onsetDate || "Not recorded"}
                    </MetadataListItem>
                    <MetadataListItem label="Lab status">{form.status}</MetadataListItem>
                    <MetadataListItem label="Symptoms">{symptomLabels || "None"}</MetadataListItem>
                    <MetadataListItem label="Exposure notes">
                      {form.exposure || "None recorded"}
                    </MetadataListItem>
                  </MetadataList>
                </VStack>
              )}

              <Divider />

              <HStack justify="between" align="center" gap={3} wrap="wrap">
                <Button
                  label="Back"
                  variant="secondary"
                  isDisabled={step === 1}
                  onClick={() => goTo(step - 1)}
                />

                <HStack gap={2} align="center">
                  <Button
                    label="Save draft"
                    variant="ghost"
                    isDisabled={busy}
                    onClick={saveDraft}
                  />
                  {step < 4 ? (
                    <Button label="Continue" variant="primary" onClick={() => goTo(step + 1)} />
                  ) : (
                    <Button
                      label="Submit notification"
                      variant="primary"
                      isLoading={busy}
                      onClick={() => {
                        void submit();
                      }}
                    />
                  )}
                </HStack>
              </HStack>
            </VStack>
          </Card>
        </VStack>
      </LayoutContent>
    </Layout>
  );
}
