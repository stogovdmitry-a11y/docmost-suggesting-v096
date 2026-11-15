import * as Y from 'yjs';
import { replaceSuggestedText } from './suggestion.util';

function fixture() {
  const doc = new Y.Doc();
  const paragraph = new Y.XmlElement('paragraph');
  const text = new Y.XmlText();
  text.insert(0, 'hello world');
  paragraph.insert(0, [text]);
  doc.getXmlFragment('default').insert(0, [paragraph]);
  const selection = {
    anchor: Y.relativePositionToJSON(
      Y.createRelativePositionFromTypeIndex(text, 6),
    ),
    head: Y.relativePositionToJSON(
      Y.createRelativePositionFromTypeIndex(text, 11),
    ),
  };
  return { doc, text, selection };
}

describe('replaceSuggestedText', () => {
  it('applies a matching replacement', () => {
    const { doc, text, selection } = fixture();
    expect(replaceSuggestedText(doc, selection, 'world', 'team')).toBe(true);
    expect(
      text
        .toDelta()
        .map((part) => part.insert)
        .join(''),
    ).toBe('hello team');
  });

  it('leaves changed source untouched', () => {
    const { doc, text, selection } = fixture();
    text.delete(6, 5);
    text.insert(6, 'there');
    expect(replaceSuggestedText(doc, selection, 'world', 'team')).toBe(false);
    expect(
      text
        .toDelta()
        .map((part) => part.insert)
        .join(''),
    ).toBe('hello there');
  });
});
