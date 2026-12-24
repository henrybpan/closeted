/**
 * Everything that can go wrong with an import. The messages are fixed text, so nothing about the link,
 * the shop's reply or our network can leak through them.
 */
export const PROBLEMS = /** @type {const} */ ({
  method: [405, 'Use POST.'],
  origin: [403, 'Imports only work from Pegrail itself.'],
  content_type: [415, 'Send JSON.'],
  request: [400, 'That request could not be read.'],
  link: [400, 'That is not a public product link.'],
  rate_limited: [429, 'Too many imports. Wait a little and try again.'],
  busy: [503, 'The importer is busy. Try again in a moment.'],
  blocked: [422, 'That shop does not allow its pages to be read.'],
  not_found: [422, 'That page no longer exists.'],
  no_product: [422, 'No product was found on that page.'],
  unsupported: [422, 'That link is not a web page.'],
  too_big: [422, 'That page is too large to read.'],
  unreachable: [502, 'That page could not be reached.'],
  timeout: [504, 'That shop took too long to answer.'],
  internal: [500, 'Something went wrong while importing.'],
});

/** @typedef {keyof typeof PROBLEMS} ProblemCode */

export class ImportError extends Error {
  /** @param {ProblemCode} code */
  constructor(code) {
    super(PROBLEMS[code][1]);
    this.name = 'ImportError';
    this.code = code;
  }
}
