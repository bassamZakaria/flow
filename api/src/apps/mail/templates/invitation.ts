export interface InvitationEmailVars {
  workspaceName: string;
  inviterName: string;
  role: string;
  acceptUrl: string;
}

export function buildInvitationEmail(vars: InvitationEmailVars): {
  subject: string;
  html: string;
  text: string;
} {
  const subject = `${vars.inviterName} invited you to ${vars.workspaceName} on Flow`;
  const roleLabel = vars.role.charAt(0) + vars.role.slice(1).toLowerCase();
  const html = `
<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:480px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px;margin:0 0 16px">You're invited to ${escapeHtml(vars.workspaceName)}</h1>
  <p style="color:#555;line-height:1.5">
    <strong>${escapeHtml(vars.inviterName)}</strong> invited you to join
    <strong>${escapeHtml(vars.workspaceName)}</strong> on Flow as
    <strong>${escapeHtml(roleLabel)}</strong>.
  </p>
  <p style="margin:24px 0">
    <a href="${escapeHtml(vars.acceptUrl)}"
       style="background:#2563eb;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block">
      Accept invitation
    </a>
  </p>
  <p style="color:#888;font-size:12px">
    This invitation expires in 7 days. If you weren't expecting it, you can safely ignore this email.
  </p>
</div>`.trim();
  const text = `${vars.inviterName} invited you to ${vars.workspaceName} on Flow as ${roleLabel}.

Accept: ${vars.acceptUrl}

This invitation expires in 7 days.`;
  return { subject, html, text };
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!),
  );
}
