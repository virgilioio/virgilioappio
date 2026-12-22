// The Gio family's member-invitation email: one structure for every product, with the product's
// own logo at the top. This file is THE SAME in all four repos (virgilioappio, gio-sales-hub,
// giodocs, gio-academy): change it in every one of them together. Only PRODUCTS differs by
// product. Logos are PNGs because Gmail doesn't show SVGs.
// Keep this file ASCII only: the deploy tool rewrites escape sequences.

export type InviteProduct = "ats" | "sales" | "docs" | "academy";

interface ProductCopy {
  name: string;
  tagline: string;
  /** Finishes "X invited you to join Y on <name>, ...". */
  about: string;
  logo: { url: string; width: number; height: number };
  steps: [string, string, string];
  cta: string;
}

const PRODUCTS: Record<InviteProduct, ProductCopy> = {
  ats: {
    name: "Gio ATS",
    tagline: "Modern recruiting",
    about: "where the team manages jobs, candidates and interviews.",
    logo: { url: "https://app.gogio.io/brand/gio-ats-logo-dark.png", width: 95, height: 30 },
    steps: [
      "Accept your invitation with the button below",
      "Set up your account and profile",
      "Start collaborating with your team",
    ],
    cta: "Accept invitation",
  },
  sales: {
    name: "Gio Sales",
    tagline: "Companies and deals",
    about: "where the team manages companies, deals and client hand-offs.",
    logo: { url: "https://sales.gogio.io/brand/gio-sales-logo.png", width: 116, height: 28 },
    steps: [
      "Accept your invitation with the button below",
      "Set up your account and profile",
      "Start collaborating with your team",
    ],
    cta: "Accept invitation",
  },
  docs: {
    name: "Gio Docs",
    tagline: "Pages, views and areas",
    about: "where the team writes and organises its pages, views and areas.",
    logo: { url: "https://app.gogio.io/brand/gio-docs-logo.png", width: 117, height: 28 },
    steps: [
      "Accept your invitation with the button below",
      "Sign in with your work email, {{recipient_email}}",
      "Start writing and organising pages",
    ],
    cta: "Accept invitation",
  },
  academy: {
    name: "Gio Academy",
    tagline: "Onboarding and training",
    about: "where Virgilio's people onboard, train and track how they do.",
    logo: { url: "https://app.gogio.io/brand/gio-academy-logo.png", width: 185, height: 28 },
    // Sign-in is Google only: there is nothing to accept, signing in lets them in.
    steps: [
      "Open Gio Academy with the button below",
      "Sign in with your Virgilio Google account, {{recipient_email}}",
      "Your onboarding plan is waiting for you",
    ],
    cta: "Open Gio Academy",
  },
};

export interface MemberInviteVars {
  product: InviteProduct;
  /** The invited address: named in the steps, and the greeting when no name is known. */
  recipient_email: string;
  recipient_name?: string | null;
  organization_name: string;
  inviter_name: string;
  inviter_title?: string | null;
  inviter_initials: string;
  inviter_color: string;
  role_label: string;
  invite_url: string;
  /** Already formatted, e.g. "Monday, December 28, 2026". */
  expiry_date: string;
  personal_message?: string | null;
  /** Replaces "X invited you to join ..." (Academy: a new hire's account is ready). */
  intro?: string | null;
}

export interface RenderedMemberInviteEmail {
  subject: string;
  preheader: string;
  html: string;
  text: string;
}

const SUPPORT_EMAIL = "support@virgilio.tech";

/** Who to greet when only the address is known: "jurre@" reads Jurre, "ana.ruiz@" Ana Ruiz. */
export function nameFromEmail(email: string): string {
  const local = (email.split("@")[0] ?? "").split("+")[0] ?? "";
  const words = local.split(/[._-]+/).filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "there";
}

