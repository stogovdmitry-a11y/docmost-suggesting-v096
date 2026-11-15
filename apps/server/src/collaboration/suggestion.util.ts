import * as Y from 'yjs';
import {
  initProseMirrorDoc,
  relativePositionToAbsolutePosition,
} from '@tiptap/y-tiptap';
import { getSchema } from '@tiptap/core';
import { tiptapExtensions } from './collaboration.util';

/** Replace only a single text run. Crossing blocks or marks needs explicit review. */
export function replaceSuggestedText(
  doc: Y.Doc,
  selection: { anchor: any; head: any },
  originalText: string,
  replacementText: string,
): boolean {
  const fragment = doc.getXmlFragment('default');
  const { mapping } = initProseMirrorDoc(fragment, getSchema(tiptapExtensions));
  const anchor = relativePositionToAbsolutePosition(
    doc,
    fragment,
    Y.createRelativePositionFromJSON(selection.anchor),
    mapping,
  );
  const head = relativePositionToAbsolutePosition(
    doc,
    fragment,
    Y.createRelativePositionFromJSON(selection.head),
    mapping,
  );
  if (anchor === null || head === null) return false;
  const from = Math.min(anchor, head);
  const to = Math.max(anchor, head);
  if (from === to || to - from !== originalText.length) return false;

  let pos = 0;
  let target: { text: Y.XmlText; offset: number } | null = null;
  const visit = (item: Y.XmlElement | Y.XmlText) => {
    if (item instanceof Y.XmlText) {
      if (from >= pos && to <= pos + item.length) {
        target = { text: item, offset: from - pos };
      }
      pos += item.length;
      return;
    }
    pos++;
    for (let i = 0; i < item.length; i++) visit(item.get(i) as any);
    pos++;
  };
  for (let i = 0; i < fragment.length; i++) visit(fragment.get(i) as any);
  if (!target) return false;
  const { text, offset } = target as { text: Y.XmlText; offset: number };
  const plainText = text
    .toDelta()
    .map((part) => String(part.insert))
    .join('');
  if (plainText.slice(offset, offset + originalText.length) !== originalText)
    return false;
  const delta = text.toDelta();
  let cursor = 0;
  let attributes: Record<string, any> = {};
  for (const part of delta) {
    const length = String(part.insert).length;
    if (cursor + length > offset) {
      attributes = part.attributes ?? {};
      break;
    }
    cursor += length;
  }
  text.delete(offset, originalText.length);
  if (replacementText) text.insert(offset, replacementText, attributes);
  return true;
}
