/**
 * Adding a child with medical notes, and joining a group by code.
 */
import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, renderHook, waitFor } from "../test-utils";

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn(), dismiss: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("react-native-qrcode-svg", () => {
  const { Text } = require("react-native");
  return (props: { value: string }) => <Text testID="qr">{props.value}</Text>;
});

const { supabase } = require("../../lib/supabase");
const { useAuthStore } = require("../../stores/authStore");
const { useGroupStore } = require("../../stores/groupStore");
const { usePendingInviteStore } = require("../../stores/pendingInviteStore");
const { useChildren } = require("../../hooks/useChildren");

const EMMA = { id: "kid-1", parent_id: "p1", full_name: "Emma", date_of_birth: "2018-01-01", avatar_url: null, created_at: "2026-01-01" };
const LUKAS = { ...EMMA, id: "kid-2", full_name: "Lukas" };

let childRows: unknown[] = [];
let rpcResults: Record<string, { data: unknown; error: unknown }> = {};
const originalFrom = supabase.from;

const rpcArgs = (name: string) =>
  supabase.rpc.mock.calls.filter((c: unknown[]) => c[0] === name).map((c: unknown[]) => c[1]);

const invite = (invite_type: string) => ({
  data: [{ group_id: "g1", group_name: "U8 Football", invite_type, is_expired: false, is_full: false, is_revoked: false }],
  error: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  mockParams = {};
  childRows = [EMMA, LUKAS];
  rpcResults = {
    get_my_children_notes: { data: [{ child_id: "kid-1", medical_notes: "Nut allergy" }], error: null },
    join_group_by_invite: { data: { group_id: "g1", status: "active" }, error: null },
  };
  supabase.rpc.mockImplementation((name: string) =>
    Promise.resolve(rpcResults[name] ?? { data: null, error: null })
  );
  supabase.from = jest.fn(() => ({
    select: () => ({
      eq: () => ({ order: () => Promise.resolve({ data: childRows, error: null }) }),
    }),
  }));
  useAuthStore.setState({
    session: { user: { id: "p1", email: "p@example.com" } },
    profile: { id: "p1", role: "parent", full_name: "Parent", onboarding_completed: true },
  });
  usePendingInviteStore.setState({ code: null, hydrated: true });
});
beforeAll(async () => {
  await require("../../i18n").default.changeLanguage("en");
});
afterAll(() => {
  supabase.from = originalFrom;
});

describe("useChildren", () => {
  it("shows each child with its own decrypted notes", async () => {
    const { result } = renderHook(() => useChildren("p1"));
    await waitFor(() => expect(result.current.children).toHaveLength(2));
    expect(result.current.children[0].medical_notes).toBe("Nut allergy");
    expect(result.current.children[1].medical_notes).toBeNull();
  });

  it("still lists children when their notes cannot be loaded", async () => {
    rpcResults.get_my_children_notes = { data: null, error: { message: "no key" } };
    const { result } = renderHook(() => useChildren("p1"));
    await waitFor(() => expect(result.current.children).toHaveLength(2));
  });

  it("saves the child and notes in one call, and refreshes other screens", async () => {
    childRows = [];
    const list = renderHook(() => useChildren("p1"));
    const modal = renderHook(() => useChildren("p1"));
    await waitFor(() => expect(modal.result.current.isLoading).toBe(false));
    rpcResults.add_children = { data: [EMMA], error: null };
    childRows = [EMMA];
    const input = { full_name: "Emma", date_of_birth: "2018-01-01", medical_notes: "Nut allergy" };
    await act(async () => {
      await modal.result.current.addChild(input);
    });
    expect(rpcArgs("add_children")).toEqual([{ p_children: [input] }]);
    await waitFor(() => expect(list.result.current.children).toHaveLength(1));
  });
});

