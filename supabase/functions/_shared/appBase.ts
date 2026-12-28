// Where the app lives, for links and pictures in emails. On its own (2026-12-28)
// so a screen can draw an email with the same template the server sends: this file
// loads in the browser too, where there is no Deno. ASCII only.
type DenoLike = { env: { get(name: string): string | undefined } };

export function appBase(): string {
  const deno = (globalThis as { Deno?: DenoLike }).Deno;
  return (deno?.env.get("PUBLIC_APP_URL") ?? "https://app.gogio.io").replace(/\/$/, "");
}
