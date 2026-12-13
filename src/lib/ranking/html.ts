// Escaping HTML template for the leaderboard markup built as strings
// (./leaderboard-html.ts, ./cards-html.ts). Every interpolated value is escaped
// unless it is itself the result of html``: the browser inserts this markup
// with innerHTML, and publisher data is never trusted as HTML.

/** Markup that is already safe; everything else interpolated into html`` is escaped. */
export class Html {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

export type Part = Html | string | number | boolean | null | undefined | Part[];

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

function part(value: Part): string {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(part).join('');
  if (value === null || value === undefined || value === false || value === true) return '';
  return escapeHtml(String(value));
}

export function html(strings: TemplateStringsArray, ...values: Part[]): Html {
  return new Html(strings.reduce((out, s, i) => out + part(values[i - 1]) + s));
}

/** An attribute, left out when its value is undefined. */
export function attr(name: string, value: string | number | undefined): Html {
  return new Html(value === undefined ? '' : ` ${name}="${escapeHtml(String(value))}"`);
}
