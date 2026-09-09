import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import toast from "react-hot-toast";
import ContributorUploadPage from "@/app/contributor/upload/page.jsx";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/contributor/ContributorLayout", () => ({ useContributor: () => ({ profile: { institution: "College" } }) }));
vi.mock("react-hot-toast", () => ({ default: { error: vi.fn(), success: vi.fn() } }));
globalThis.React = React;
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("contribution file selection", () => {
  it.each(["", "application/octet-stream", "application/pdf"])("accepts a PDF with browser type %s", (type) => {
    const { container } = render(<ContributorUploadPage />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(["%PDF-1.7"], "notes.PDF", { type })] } });
    expect(screen.getByText("notes.PDF")).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });
  it("rejects a non-PDF selection", () => {
    const { container } = render(<ContributorUploadPage />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(["text"], "notes.txt", { type: "text/plain" })] } });
    expect(toast.error).toHaveBeenCalledWith("Only PDF files are allowed");
  });
});
