import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import EventImageUpload from "@/components/EventImageUpload";
import { uploadToImageKit } from "@/lib/imageKitClientUpload";

vi.mock("@/lib/imageKitClientUpload", () => ({ uploadToImageKit: vi.fn() }));

function Form() {
  const [value, setValue] = useState("");
  const [uploading, setUploading] = useState(false);
  return <EventImageUpload value={value} onChange={setValue} uploading={uploading} onUploadingChange={setUploading} />;
}

afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("organizer hero image upload", () => {
  it("uploads a device image to ImageKit and allows removing its preview", async () => {
    let finish;
    uploadToImageKit.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<Form />);
    const file = new File(["image"], "poster.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Hero image"), { target: { files: [file] } });
    expect(screen.getByLabelText("Hero image")).toBeDisabled();
    expect(uploadToImageKit).toHaveBeenCalledWith(file, "/events/images");
    finish({ url: "https://ik.imagekit.io/demo/poster.jpg" });
    expect(await screen.findByAltText("Event hero preview")).toHaveAttribute("src", "https://ik.imagekit.io/demo/poster.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));
    expect(screen.queryByAltText("Event hero preview")).not.toBeInTheDocument();
  });

  it("shows upload failures and enables retry", async () => {
    uploadToImageKit.mockRejectedValue(new Error("Upload failed"));
    render(<Form />);
    fireEvent.change(screen.getByLabelText("Hero image"), { target: { files: [new File(["image"], "poster.png", { type: "image/png" })] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Upload failed");
    await waitFor(() => expect(screen.getByLabelText("Hero image")).toBeEnabled());
  });

  it("rejects non-images before uploading", () => {
    render(<Form />);
    fireEvent.change(screen.getByLabelText("Hero image"), { target: { files: [new File(["pdf"], "poster.pdf", { type: "application/pdf" })] } });
    expect(screen.getByRole("alert")).toHaveTextContent("Unsupported file type");
    expect(uploadToImageKit).not.toHaveBeenCalled();
  });
});
