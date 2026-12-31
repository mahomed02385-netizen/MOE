import type { CalendarEventSummary, GmailMessageSummary } from '../types';

export class WorkspaceAuthExpiredError extends Error {
  constructor() {
    super('Google Workspace session expired. Please sign in again.');
    this.name = 'WorkspaceAuthExpiredError';
  }
}

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const binary = atob(normalized + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function extractBodyFromPayload(payload: any): string {
  if (!payload) return '';
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    const plain = payload.parts.find((p: any) => p.mimeType === 'text/plain' && p.body?.data);
    if (plain) return decodeBase64Url(plain.body.data);
    const html = payload.parts.find((p: any) => p.mimeType === 'text/html' && p.body?.data);
    if (html) {
      return decodeBase64Url(html.body.data).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    for (const part of payload.parts) {
      const nested = extractBodyFromPayload(part);
      if (nested) return nested;
    }
  }
  return '';
}

function getHeader(headers: Array<{ name: string; value: string }> = [], name: string): string {
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

export async function fetchGmailMessages(accessToken: string, query = '', maxResults = 15): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams({ maxResults: String(maxResults) });
  if (query.trim()) params.set('q', query.trim());

  const listRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (listRes.status === 401) throw new WorkspaceAuthExpiredError();
  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail fetch failed (${listRes.status}): ${errText.slice(0, 140)}`);
  }

  const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const ids = listData.messages ?? [];
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.slice(0, maxResults).map(async (item) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (msgRes.status === 401) throw new WorkspaceAuthExpiredError();
      if (!msgRes.ok) return null;
      const msg = await msgRes.json();
      const headers = msg.payload?.headers ?? [];
      return {
        id: msg.id,
        threadId: msg.threadId,
        from: getHeader(headers, 'From') || 'Unknown Sender',
        to: getHeader(headers, 'To'),
        subject: getHeader(headers, 'Subject') || '(No Subject)',
        date: getHeader(headers, 'Date'),
        snippet: msg.snippet || '',
        body: extractBodyFromPayload(msg.payload) || msg.snippet || '',
        unread: Array.isArray(msg.labelIds) && msg.labelIds.includes('UNREAD'),
      } as GmailMessageSummary;
    })
  );

  return details.filter((m): m is GmailMessageSummary => m !== null);
}

export async function sendGmailMessage(
  accessToken: string,
  payload: { to: string; subject: string; body: string; threadId?: string }
): Promise<void> {
  const mimeLines = [
    `To: ${payload.to}`,
    `Subject: ${payload.subject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    payload.body,
  ];
  const rawMessage = mimeLines.join('\r\n');
  const bytes = new TextEncoder().encode(rawMessage);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encoded,
      ...(payload.threadId ? { threadId: payload.threadId } : {}),
    }),
  });

  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send email (${res.status}): ${errText.slice(0, 140)}`);
  }
}

export async function fetchCalendarEvents(accessToken: string, maxResults = 20): Promise<CalendarEventSummary[]> {
  const nowIso = new Date().toISOString();
  const params = new URLSearchParams({
    timeMin: nowIso,
    maxResults: String(maxResults),
    singleEvents: 'true',
    orderBy: 'startTime',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar fetch failed (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { items?: any[] };
  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Untitled Event)',
    description: ev.description || '',
    location: ev.location || '',
    start: ev.start?.dateTime || ev.start?.date || '',
    end: ev.end?.dateTime || ev.end?.date || '',
    htmlLink: ev.htmlLink,
  }));
}

export async function createCalendarEvent(
  accessToken: string,
  event: { summary: string; description?: string; location?: string; startIso: string; endIso: string }
): Promise<CalendarEventSummary> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description || undefined,
      location: event.location || undefined,
      start: { dateTime: event.startIso },
      end: { dateTime: event.endIso },
    }),
  });

  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create calendar event (${res.status}): ${errText.slice(0, 140)}`);
  }

  const created = await res.json();
  return {
    id: created.id,
    summary: created.summary,
    description: created.description || '',
    location: created.location || '',
    start: created.start?.dateTime || created.start?.date || '',
    end: created.end?.dateTime || created.end?.date || '',
    htmlLink: created.htmlLink,
  };
}

