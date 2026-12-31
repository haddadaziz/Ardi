import { layOut } from '../mail/layout.js';
import type { Mail } from '../mail/mail.service.js';

type MailContent = Omit<Mail, 'to'>;

export const verificationMail = (name: string, url: string): MailContent =>
  layOut({
    subject: 'Confirmez votre adresse e-mail',
    paragraphs: [
      `Bonjour ${name},`,
      'Confirmez que cette adresse est bien la vôtre. Vous pourrez ensuite rejoindre une exploitation, et retrouver votre compte si vous perdez votre mot de passe.',
    ],
    button: { label: 'Confirmer mon adresse', url },
    footer:
      'Ce lien sert une seule fois, pendant 24 heures. Si vous n’avez pas créé de compte sur Ardi, ignorez ce message.',
  });

export const passwordResetMail = (name: string, url: string): MailContent =>
  layOut({
    subject: 'Choisissez un nouveau mot de passe',
    paragraphs: [
      `Bonjour ${name},`,
      'Un nouveau mot de passe a été demandé pour votre compte Ardi.',
    ],
    button: { label: 'Choisir un mot de passe', url },
    footer:
      'Ce lien sert une seule fois, pendant une heure. Si vous n’avez rien demandé, ignorez ce message : votre mot de passe ne change pas.',
  });

/** Warns the owner of the account when the change does not come from them. */
export const passwordChangedMail = (name: string, url: string): MailContent =>
  layOut({
    subject: 'Votre mot de passe a changé',
    paragraphs: [
      `Bonjour ${name},`,
      'Le mot de passe de votre compte Ardi vient d’être changé. Vos appareils doivent se reconnecter.',
    ],
    button: { label: 'Ce n’est pas moi', url },
    footer:
      'Si ce changement vient de vous, vous n’avez rien à faire. Sinon, choisissez tout de suite un autre mot de passe avec le bouton ci-dessus.',
  });
