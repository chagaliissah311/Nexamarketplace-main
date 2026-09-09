import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StoreIdentityPhotos from "../components/StoreIdentityPhotos";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("store identity camera", () => {
  it("captures a JPEG and releases the camera", async () => {
    const stop = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] }),
    } });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(callback => callback(new Blob(["photo"], { type: "image/jpeg" })));
    const onChange = vi.fn();
    render(<StoreIdentityPhotos value={{ face: null, front: null, back: null }} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Open live camera" }));
    const capture = await screen.findByRole("button", { name: "Capture face photo" });
    const video = screen.getByLabelText("Live face camera");
    Object.defineProperties(video, { videoWidth: { value: 720 }, videoHeight: { value: 720 } });
    fireEvent.click(capture);
    expect(onChange.mock.calls[0][0].face.type).toBe("image/jpeg");
    expect(stop).toHaveBeenCalledOnce();
  });

  it("explains denied camera permission", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
      getUserMedia: vi.fn().mockRejectedValue(new Error("NotAllowedError")),
    } });
    render(<StoreIdentityPhotos value={{ face: null, front: null, back: null }} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Open live camera" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Allow camera permission");
  });

  it("releases a camera that finishes opening after navigation", async () => {
    const stop = vi.fn();
    let finish;
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
      getUserMedia: () => new Promise(resolve => { finish = resolve; }),
    } });
    const { unmount } = render(<StoreIdentityPhotos value={{ face: null, front: null, back: null }} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Open live camera" }));
    unmount();
    finish({ getTracks: () => [{ stop }] });
    await Promise.resolve();
    expect(stop).toHaveBeenCalledOnce();
  });
});