export async function deleteCalendarEvent(accessToken: string, eventId: string): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (!res.ok && res.status !== 204) {
    throw new Error(`Failed to delete calendar event (${res.status})`);
  }
}

export interface ImportedPhoneContact {
  name: string;
  company: string;
  whatsappPhone: string;
  email: string;
  notes: string;
  googleResourceName?: string;
  googleEtag?: string;
}

function splitFullName(fullName: string): { givenName: string; familyName?: string } {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { givenName: parts[0] || 'Contact' };
  return {
    givenName: parts[0],
    familyName: parts.slice(1).join(' '),
  };
}

export async function fetchGoogleContacts(
  accessToken: string,
  pageSize = 200
): Promise<ImportedPhoneContact[]> {
  const params = new URLSearchParams({
    personFields: 'names,phoneNumbers,emailAddresses,organizations,biographies',
    pageSize: String(Math.min(Math.max(pageSize, 1), 1000)),
    sortOrder: 'FIRST_NAME_ASCENDING',
  });

  const res = await fetch(
    `https://people.googleapis.com/v1/people/me/connections?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (res.status === 403) {
    throw new Error(
      'Google Contacts permission not yet granted for this session. Sign out and sign in with Google once to approve Contacts access.'
    );
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Contacts sync failed (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { connections?: any[] };
  const contacts: ImportedPhoneContact[] = [];

  for (const person of data.connections ?? []) {
    const name = person.names?.[0]?.displayName?.trim() || '';
    const phones: Array<{ value?: string; type?: string }> = person.phoneNumbers ?? [];
    const mobilePhone =
      phones.find((p) => /mobile|cell|iphone|whatsapp/i.test(p.type || ''))?.value ||
      phones[0]?.value ||
      '';
    const email = person.emailAddresses?.[0]?.value?.trim() || '';
    const org = person.organizations?.[0];
    const company = [org?.name, org?.title].filter(Boolean).join(' · ').trim();
    const notes = person.biographies?.[0]?.value?.trim() || '';

    if (!name && !mobilePhone && !email) continue;
    contacts.push({
      name: name || mobilePhone || email,
      company,
      whatsappPhone: mobilePhone.trim(),
      email,
      notes: notes ? notes.slice(0, 300) : 'Synced from Google Contacts',
      googleResourceName: person.resourceName || undefined,
      googleEtag: person.etag || undefined,
    });
  }

  return contacts;
}

export async function createGoogleContact(
  accessToken: string,
  input: {
    name: string;
    company?: string;
    whatsappPhone?: string;
    email?: string;
    notes?: string;
  }
): Promise<{ resourceName: string; etag?: string }> {
  const { givenName, familyName } = splitFullName(input.name);
  const body: Record<string, unknown> = {
    names: [{ givenName, ...(familyName ? { familyName } : {}) }],
  };
  if (input.whatsappPhone?.trim()) {
    body.phoneNumbers = [{ value: input.whatsappPhone.trim(), type: 'mobile' }];
  }
  if (input.email?.trim()) {
    body.emailAddresses = [{ value: input.email.trim(), type: 'work' }];
  }
  if (input.company?.trim()) {
    body.organizations = [{ name: input.company.trim() }];
  }
  if (input.notes?.trim()) {
    body.biographies = [{ value: input.notes.trim(), contentType: 'TEXT_PLAIN' }];
  }

  const res = await fetch(
    'https://people.googleapis.com/v1/people:createContact?personFields=names,phoneNumbers,emailAddresses,organizations,biographies',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (res.status === 403) {
    throw new Error(
      'Google Contacts editing permission is not granted yet. Please sign out and sign in with Google once to approve Contacts read & write.'
    );
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Google Contact (${res.status}): ${errText.slice(0, 140)}`);
  }

  const created = await res.json();
  return {
    resourceName: created.resourceName || '',
    etag: created.etag || undefined,
  };
}