function esc(input: string): string {
  return String(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const UI = "font-family:'Inter',-apple-system,'Segoe UI',Arial,sans-serif";
const DISPLAY = "font-family:'Poppins','Helvetica Neue',Arial,sans-serif";
const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

function stepRow(step: string, index: number, last: boolean): string {
  const pad = last ? "" : "padding-bottom:10px;";
  return `<tr>
                          <td width="30" valign="top" style="width:30px;${pad}"><div style="width:22px;height:22px;border-radius:9999px;background:#EDE4FF;color:#6F3FF5;${DISPLAY};font-weight:600;font-size:11.5px;line-height:22px;text-align:center;">${index + 1}</div></td>
                          <td valign="middle" style="${pad}${UI};font-size:13px;line-height:1.5;color:#1F2230;">${esc(step)}</td>
                        </tr>`;
}

export function renderMemberInviteEmail(vars: MemberInviteVars): RenderedMemberInviteEmail {
  const p = PRODUCTS[vars.product];
  const org = vars.organization_name;
  const recipient = vars.recipient_name?.trim() || nameFromEmail(vars.recipient_email);
  const inviter = vars.inviter_name?.trim() || "A teammate";
  const title = vars.inviter_title?.trim() || "Team member";
  const message = vars.personal_message?.trim() || "";
  const intro = vars.intro?.trim() || "";
  const steps = p.steps.map((s) => s.replace("{{recipient_email}}", () => vars.recipient_email));
  const url = encodeURI(vars.invite_url).replace(/&/g, "&amp;");

  const bold = (s: string) => `<strong style="color:#1F2230;font-weight:600;">${esc(s)}</strong>`;
  const subject = `You've been invited to join ${org} on ${p.name}`;
  const preheader = `Join ${org} on ${p.name}`;
  const lead = intro
    ? `Hi ${bold(recipient)}. ${esc(intro)}`
    : `Hi ${bold(recipient)}. ${bold(inviter)} invited you to join ${bold(org)} on ${p.name}, ${esc(p.about)}`;
  const note = message
    ? `<table ${TABLE} width="100%" style="margin:15px 0 0;">
                        <tr><td style="padding:12px 14px;background:#FBFAF7;border-left:3px solid #D7C5FB;border-radius:0 10px 10px 0;${UI};font-size:13px;line-height:1.55;color:#1F2230;">${esc(message).replace(/\n/g, "<br />")}</td></tr>
                      </table>`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light only" />
    <title>${esc(subject)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@500;600&display=swap" rel="stylesheet" />
    <style>
      @media only screen and (max-width: 600px) {
        .gio-card { width: 100% !important; max-width: 100% !important; border-radius: 0 !important; }
        .gio-outer { padding: 0 !important; }
        .gio-stack { display: block !important; width: 100% !important; text-align: left !important; }
        .gio-stack + .gio-stack { padding-top: 6px !important; }
        .gio-pad { padding-left: 24px !important; padding-right: 24px !important; }
        .gio-headline { font-size: 26px !important; line-height: 1.15 !important; }
      }
      a { color: #6F3FF5; }
    </style>
  </head>
  <body style="margin:0;padding:0;background:#ECEAE2;-webkit-text-size-adjust:100%;">
    <div style="display:none;font-size:1px;color:#ECEAE2;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${esc(preheader)}</div>
    <table ${TABLE} width="100%" bgcolor="#ECEAE2" style="background:#ECEAE2;">
      <tr>
        <td align="center" class="gio-outer" style="padding:40px 20px;">
          <table ${TABLE} class="gio-card" width="560" style="width:560px;max-width:560px;background:#fffcf9;border-radius:20px;box-shadow:0 12px 32px -8px rgba(13,13,9,0.08);overflow:hidden;">
            <tr>
              <td class="gio-pad" height="30" style="padding:24px 40px;height:30px;border-bottom:1px solid #F1F0EC;">
                <img src="${p.logo.url}" width="${p.logo.width}" height="${p.logo.height}" alt="${p.name}" style="display:block;width:${p.logo.width}px;height:${p.logo.height}px;border:0;outline:none;text-decoration:none;${DISPLAY};font-weight:600;font-size:18px;line-height:${p.logo.height}px;color:#0d0d09;" />
              </td>
            </tr>
            <tr>
              <td class="gio-pad" style="padding:38px 40px 34px;">
                <p style="margin:0 0 14px;${UI};font-weight:600;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#6F3FF5;">You've been invited</p>
                <h1 class="gio-headline" style="margin:0 0 16px;${DISPLAY};font-weight:600;font-size:30px;line-height:1.12;letter-spacing:-0.035em;color:#0d0d09;">Join ${esc(org)} on ${p.name}<span style="color:#D7C5FB;">.</span></h1>
                <p style="margin:0 0 26px;${UI};font-size:14.5px;line-height:1.62;color:#5A6072;">${lead}</p>
                <table ${TABLE} width="100%" style="background:#ffffff;border:1px solid #E7E8EE;border-radius:16px;box-shadow:0 4px 14px -6px rgba(13,13,9,0.06);margin:0 0 28px;">
                  <tr>
                    <td style="padding:18px;">
                      <table ${TABLE} width="100%">
                        <tr>
                          <td width="52" valign="middle" style="width:52px;padding-bottom:15px;border-bottom:1px solid #F1F0EC;"><div style="width:40px;height:40px;border-radius:9999px;background:${esc(vars.inviter_color)};color:#fffcf9;${DISPLAY};font-weight:600;font-size:14px;line-height:40px;text-align:center;">${esc(vars.inviter_initials)}</div></td>
                          <td valign="middle" style="padding-bottom:15px;border-bottom:1px solid #F1F0EC;">
                            <div style="${DISPLAY};font-weight:600;font-size:13.5px;color:#0d0d09;letter-spacing:-0.01em;line-height:1.2;">${esc(inviter)}</div>
                            <div style="${UI};font-size:11.5px;color:#6B7080;margin-top:2px;">${esc(title)} &middot; ${esc(org)}</div>
                          </td>
                          <td align="right" valign="middle" style="white-space:nowrap;padding-bottom:15px;border-bottom:1px solid #F1F0EC;"><span style="display:inline-block;background:#EDE4FF;color:#6F3FF5;${UI};font-size:10.5px;font-weight:600;padding:3px 9px;border-radius:9999px;line-height:1.4;">Role &middot; ${esc(vars.role_label)}</span></td>
                        </tr>
                      </table>
                      ${note}
                      <p style="margin:15px 0 12px;${UI};font-weight:600;font-size:10.5px;letter-spacing:0.07em;text-transform:uppercase;color:#6B7080;">What's next</p>
                      <table ${TABLE} width="100%">
                        ${steps.map((s, i) => stepRow(s, i, i === steps.length - 1)).join("\n                        ")}
                      </table>
                    </td>
                  </tr>
                </table>
                <table ${TABLE} style="margin:0 0 15px;">
                  <tr>
                    <td bgcolor="#0d0d09" style="border-radius:12px;box-shadow:0 6px 16px -6px rgba(13,13,9,0.35);"><a href="${url}" style="display:inline-block;padding:15px 26px;${DISPLAY};font-weight:600;font-size:15px;color:#fffcf9;text-decoration:none;line-height:20px;">${p.cta}&nbsp;&nbsp;&rarr;</a></td>
                  </tr>
                </table>
                <p style="margin:0 0 6px;${UI};font-size:12px;color:#6B7080;line-height:1.5;">Your invitation expires on <strong style="color:#5A6072;font-weight:600;">${esc(vars.expiry_date)}</strong>.</p>
                <p style="margin:0;${UI};font-size:12px;color:#6B7080;line-height:1.5;">If you weren't expecting it, you can safely ignore this email.</p>
              </td>
            </tr>
            <tr>
              <td class="gio-pad" bgcolor="#FBFAF7" style="padding:22px 40px 28px;background:#FBFAF7;border-top:1px solid #F1F0EC;">
                <table ${TABLE} width="100%">
                  <tr>
                    <td align="left" class="gio-stack" style="${DISPLAY};font-weight:600;font-size:13px;color:#5A6072;letter-spacing:-0.02em;">${p.name}<span style="${UI};font-weight:400;font-size:11.5px;letter-spacing:0;color:#6B7080;">&nbsp;&nbsp;&middot;&nbsp;&nbsp;${p.tagline}</span></td>
                    <td align="right" class="gio-stack" style="${UI};font-size:11.5px;color:#6B7080;">Need help? <a href="mailto:${SUPPORT_EMAIL}" style="color:#6F3FF5;text-decoration:none;font-weight:600;">${SUPPORT_EMAIL}</a></td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    `Join ${org} on ${p.name}.`,
    "",
    intro
      ? `Hi ${recipient}. ${intro}`
      : `Hi ${recipient}. ${inviter} invited you to join ${org} on ${p.name}, ${p.about}`,
    "",
    `Your role: ${vars.role_label}`,
    ...(message ? ["", `A note from ${inviter}:`, message] : []),
    "",
    "What's next:",
    ...steps.map((s, i) => `${i + 1}. ${s.replace("button", "link")}`),
    "",
    `${p.cta}:`,
    vars.invite_url,
    "",
    `Your invitation expires on ${vars.expiry_date}.`,
    "If you weren't expecting it, you can safely ignore this email.",
    "",
    `Need help? ${SUPPORT_EMAIL}`,
    "",
  ].join("\n");

  return { subject, preheader, html, text };
}
