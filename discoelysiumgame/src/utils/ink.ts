// Helpers for the ink story's tags.
export interface PropertyTag {
  property: string;
  val: string;
}

// Parse a tag of the form "PROPERTY: value", e.g. "IMAGE: source path".
// A tag without a colon still comes back, as the template always did: indexOf
// gives -1, never null, so the whole tag lands in val and property is ''.
export function splitPropertyTag(tag: string): PropertyTag {
  const i = tag.indexOf(':');
  return {
    property: tag.substr(0, i).trim(),
    val: tag.substr(i + 1).trim(),
  };
}
