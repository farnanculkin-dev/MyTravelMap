// Unsubmitted trip drafts are local to the signed-in user and atlas on this browser.
export type TripDraft = {
  title: string; startDate: string; endDate: string; description: string;
  visibility: 'atlas' | 'private'; participantIds: string[]; countryIds: string[];
  countryToAdd: string; guestName: string; coverData: string | null;
}
export function tripDraftKey(userId: string, atlasId: string, tripId?: string) {
  return ['journekin:v1:trip-draft', userId, atlasId, tripId || 'new'].map(encodeURIComponent).join(':')
}
export function emptyTripDraft(personId = ''): TripDraft {
  return { title: '', startDate: '', endDate: '', description: '', visibility: 'atlas', participantIds: personId ? [personId] : [], countryIds: [], countryToAdd: '', guestName: '', coverData: null }
}
export function readTripDraft(key: string): TripDraft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (!d || typeof d !== 'object') return null
    for (const field of ['title','startDate','endDate','description','countryToAdd','guestName']) if (typeof d[field] !== 'string') return null
    if (d.visibility !== 'atlas' && d.visibility !== 'private') return null
    for (const field of ['participantIds','countryIds']) if (!Array.isArray(d[field]) || !d[field].every((v: unknown) => typeof v === 'string')) return null
    if (d.coverData !== null && (typeof d.coverData !== 'string' || !d.coverData.startsWith('data:image/'))) return null
    return d as TripDraft
  } catch { return null }
}
export function writeTripDraft(key: string, draft: TripDraft): 'saved' | 'text-only' | 'unavailable' {
  try { localStorage.setItem(key, JSON.stringify(draft)); return 'saved' }
  catch {
    // A large cover must never prevent recovery of the entered trip details.
    try { localStorage.setItem(key, JSON.stringify({ ...draft, coverData: null })); return 'text-only' }
    catch { return 'unavailable' }
  }
}
export function clearTripDraft(key: string): boolean {
  try { localStorage.removeItem(key); return true } catch { return false }
}
