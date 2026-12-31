import React from "react";
import { Alert } from "react-native";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { generateInvoiceRecords, getEffectiveStatus } from "../lib/billing";
import type { MemberWithDetails } from "../hooks/useMembers";

const mockGenerate = jest.fn().mockResolvedValue(1);
let mockGroup: Record<string, unknown>;
let mockOrganizations: { id: string }[];
let mockInvoices: Record<string, unknown>[];

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ groupId: "g1" }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock("../stores/groupStore", () => ({
  useGroupStore: () => ({ groups: [mockGroup], organizations: mockOrganizations }),
}));
jest.mock("../hooks/useMembers", () => ({ useMembers: () => ({ members: [] }) }));
jest.mock("../hooks/useInvoices", () => ({
  useInvoices: () => ({
    invoices: mockInvoices,
    isLoading: false,
    generateInvoices: mockGenerate,
    markPaid: jest.fn(),
    markUnpaid: jest.fn(),
    stats: {
      totalExpected: 0, totalReceived: 0, totalOverdue: 0, paidCount: 0,
      unpaidCount: 0, overdueCount: 0, totalInvoices: 0, collectionRate: 0,
    },
  }),
}));

const InvoicesScreen = require("../../app/(tabs)/groups/[groupId]/invoices").default;
const today = new Date(2026, 5, 15);
const invoice = {
  id: "i1", memberName: "Ana", amount: 30, currency: "EUR", status: "unpaid",
  period_start: "2026-06-01", period_end: "2026-06-30", notes: "IBAN LT00",
};

beforeEach(() => {
  mockGenerate.mockClear();
  mockGroup = { id: "g1", name: "Judo", organization_id: "o1", price_per_month: 30, currency: "EUR" };
  mockOrganizations = [{ id: "o1" }];
  mockInvoices = [];
});

describe("getEffectiveStatus", () => {
  it.each([
    ["unpaid", "2026-06-14", "overdue"],
    ["unpaid", "2026-06-15", "unpaid"],
    ["paid", "2026-05-31", "paid"],
    ["refunded", "2026-05-31", "refunded"],
  ] as const)("%s ending %s shows %s", (status, period_end, expected) => {
    expect(getEffectiveStatus({ status, period_end }, today)).toBe(expected);
  });
});

it("stores the payment note on generated invoices", () => {
  const member = { id: "m1", status: "active", profile_id: null, child_id: "c1" } as MemberWithDetails;
  const [record] = generateInvoiceRecords("g1", [member], 30, "EUR", "monthly", [], "IBAN LT00", today);
  expect(record).toMatchObject({ notes: "IBAN LT00", child_id: "c1", amount: 30, status: "unpaid" });
});

describe("group billing screen", () => {
  it.each([null, 0])("does not create invoices when the price is %s", (price) => {
    mockGroup.price_per_month = price;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { getByText } = render(<InvoicesScreen />);
    fireEvent.press(getByText(/generateInvoices|Generate Invoices/));
    expect(alert).toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("offers the latest note again when generating", async () => {
    mockInvoices = [invoice];
    const { getByText } = render(<InvoicesScreen />);
    fireEvent.press(getByText(/generateInvoices|Generate Invoices/));
    await waitFor(() =>
      expect(mockGenerate).toHaveBeenCalledWith(30, "EUR", "monthly", "IBAN LT00")
    );
  });

  it("shows members how to pay an unpaid invoice", () => {
    mockOrganizations = [];
    mockInvoices = [invoice];
    const { getByText } = render(<InvoicesScreen />);
    expect(getByText(/IBAN LT00/)).toBeTruthy();
  });
});
