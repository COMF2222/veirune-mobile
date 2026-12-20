import { create } from "zustand";
import type { ChatGroup, ChatPerson, ChatThreadKind } from "./chatTypes";
import { clearRoomStorage } from "./roomCache";

export type ActiveThread = {
  id: number;
  kind: ChatThreadKind;
  title?: string;
  person?: ChatPerson | null;
  group?: ChatGroup | null;
};

type ChatStore = {
  ownerId: number;
  thread: ActiveThread | null;
  listenGroupId: number | null;
  listenGroupTitle: string;
  listenIgnoredGroupId: number | null;
  inviteCode: string | null;
  setOwner(ownerId: number): void;
  openThread(thread: ActiveThread): void;
  closeThread(): void;
  setListenGroup(groupId: number | null, title?: string): void;
  setListenIgnoredGroup(groupId: number | null): void;
  setInviteCode(code: string | null): void;
  reset(): void;
};

// Chat selection and the shared-listening room stay session-local. Private
// message text never enters portable preferences, backups or logs.
export const useChat = create<ChatStore>((set) => ({
  ownerId: 0,
  thread: null,
  listenGroupId: null,
  listenGroupTitle: "",
  listenIgnoredGroupId: null,
  inviteCode: null,
  setOwner: (ownerId) =>
    set((state) => {
      if (state.ownerId === ownerId) return state;
      if (state.ownerId !== 0) clearRoomStorage();
      return {
        ownerId,
        thread: null,
        listenGroupId: null,
        listenGroupTitle: "",
        listenIgnoredGroupId: null,
      };
    }),
  openThread: (thread) => set({ thread }),
  closeThread: () => set({ thread: null }),
  setListenGroup: (listenGroupId, title) =>
    set((state) => ({
      listenGroupId,
      listenGroupTitle:
        listenGroupId === null
          ? ""
          : title !== undefined
            ? title
            : state.listenGroupId === listenGroupId
              ? state.listenGroupTitle
              : "",
      listenIgnoredGroupId:
        listenGroupId === null ? state.listenIgnoredGroupId : null,
    })),
  setListenIgnoredGroup: (listenIgnoredGroupId) =>
    set({ listenIgnoredGroupId }),
  setInviteCode: (inviteCode) => set({ inviteCode }),
  reset: () =>
    set({
      ownerId: 0,
      thread: null,
      listenGroupId: null,
      listenGroupTitle: "",
      listenIgnoredGroupId: null,
      inviteCode: null,
    }),
}));
