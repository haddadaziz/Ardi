import type { Position } from "@/lib/api";
import { MAX_CORNERS } from "@/lib/geometry";

/** The outline being drawn. Once closed, its corners can still move. */
export type Draft = {
  /** What it delimits. */
  target: "farm" | "parcel";
  corners: Position[];
  isClosed: boolean;
  /** The corner chosen to be removed. */
  activeCorner: number | null;
};

export type DraftAction =
  | { type: "start"; target: Draft["target"]; corners?: Position[] }
  | { type: "stop" }
  | { type: "add"; position: Position }
  | { type: "insert"; index: number; position: Position }
  | { type: "move"; index: number; position: Position }
  | { type: "choose"; index: number | null }
  | { type: "remove"; index: number }
  | { type: "close" };

export const MIN_CORNERS = 3;

export function reduceDraft(
  draft: Draft | null,
  action: DraftAction,
): Draft | null {
  if (action.type === "start") {
    const corners = action.corners ?? [];
    return {
      target: action.target,
      corners,
      isClosed: corners.length > 0,
      activeCorner: null,
    };
  }
  if (action.type === "stop" || !draft) return null;
  const { corners, isClosed } = draft;

  switch (action.type) {
    case "add":
      if (isClosed || corners.length >= MAX_CORNERS) return draft;
      return { ...draft, corners: [...corners, action.position] };
    case "insert":
      if (corners.length >= MAX_CORNERS) return draft;
      return {
        ...draft,
        corners: corners.toSpliced(action.index, 0, action.position),
        activeCorner: null,
      };
    case "move":
      return { ...draft, corners: corners.with(action.index, action.position) };
    case "choose":
      return { ...draft, activeCorner: action.index };
    case "remove":
      // A closed outline stays one: it keeps at least three corners.
      if (isClosed && corners.length <= MIN_CORNERS) return draft;
      if (!corners[action.index]) return draft;
      return {
        ...draft,
        corners: corners.toSpliced(action.index, 1),
        activeCorner: null,
      };
    case "close":
      return corners.length < MIN_CORNERS
        ? draft
        : { ...draft, isClosed: true };
  }
}
