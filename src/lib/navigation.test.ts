import { it, expect } from "vitest";
import { internalLink } from "./navigation";
import { parseDisease } from "@/hooks/use-disease-filter";
it("preserves selection and separates deep link search from the route", () => {
  expect(internalLink("/map?region=Patagonia%20Norte", "dengue")).toMatchObject({
    to: "/map",
    search: { region: "Patagonia Norte", disease: "dengue" },
  });
  expect(internalLink("/predictions?disease=mpox", "dengue").search.disease).toBe("mpox");
  expect(internalLink("/login", "dengue").search).toEqual({});
});
it.each(["constructor", "all", "invalid", null, 42])("drops unsupported search %s", (v) =>
  expect(parseDisease(v)).toBeUndefined(),
);
