/** One tag → its slug. The only normalisation rule, kept in exactly one
 *  place so links, static params and lookups can never drift apart. */
export function tagSlug(tag: string): string {
  return tag.trim().toLowerCase();
}

/** URL of a tag's page, from anywhere in the app. */
export function tagHref(tag: string): string {
  return `/tags/${encodeURIComponent(tagSlug(tag))}`;
}
