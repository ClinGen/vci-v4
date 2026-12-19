import { describe, expect, it } from "vitest";
import { sourceDetailLabel } from "./sourceDetail";

const detail = (overrides: Partial<{ pmid: string; labName: string; databaseName: string; otherDescription: string }>) => ({
  pmid: "",
  labName: "",
  databaseName: "",
  otherDescription: "",
  ...overrides,
});

describe("sourceDetailLabel", () => {
  it("labels each kind of source by its detail", () => {
    expect(sourceDetailLabel("PMID", detail({ pmid: "12345678" }))).toBe("PMID 12345678");
    expect(sourceDetailLabel("Research Lab", detail({ labName: " Smith lab " }))).toBe("Research Lab: Smith lab");
    expect(sourceDetailLabel("Database (if data not published)", detail({ databaseName: "LOVD" }))).toBe("Database: LOVD");
    expect(sourceDetailLabel("Other", detail({ otherDescription: "Conference abstract" }))).toBe("Other: Conference abstract");
  });

  it("is null until the detail is filled in, and for no source", () => {
    expect(sourceDetailLabel("PMID", detail({}))).toBeNull();
    expect(sourceDetailLabel("Clinical Lab", detail({ labName: "   " }))).toBeNull();
    expect(sourceDetailLabel("PMID", null)).toBeNull();
    expect(sourceDetailLabel("", detail({ pmid: "1" }))).toBeNull();
  });
});
