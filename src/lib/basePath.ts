/** Sub-path the app is served from ("" at the domain root, "/handrecovery" on GitHub Pages). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Prefixes a root-relative path ("/icons/x.png") with the base path. Next <Link> does this itself. */
export const withBase = (path: string) => `${BASE_PATH}${path}`;
