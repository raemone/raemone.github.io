/**
 * Plausible Analytics configuration.
 *
 * Plausible is cookieless and stores no personal data, so the site needs no
 * consent banner. Nothing here is secret: `data-domain` and the script URL are
 * public by definition, which is why the defaults live in this file rather than
 * in a secret. Both can still be overridden at build time, so a fork or a
 * self-hosted Plausible instance needs no code change:
 *
 * | Variable                   | Default                  | Purpose                              |
 * | -------------------------- | ------------------------ | ------------------------------------ |
 * | `PUBLIC_PLAUSIBLE_DOMAIN`  | `raemone.github.io`      | The site as registered in Plausible  |
 * | `PUBLIC_PLAUSIBLE_HOST`    | `https://plausible.io`   | Plausible Cloud, or your own instance |
 * | `PUBLIC_PLAUSIBLE_ENABLED` | on for `astro build`     | Force analytics on or off            |
 *
 * By default the tracker is emitted only by `astro build`, so `npm run dev`
 * never reports a pageview and local browsing stays out of the stats.
 */

/** Plausible Cloud. Point `PUBLIC_PLAUSIBLE_HOST` at your own instance instead. */
const DEFAULT_HOST = 'https://plausible.io';

/** The site this portfolio is published as, as registered in Plausible. */
const DEFAULT_DOMAIN = 'raemone.github.io';

/**
 * Manual mode is not optional, so it is added to every script name rather than
 * left to the caller. The portfolio renders with Astro's `ClientRouter`, which
 * swaps the document on navigation; an automatic tracker can both fire its own
 * pageview on re-execution and keep its `history.pushState` hook, which counts
 * the same navigation twice. In manual mode the tracker counts nothing by
 * itself and `Analytics.astro` sends exactly one pageview per `astro:page-load`.
 */
const MANUAL_EXTENSION = 'manual';

/**
 * Extensions added alongside manual mode, as Plausible's script names spell
 * them. `outbound-links` counts clicks that leave the site (LinkedIn, GitHub,
 * a talk's event page) and `file-downloads` counts résumé and `.ics` downloads
 * — both are click counts, neither identifies the reader.
 */
export const DEFAULT_EXTENSIONS: readonly string[] = ['file-downloads', 'outbound-links'];

export interface PlausibleConfig {
  /** The value for the tracker's `data-domain` attribute. */
  domain: string;
  /** Absolute URL of the tracker script. */
  src: string;
}

export interface PlausibleOptions {
  /** `import.meta.env.PROD` — true for `astro build`, false for `astro dev`. */
  prod?: unknown;
  /** `PUBLIC_PLAUSIBLE_DOMAIN`. */
  domain?: unknown;
  /** `PUBLIC_PLAUSIBLE_HOST`. */
  host?: unknown;
  /** `PUBLIC_PLAUSIBLE_ENABLED`, which overrides the `prod` default. */
  enabled?: unknown;
  /** Extensions to combine with manual mode. Defaults to {@link DEFAULT_EXTENSIONS}. */
  extensions?: readonly string[];
}

/** Trims a value that should be text, and treats anything else as absent. */
function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Reads a variable that is meant to be a boolean. Returns null when unset. */
function flag(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;

  const normalised = text(value).toLowerCase();
  if (normalised === '') return null;
  if (['true', '1', 'yes', 'on'].includes(normalised)) return true;
  if (['false', '0', 'no', 'off'].includes(normalised)) return false;

  return null;
}

/**
 * Builds the tracker's file name, e.g. `script.file-downloads.manual.outbound-links.js`.
 * Plausible serves one file per combination of extensions; the names are sorted
 * so the same set always produces the same URL, and de-duplicated so passing
 * `manual` explicitly cannot produce `script.manual.manual.js`.
 */
export function scriptFileName(extensions: readonly string[] = DEFAULT_EXTENSIONS): string {
  const names = [...new Set([MANUAL_EXTENSION, ...extensions.map((name) => text(name)).filter(Boolean)])].sort();

  return `script.${names.join('.')}.js`;
}

/**
 * Resolves the build's analytics configuration, or null when the tracker should
 * not be emitted at all — which is the case in `astro dev`, and whenever
 * `PUBLIC_PLAUSIBLE_ENABLED` is set to a false value or the domain is blank.
 */
export function resolvePlausible(options: PlausibleOptions = {}): PlausibleConfig | null {
  const override = flag(options.enabled);
  const enabled = override ?? flag(options.prod) ?? false;
  if (!enabled) return null;

  const domain = text(options.domain) || DEFAULT_DOMAIN;
  if (!domain) return null;

  // A trailing slash would otherwise double up against the script path.
  const host = (text(options.host) || DEFAULT_HOST).replace(/\/+$/, '');

  return { domain, src: `${host}/js/${scriptFileName(options.extensions)}` };
}
