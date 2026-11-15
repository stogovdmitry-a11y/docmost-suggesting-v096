import * as Y from "yjs";
import { Schema } from "@tiptap/pm/model";
import { initProseMirrorDoc } from "@tiptap/y-tiptap";
import { resolveSuggestionRange } from "./suggestion-highlight";

it("highlights the selected words and hides a stale suggestion", () => {
  const ydoc = new Y.Doc();
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  text.insert(0, "hello world");
  paragraph.insert(0, [text]);
  const fragment = ydoc.getXmlFragment("default");
  fragment.insert(0, [paragraph]);
  const schema = new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*" },
      text: {},
    },
  });
  const { doc, mapping } = initProseMirrorDoc(fragment, schema);
  const selection = {
    anchor: Y.relativePositionToJSON(
      Y.createRelativePositionFromTypeIndex(text, 6),
    ),
    head: Y.relativePositionToJSON(
      Y.createRelativePositionFromTypeIndex(text, 11),
    ),
  };
  const binding = { doc: ydoc, type: fragment, mapping };
  expect(
    resolveSuggestionRange(binding, doc, {
      id: "one",
      originalText: "world",
      selection,
    }),
  ).toEqual({ from: 7, to: 12 });
  expect(
    resolveSuggestionRange(binding, doc, {
      id: "one",
      originalText: "other",
      selection,
    }),
  ).toBeNull();
});
