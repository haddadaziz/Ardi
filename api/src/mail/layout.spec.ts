import { layOut } from './layout.js';

describe('layOut', () => {
  const mail = layOut({
    subject: 'Bienvenue',
    paragraphs: ['Bonjour <img src=x onerror="alert(1)"> & co,'],
    button: { label: 'Ouvrir', url: 'https://ardi.ma/page?a=1&b=2' },
    footer: 'À bientôt.',
  });

  it('escapes the names that people choose', () => {
    expect(mail.html).toContain('Bonjour &lt;img src=x onerror=&quot;');
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('href="https://ardi.ma/page?a=1&amp;b=2"');
  });

  it('has the same content without HTML', () => {
    expect(mail.text).toContain('& co,');
    expect(mail.text).toContain('https://ardi.ma/page?a=1&b=2');
    expect(mail.text).toContain('À bientôt.');
  });
});
