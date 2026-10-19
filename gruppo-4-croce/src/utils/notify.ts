import type { Core } from '@strapi/strapi';

export interface NotificationEvent {
  /** Identificativo dell'azione, ad esempio `pickup.registered`. */
  type: string;
  category: 'requests' | 'pickups' | 'beneficiaries' | 'warehouse' | 'staff';
  tone?: 'info' | 'success' | 'warning';
  title: string;
  message: string;
  /** documentId delle sedi a cui l'azione si riferisce: i loro operatori la vedranno. */
  places?: (string | null | undefined)[];
  /** `true` se l'azione riguarda anche Metro, ad esempio una richiesta di merce. */
  metro?: boolean;
  /** documentId dell'operatore che ha compiuto l'azione. */
  operator?: string | null;
}

/** Nome da mostrare per un operatore nei messaggi. */
export const operatorName = (operator: any): string =>
  [operator?.name, operator?.surname].filter(Boolean).join(' ') || operator?.username || 'Un operatore';

// Il magazzino centrale è la sede degli operatori admin-croce rossa.
const metroPlaceId = async (strapi: Core.Strapi): Promise<string | null> => {
  const admins: any[] = await strapi.documents('api::operator.operator').findMany({
    status: 'published',
    // Nell'enum i ruoli hanno una virgola finale, quindi si confronta l'inizio.
    filters: { role: { $startsWith: 'admin-croce rossa' } } as any,
    populate: { place: true },
  });
  return admins.find((admin) => admin.place)?.place.documentId ?? null;
};

/**
 * Registra un'azione nel registro delle notifiche. Il super admin le vede tutte,
 * gli altri operatori solo quelle delle proprie sedi.
 * Non lancia mai errori: una notifica mancata non deve far fallire l'azione che la genera.
 */
export async function notify(strapi: Core.Strapi, event: NotificationEvent): Promise<void> {
  try {
    const places = new Set(event.places?.filter((place): place is string => !!place));
    if (event.metro) {
      const metro = await metroPlaceId(strapi);
      if (metro) places.add(metro);
    }

    await strapi.documents('api::notification.notification').create({
      data: {
        type: event.type,
        category: event.category,
        tone: event.tone ?? 'info',
        title: event.title,
        message: event.message,
        places: [...places],
        operator: event.operator ?? null,
      },
    });
  } catch (error) {
    strapi.log.error(`Notifica "${event.type}" non registrata: ${error}`);
  }
}
