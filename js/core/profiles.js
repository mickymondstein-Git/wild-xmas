/* =====================================================================
   Wild Xmas – Mitspielerprofile (vorab angelegt)
   ---------------------------------------------------------------------
   Die Moderation legt im Reiter 🗓 Ablauf schon vor dem Abend an, wer
   kommt – auf Wunsch mit Team und Foto. Am Handy tippen die Gäste dann
   nur ihr Profil an („Ich bin noch nicht dabei → neu anlegen“ für
   spontane Gäste).

   rooms/{id}/meta/profiles/{pid}   { name, teamId?, order }
   rooms/{id}/photos/p_{pid}        Vorab-Foto (gleiche Regeln wie Selfies)

   Ein Profil gilt als vergeben, sobald ein Spieler mit gleichem Namen
   im Raum ist. So braucht es keine neuen Datenbank-Regeln: Das Handy
   übernimmt Name, Team und Foto in den eigenen Spieler-Eintrag.
   ===================================================================== */

/** Schlüssel des Vorab-Fotos unter rooms/{id}/photos. */
export const profilePhotoKey = (pid) => `p_${pid}`;

/** Ist dieser photos-Schlüssel ein Vorab-Foto (kein Spieler-Selfie)? */
export const isProfilePhotoKey = (key) => String(key).startsWith('p_');

const norm = (n) => String(n || '').trim().toLowerCase();

/** Profile in Reihenfolge: [{ id, name, teamId, order }] */
export function profileList(state) {
  return Object.entries(state.meta?.profiles || {})
    .map(([id, p]) => ({ id, ...p }))
    .filter((p) => p.name)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'de'));
}

/** Welcher Spieler hat dieses Profil übernommen? (uid oder null) */
export function claimedBy(state, profile) {
  const n = norm(profile?.name);
  if (!n) return null;
  const hit = Object.entries(state.players || {}).find(([, p]) => norm(p.name) === n);
  return hit ? hit[0] : null;
}

/** Vorab-Foto eines Profils (data-URL) oder null. */
export const profilePhoto = (state, pid) => state.photos?.[profilePhotoKey(pid)] || null;
