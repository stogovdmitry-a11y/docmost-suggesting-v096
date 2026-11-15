import * as Y from "yjs";
import {
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import type { ProsemirrorBinding } from "@tiptap/y-tiptap";
import type { EditorState } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";

export type HighlightSuggestion = {
  id: string;
  originalText: string;
  selection: { anchor: object; head: object };
};

export function getSuggestionRange(
  state: EditorState,
  suggestion: HighlightSuggestion,
): { from: number; to: number } | null {
  const binding = ySyncPluginKey.getState(state)?.binding;
  if (!binding) return null;
  return resolveSuggestionRange(binding, state.doc, suggestion);
}

export function resolveSuggestionRange(
  binding: Pick<ProsemirrorBinding, "doc" | "type" | "mapping">,
  doc: Node,
  suggestion: HighlightSuggestion,
): { from: number; to: number } | null {
  try {
    const anchor = relativePositionToAbsolutePosition(
      binding.doc,
      binding.type,
      Y.createRelativePositionFromJSON(suggestion.selection.anchor),
      binding.mapping,
    );
    const head = relativePositionToAbsolutePosition(
      binding.doc,
      binding.type,
      Y.createRelativePositionFromJSON(suggestion.selection.head),
      binding.mapping,
    );
    if (anchor === null || head === null) return null;
    const from = Math.min(anchor, head);
    const to = Math.max(anchor, head);
    if (
      from < 0 ||
      to > doc.content.size ||
      from === to ||
      doc.textBetween(from, to) !== suggestion.originalText
    )
      return null;
    return { from, to };
  } catch {
    return null;
  }
}
