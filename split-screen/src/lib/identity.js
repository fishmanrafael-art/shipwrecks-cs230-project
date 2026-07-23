// No-auth identity: whoever's browser created the decision is "host";
// whoever joins gets a participant_id stashed in localStorage for that token.
export function isHost(token) {
  return localStorage.getItem(`splitscreen_host_${token}`) === "1";
}

export function markHost(token) {
  localStorage.setItem(`splitscreen_host_${token}`, "1");
}

export function getParticipantId(token) {
  return localStorage.getItem(`splitscreen_participant_${token}`);
}

export function setParticipantId(token, participantId) {
  localStorage.setItem(`splitscreen_participant_${token}`, participantId);
}
