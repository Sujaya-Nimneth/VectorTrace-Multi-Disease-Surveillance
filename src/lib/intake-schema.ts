import { z } from "zod";
import { REGIONS } from "@/lib/mock-data";
import { SYMPTOMS } from "@/lib/intake-data";
import { DISEASE_SLUGS, getDiseaseProfile, type DiseaseSlug } from "@/lib/diseases";

const REGION_NAMES = REGIONS.map((r) => r.name) as [string, ...string[]];
const SYMPTOM_KEYS = SYMPTOMS.map((s) => s.k) as [string, ...string[]];

export type IntakeForm = {
  diseaseSlug: DiseaseSlug;
  age: string;
  sex: "M" | "F" | "";
  region: string;
  lat: string;
  lng: string;
  syndrome: string;
  status: "Pending" | "Suspected" | "Confirmed";
  symptoms: string[];
  onsetDate: string;
  exposure: string;
};

export const DEFAULT_INTAKE_FORM: IntakeForm = {
  diseaseSlug: "hantavirus",
  age: "",
  sex: "",
  region: REGIONS[0].name,
  lat: String(REGIONS[0].lat),
  lng: String(REGIONS[0].lng),
  syndrome: "HPS",
  status: "Pending",
  symptoms: [],
  onsetDate: "",
  exposure: "",
};

export const intakeFields = z.object({
  diseaseSlug: z.enum(DISEASE_SLUGS, {
    message: "Pathogen must be one of the active surveillance diseases",
  }),
  age: z
    .string()
    .refine(
      (v) =>
        v.trim() === "" ||
        (/^\d+$/.test(v.trim()) &&
          Number.isInteger(Number(v)) &&
          Number(v) >= 0 &&
          Number(v) <= 120),
      "Age must be a whole number between 0 and 120",
    ),
  sex: z.enum(["M", "F", ""]),
  region: z.enum(REGION_NAMES, {
    message: "Region must be one of the known surveillance regions",
  }),
  lat: z.string().refine((v) => {
    const n = Number(v);
    return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v.trim()) && Number.isFinite(n) && n >= -90 && n <= 90;
  }, "Latitude must be between -90 and 90"),
  lng: z.string().refine((v) => {
    const n = Number(v);
    return (
      /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v.trim()) && Number.isFinite(n) && n >= -180 && n <= 180
    );
  }, "Longitude must be between -180 and 180"),
  syndrome: z.string().min(1, "Clinical syndrome is required").max(64),
  status: z.enum(["Pending", "Suspected", "Confirmed"]),
  symptoms: z.array(z.enum(SYMPTOM_KEYS)).max(SYMPTOM_KEYS.length),
  onsetDate: z
    .string()
    .refine((v) => v === "" || z.iso.date().safeParse(v).success, "Invalid onset date")
    .refine(
      (v) => v === "" || new Date(v).getTime() <= Date.now(),
      "Onset date cannot be in the future",
    ),
  exposure: z.string().max(2000, "Exposure notes are limited to 2000 characters"),
});
export const intakeSchema = intakeFields
  .superRefine((value, ctx) => {
    if (Number(value.lat) === 0 && Number(value.lng) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message: "Latitude and longitude cannot both be zero",
      });
    }

    const profile = getDiseaseProfile(value.diseaseSlug);
    if (
      value.symptoms.some((key) => !profile.symptoms.includes(key)) ||
      new Set(value.symptoms).size !== value.symptoms.length
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["symptoms"],
        message: "Review the selected symptoms for this form.",
      });
    }
    const validSyndromes = new Set(profile.syndromes.map((s) => s.code));
    if (!validSyndromes.has(value.syndrome)) {
      ctx.addIssue({
        code: "custom",
        path: ["syndrome"],
        message: `Syndrome "${value.syndrome}" is not valid for ${profile.name}`,
      });
    }
  })
  .transform((value) => ({
    ...value,
    lat: Number(value.lat),
    lng: Number(value.lng),
    age: value.age.trim() ? Number(value.age) : null,
  }));

export function newIntake(diseaseSlug: DiseaseSlug): IntakeForm {
  return {
    ...DEFAULT_INTAKE_FORM,
    diseaseSlug,
    syndrome: getDiseaseProfile(diseaseSlug).syndromes[0].code,
    symptoms: [],
  };
}
