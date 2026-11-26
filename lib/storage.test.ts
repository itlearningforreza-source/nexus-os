import { describe, expect, it } from "vitest";
import { generateStorageKey, sanitizeFileName, validateFile } from "./storage";

describe("file validation", () => {
  it("accepts a pdf whose extension matches the mime type", () => {
    expect(validateFile({ name: "contract.pdf", type: "application/pdf", size: 1200 }).valid).toBe(true);
  });

  it("rejects svg, mismatched extensions, and empty files", () => {
    expect(validateFile({ name: "logo.svg", type: "image/svg+xml", size: 100 }).valid).toBe(false);
    expect(validateFile({ name: "notes.txt", type: "application/pdf", size: 100 }).valid).toBe(false);
    expect(validateFile({ name: "empty.pdf", type: "application/pdf", size: 0 }).valid).toBe(false);
  });

  it("strips path segments from file names and keeps the tenant prefix", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    const key = generateStorageKey("org-1", "../secret.pdf");
    expect(key.startsWith("uploads/org-1/")).toBe(true);
    expect(key.includes("..")).toBe(false);
  });
});
