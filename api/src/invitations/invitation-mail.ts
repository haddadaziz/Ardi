import { layOut } from '../mail/layout.js';
import type { Mail } from '../mail/mail.service.js';

/** The names come from the manager: layOut() escapes them. */
export const invitationMail = (
  names: { inviter: string; farm: string },
  hasAccount: boolean,
  url: string,
): Omit<Mail, 'to'> =>
  layOut({
    subject: 'Une exploitation vous invite sur Ardi',
    paragraphs: [
      'Bonjour,',
      `${names.inviter} vous invite à rejoindre l’équipe de « ${names.farm} » sur Ardi, pour suivre ensemble les parcelles, les animaux et les travaux.`,
      hasAccount
        ? 'Connectez-vous avec cette adresse, puis acceptez l’invitation.'
        : 'Créez votre compte avec cette adresse, puis acceptez l’invitation.',
    ],
    button: {
      label: hasAccount ? 'Voir l’invitation' : 'Créer mon compte',
      url,
    },
    footer:
      'Cette invitation dure 14 jours. Si vous ne connaissez pas cette personne, ignorez ce message.',
  });
