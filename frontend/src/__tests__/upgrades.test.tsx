import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CognismArchitectureLab } from "../components/labs/CognismArchitectureLab";
import { PrReviewLab } from "../components/labs/PrReviewLab";
import { SignedLedgerPanel, NODE_VERIFY_LEDGER_CMD } from "../components/SignedLedgerPanel";

describe("Phase 0 & Phase 1 Interactive Proofs", () => {
  it("preserves table selection and filters while swapping UI drivers in CognismArchitectureLab", async () => {
    const user = userEvent.setup();
    render(<CognismArchitectureLab />);

    const search = screen.getByLabelText(/filter contacts/i);
    await user.type(search, "Elena");
    expect(screen.getByText("Elena K.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /kendo ui/i }));
    expect(search).toHaveValue("Elena");
    expect(screen.getByText(/1 selected|2 selected/i)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /48-cell profiler/i }));
    await user.click(screen.getByRole("button", { name: /update 1 row score/i }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("1/48");
    });
  });

  it("reveals mentoring review note when suspect diff line is clicked in PrReviewLab", async () => {
    const user = userEvent.setup();
    render(<PrReviewLab />);

    await user.click(screen.getByRole("button", { name: /mergeMap/i }));
    expect(screen.getByText(/exact line flagged/i)).toBeInTheDocument();
    expect(screen.getAllByText(/switchMap/i).length).toBeGreaterThanOrEqual(1);
  });

  it("uses a real Node 22 Ed25519 verification CLI command (not head -c 400)", () => {
    expect(NODE_VERIFY_LEDGER_CMD).toContain("node:crypto");
    expect(NODE_VERIFY_LEDGER_CMD).toContain("verify(null");
    expect(NODE_VERIFY_LEDGER_CMD).not.toContain("head -c 400");
  });

  it("toggles 1-byte tamper simulation in SignedLedgerPanel", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("ledger/recent")) {
        return new Response(
          JSON.stringify({
            pubkeyFingerprint: "fp123",
            keyStorage: "ephemeral",
            entries: [
              {
                seq: 1,
                pingId: "abc123",
                edgePop: "FRA",
                prevHash: "0".repeat(64),
                entryHash: "a".repeat(64),
                receipt: { amConfirmed: true },
                receiptJson: '{"seq":1}',
                signatureB64: "AAAA",
                ackedAt: null,
                ackSignatureB64: null,
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ kty: "OKP", crv: "Ed25519", x: "test" }), {
        status: 200,
      });
    });

    const user = userEvent.setup();
    render(<SignedLedgerPanel />);

    const tamperBtn = await screen.findByRole("button", { name: /simulate 1-byte tamper/i });
    await user.click(tamperBtn);
    expect(screen.getByRole("button", { name: /restore receipt/i })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