export async function findGoogleContact(
  accessToken: string,
  query: string
): Promise<{ resourceName: string; etag?: string } | null> {
  const clean = (query || '').trim();
  if (!clean) return null;
  const params = new URLSearchParams({
    query: clean,
    readMask: 'names,phoneNumbers,emailAddresses,organizations,biographies',
    pageSize: '5',
  });
  const res = await fetch(
    `https://people.googleapis.com/v1/people:searchContacts?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) throw new WorkspaceAuthExpiredError();
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: Array<{ person?: any }> };
  const person = data.results?.[0]?.person;
  if (!person?.resourceName) return null;
  return {
    resourceName: person.resourceName,
    etag: person.etag || undefined,
  };
}

export async function updateGoogleContact(
  accessToken: string,
  resourceName: string,
  patch: {
    name?: string;
    company?: string;
    whatsappPhone?: string;
    email?: string;
    notes?: string;
  }
): Promise<{ resourceName: string; etag?: string }> {
  const fields = 'names,phoneNumbers,emailAddresses,organizations,biographies';
  // Fetch the latest person record first so we have a fresh etag and preserve untouched fields
  const getRes = await fetch(
    `https://people.googleapis.com/v1/${resourceName}?personFields=${fields}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (getRes.status === 401) throw new WorkspaceAuthExpiredError();
  if (getRes.status === 403) {
    throw new Error(
      'Google Contacts editing permission is not granted yet. Please sign out and sign in with Google once to approve Contacts read & write.'
    );
  }
  if (!getRes.ok) {
    const errText = await getRes.text();
    throw new Error(`Could not load Google Contact for update (${getRes.status}): ${errText.slice(0, 140)}`);
  }

  const existing = await getRes.json();
  const payload: Record<string, unknown> = {
    etag: existing.etag,
  };
  const updateFields: string[] = [];

  if (patch.name !== undefined && patch.name.trim()) {
    const { givenName, familyName } = splitFullName(patch.name);
    payload.names = [{ givenName, ...(familyName ? { familyName } : {}) }];
    updateFields.push('names');
  }
  if (patch.whatsappPhone !== undefined) {
    const cleanPhone = patch.whatsappPhone.trim();
    const otherPhones = Array.isArray(existing.phoneNumbers) ? existing.phoneNumbers.slice(1) : [];
    payload.phoneNumbers = cleanPhone
      ? [{ value: cleanPhone, type: 'mobile' }, ...otherPhones]
      : otherPhones;
    updateFields.push('phoneNumbers');
  }
  if (patch.email !== undefined) {
    const cleanEmail = patch.email.trim();
    const otherEmails = Array.isArray(existing.emailAddresses) ? existing.emailAddresses.slice(1) : [];
    payload.emailAddresses = cleanEmail
      ? [{ value: cleanEmail, type: 'work' }, ...otherEmails]
      : otherEmails;
    updateFields.push('emailAddresses');
  }
  if (patch.company !== undefined) {
    const cleanCompany = patch.company.trim();
    payload.organizations = cleanCompany ? [{ name: cleanCompany }] : [];
    updateFields.push('organizations');
  }
  if (patch.notes !== undefined) {
    const cleanNotes = patch.notes.trim();
    payload.biographies = cleanNotes ? [{ value: cleanNotes, contentType: 'TEXT_PLAIN' }] : [];
    updateFields.push('biographies');
  }

  if (updateFields.length === 0) {
    return { resourceName: existing.resourceName || resourceName, etag: existing.etag };
  }

  const patchRes = await fetch(
    `https://people.googleapis.com/v1/${resourceName}:updateContact?updatePersonFields=${updateFields.join(',')}&personFields=${fields}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );

  if (patchRes.status === 401) throw new WorkspaceAuthExpiredError();
  if (patchRes.status === 403) {
    throw new Error(
      'Google Contacts editing permission is not granted yet. Please sign out and sign in with Google once to approve Contacts read & write.'
    );
  }
  if (!patchRes.ok) {
    const errText = await patchRes.text();
    throw new Error(`Failed to update Google Contact (${patchRes.status}): ${errText.slice(0, 140)}`);
  }

  const updated = await patchRes.json();
  return {
    resourceName: updated.resourceName || resourceName,
    etag: updated.etag || undefined,
  };
}


