import type { Mail } from './mail.service.js';

type Content = {
  subject: string;
  /** Plain texts: they are escaped here. */
  paragraphs: string[];
  button: { label: string; url: string };
  footer: string;
};

/** Every e-mail has a plain text version, for the readers that show no HTML. */
export function layOut({
  subject,
  paragraphs,
  button,
  footer,
}: Content): Omit<Mail, 'to'> {
  const text = [
    ...paragraphs,
    `${button.label} :\n${button.url}`,
    footer,
    'Ardi',
  ].join('\n\n');

  const p = (content: string, style = 'margin:0 0 16px') =>
    `<p style="${style}">${escapeHtml(content)}</p>`;
  const url = escapeHtml(button.url);
  const html = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#eef2ea;color:#16211a;font:16px/1.5 Arial,sans-serif">
<div style="max-width:480px;margin:0 auto;padding:32px;background:#ffffff;border-radius:16px">
<p style="margin:0 0 24px;font-size:24px;font-weight:bold">Ardi</p>
${paragraphs.map((paragraph) => p(paragraph)).join('\n')}
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;padding:14px 24px;background:#c8f169;color:#0f1712;border-radius:12px;font-weight:bold;text-decoration:none">${escapeHtml(button.label)}</a></p>
${p(footer, 'margin:0 0 16px;font-size:14px;color:#5b675d')}
<p style="margin:0;font-size:14px;color:#5b675d">Si le bouton ne marche pas, copiez cette adresse dans votre navigateur :<br><a href="${url}" style="color:#3f6b1f;word-break:break-all">${url}</a></p>
</div>
</body>
</html>`;
  return { subject, text, html };
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => ENTITIES[character]);
