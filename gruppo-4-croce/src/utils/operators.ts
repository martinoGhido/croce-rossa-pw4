import type { Core } from '@strapi/strapi';
import type { Role } from './permissions';

const UID = 'api::operator.operator';
const MIN_PASSWORD_LENGTH = 4;

export interface NewOperator {
  username: string;
  email: string;
  password: string;
  name: string;
  surname: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Ripulisce i dati di un nuovo account; la password resta com'è. */
export function readOperator(input: any): NewOperator {
  return {
    username: text(input?.username),
    email: text(input?.email).toLowerCase(),
    password: typeof input?.password === 'string' ? input.password : '',
    name: text(input?.name),
    surname: text(input?.surname),
  };
}

/** Restituisce il motivo per cui l'account non si può creare, o `null` se è valido. */
async function identityProblem(
  strapi: Core.Strapi,
  operator: NewOperator,
  excludeDocumentId?: string,
): Promise<string | null> {
  if (!operator.name || !operator.surname) return 'Nome e cognome sono obbligatori';
  if (!/^[a-z0-9._-]{3,}$/i.test(operator.username)) {
    return 'Il nome utente deve avere almeno 3 caratteri, senza spazi';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(operator.email)) return 'L\'indirizzo email non è valido';

  // Si accede con nome utente o email: entrambi devono essere unici, bozze comprese.
  const taken = await strapi.db.query(UID).findMany({
    where: { $or: [{ username: operator.username }, { email: operator.email }] },
  });
  if (taken.some((item) => item.documentId !== excludeDocumentId && item.email === operator.email)) {
    return 'Esiste già un account con questa email';
  }
  if (taken.some((item) => item.documentId !== excludeDocumentId && item.username === operator.username)) {
    return 'Esiste già un account con questo nome utente';
  }
  return null;
}

export async function operatorProblem(strapi: Core.Strapi, operator: NewOperator): Promise<string | null> {
  const identityError = await identityProblem(strapi, operator);
  if (identityError) return identityError;
  if (operator.password.length < MIN_PASSWORD_LENGTH) {
    return `La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`;
  }
  if (new TextEncoder().encode(operator.password).length > 72) return 'La password non può superare 72 byte';
  return null;
}

export async function operatorUpdateProblem(
  strapi: Core.Strapi,
  operator: NewOperator,
  documentId: string,
): Promise<string | null> {
  const identityError = await identityProblem(strapi, operator, documentId);
  if (identityError) return identityError;
  if (operator.password && operator.password.length < MIN_PASSWORD_LENGTH) {
    return `La password deve avere almeno ${MIN_PASSWORD_LENGTH} caratteri`;
  }
  if (operator.password && new TextEncoder().encode(operator.password).length > 72) {
    return 'La password non può superare 72 byte';
  }
  return null;
}

/** Crea l'account già attivo. La password viene cifrata da Strapi al salvataggio. */
export async function createOperator(
  strapi: Core.Strapi,
  operator: NewOperator,
  role: Role,
  place: string,
): Promise<any> {
  // Nell'enum i ruoli hanno una virgola finale: si usa il valore così com'è definito.
  const roles: string[] = (strapi.contentType(UID).attributes as any).role.enum;
  return strapi.documents(UID).create({
    data: { ...operator, role: roles.find((value) => value.replace(/,+$/, '') === role), place } as any,
    status: 'published',
  });
}
