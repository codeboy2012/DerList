export type InviteState = {
  status: 'idle' | 'success' | 'error';
  message?: string;
  fieldErrors?: { identifier?: string[] };
};