describe("Join screen", () => {
  const renderJoin = () => {
    mockParams = { code: "ABC234" };
    const Screen = require("../../../app/join/[code]").default;
    return render(<Screen />);
  };

  it("joins with the child the parent picks", async () => {
    rpcResults.lookup_invite_metadata = invite("participant");
    const ui = renderJoin();
    fireEvent.press(await ui.findByText("Lukas"));
    fireEvent.press(ui.getByText("Join This Group"));
    await ui.findByText(/successfully joined "U8 Football"/);
    expect(rpcArgs("join_group_by_invite")).toEqual([{ p_code: "ABC234", p_child_id: "kid-2" }]);
  });

  it("does not guess who is joining", async () => {
    rpcResults.lookup_invite_metadata = invite("participant");
    const ui = renderJoin();
    await ui.findByText("Emma");
    fireEvent.press(ui.getByText("Join This Group"));
    expect(Alert.alert).toHaveBeenCalled();
    expect(rpcArgs("join_group_by_invite")).toEqual([]);
  });

  it("does not offer the parent themselves on a parent-with-child invite", async () => {
    rpcResults.lookup_invite_metadata = invite("parent_with_child");
    const ui = renderJoin();
    await ui.findByText("U8 Football");
    await ui.findByText("Emma");
    expect(ui.queryByText("Me")).toBeNull();
  });

  it("joins a participant without children directly", async () => {
    childRows = [];
    useAuthStore.setState({ profile: { id: "p1", role: "participant", full_name: "A" } });
    rpcResults.lookup_invite_metadata = invite("participant");
    const ui = renderJoin();
    await ui.findByText("U8 Football");
    expect(ui.queryByText("Who is joining?")).toBeNull();
    fireEvent.press(ui.getByText("Join This Group"));
    await waitFor(() =>
      expect(rpcArgs("join_group_by_invite")).toEqual([{ p_code: "ABC234", p_child_id: null }])
    );
  });
});

describe("Onboarding with an invite code waiting", () => {
  it("lets the user pick a role on a group's default code", async () => {
    usePendingInviteStore.setState({ code: "ABC234" });
    rpcResults.lookup_invite_metadata = invite("participant");
    const Screen = require("../../../app/(onboarding)/select-role").default;
    render(<Screen />);
    await waitFor(() => expect(rpcArgs("lookup_invite_metadata")).toHaveLength(1));
    await act(async () => {});
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each([
    ["ABC234", "/"],
    [null, "/(tabs)/home"],
  ])("continues from family setup with code %s to %s", (code, target) => {
    usePendingInviteStore.setState({ code });
    const Screen = require("../../../app/(onboarding)/family-setup").default;
    const ui = render(<Screen />);
    fireEvent.press(ui.getByText("Skip for now"));
    expect(mockReplace).toHaveBeenCalledWith(target);
  });
});

describe("Invites for organizers", () => {
  it("keeps the default code in the QR until another type is ready", async () => {
    mockParams = { code: "ABC234", name: "U8", groupId: "g1" };
    const Screen = require("../../../app/modals/invite-qr").default;
    const ui = render(<Screen />);
    expect(ui.getByTestId("qr").props.children).toBe("hobio://join/ABC234");
    rpcResults.create_invite_code = { data: { code: "KDS777" }, error: null };
    fireEvent.press(ui.getByText("Parent with child"));
    await ui.findByText("hobio://join/KDS777");
    fireEvent.press(ui.getByText("Participant"));
    await ui.findByText("hobio://join/ABC234");
    expect(rpcArgs("create_invite_code")).toHaveLength(1);
  });

  it("lets the database assign the code of a new group", async () => {
    const insert = jest.fn(() => ({
      select: () => ({ single: () => Promise.resolve({ data: { id: "g1", invite_code: "ABC234" }, error: null }) }),
    }));
    supabase.from = jest.fn(() => ({ insert }));
    const group = await useGroupStore.getState().createGroup({ name: "U8" });
    expect(insert).toHaveBeenCalledWith({ name: "U8" });
    expect(group.invite_code).toBe("ABC234");
  });
});

describe("Medical notes on the member screen", () => {
  const renderMember = () => {
    mockParams = { memberId: "m1", canManage: "1" };
    const row = { id: "m1", group_id: "g1", status: "active", child: EMMA };
    supabase.from = jest.fn(() => ({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: row, error: null }) }) }),
    }));
    const Screen = require("../../../app/modals/member-detail").default;
    return render(<Screen />);
  };

  it("shows the notes to the organizer", async () => {
    rpcResults.get_child_medical_notes = { data: "Nut allergy", error: null };
    await renderMember().findByText("Nut allergy");
  });

  it("says so when the notes cannot be loaded", async () => {
    rpcResults.get_child_medical_notes = { data: null, error: { code: "55000" } };
    await renderMember().findByText(/Could not load the notes/);
  });

  it("shows nothing about notes to someone who may not read them", async () => {
    rpcResults.get_child_medical_notes = { data: null, error: { code: "42501" } };
    const ui = renderMember();
    await ui.findByText("Emma");
    expect(ui.queryByText("Medical notes")).toBeNull();
  });
});
