export interface Operator {
  documentId: string;
  username: string;
  email: string;
  name: string | null;
  surname: string | null;
  role: string | null;
  place: { documentId: string; name: string } | null;
}
