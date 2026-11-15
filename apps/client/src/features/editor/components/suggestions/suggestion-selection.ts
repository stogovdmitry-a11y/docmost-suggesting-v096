import { atom } from "jotai";
import type { Editor } from "@tiptap/react";
import { getRelativeSelection, ySyncPluginKey } from "@tiptap/y-tiptap";

export type SuggestionDraft = {
  originalText: string;
  selection: { anchor: object; head: object };
};

export const suggestionDraftAtom = atom(null as SuggestionDraft | null);

export function captureSuggestionSelection(
  editor: Editor,
): SuggestionDraft | null {
  const { from, to } = editor.state.selection;
  if (from === to) return null;
  let textRuns = 0;
  editor.state.doc.nodesBetween(from, to, (node) => {
    if (node.isText) textRuns++;
  });
  if (textRuns !== 1) return null;
  const binding = ySyncPluginKey.getState(editor.view.state)?.binding;
  if (!binding) return null;
  const selection = getRelativeSelection(binding, editor.view.state);
  return {
    originalText: editor.state.doc.textBetween(from, to),
    selection: { anchor: selection.anchor, head: selection.head },
  };
}
