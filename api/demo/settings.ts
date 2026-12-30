/** Written in the README: everyone knows it, so it only opens a database at home. */
export const KNOWN_PASSWORD = 'demo-ardi-2027';

const MIN_PASSWORD = 12;
/** "db" is the database of docker-compose.yml, which is made for development. */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'db'];

/**
 * The password of the demonstration accounts. Anywhere else than on a computer used for
 * development, someone has to choose one that is not public.
 */
export function readPassword({
  DATABASE_URL = '',
  DEMO_PASSWORD,
  NODE_ENV,
}: NodeJS.ProcessEnv): string {
  const isLocal =
    NODE_ENV !== 'production' &&
    LOCAL_HOSTS.includes(new URL(DATABASE_URL).hostname);
  const password = DEMO_PASSWORD || (isLocal ? KNOWN_PASSWORD : '');
  if (!isLocal && (password === '' || password === KNOWN_PASSWORD)) {
    throw new Error(
      'Cette base n’est pas celle d’un poste de développement : choisissez un mot de passe dans DEMO_PASSWORD.',
    );
  }
  if (password.length < MIN_PASSWORD) {
    throw new Error(
      `DEMO_PASSWORD doit avoir au moins ${MIN_PASSWORD} caractères.`,
    );
  }
  return password;
}
