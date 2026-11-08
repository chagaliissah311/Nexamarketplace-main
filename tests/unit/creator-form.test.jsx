import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import "@testing-library/jest-dom/vitest"
import CreatorForm from "@/components/CreatorForm"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function fillRequiredFields() {
  fireEvent.change(screen.getByPlaceholderText("Full name"), { target: { value: "Amina Creator" } })
  fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "amina@example.com" } })
}

describe("CreatorForm", () => {
  it("shows success only after the server confirms the saved application", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, id: "application-1" }),
    })
    vi.stubGlobal("fetch", fetchMock)
    render(<CreatorForm />)

    fillRequiredFields()
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Application submitted")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("shows the server's eligibility error without reporting success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "You must have an approved store before applying as a creator." }),
    }))
    render(<CreatorForm />)

    fillRequiredFields()
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("approved store")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("does not treat an OK response without a saved application ID as success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }))
    render(<CreatorForm />)

    fillRequiredFields()
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("application was not saved")
  })

  it("prevents duplicate submissions while a request is in flight", async () => {
    let resolveRequest
    const fetchMock = vi.fn(() => new Promise((resolve) => {
      resolveRequest = resolve
    }))
    vi.stubGlobal("fetch", fetchMock)
    render(<CreatorForm />)

    fillRequiredFields()
    const form = screen.getByRole("button", { name: "Apply" }).closest("form")
    fireEvent.submit(form)
    fireEvent.submit(form)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("button", { name: "Submitting..." })).toBeDisabled()

    resolveRequest({
      ok: true,
      json: async () => ({ ok: true, id: "application-1" }),
    })
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Application submitted"))
  })
})
