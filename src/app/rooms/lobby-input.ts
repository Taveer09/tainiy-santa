// Same alphabet as rooms/join. Never turn a longer string into a different valid code.
export function roomCode(input: string) {
  const code = input.trim();
  return /^(?:[2-9A-HJ-NP-Za-hj-np-z]{5}|[A-Fa-f0-9]{10})$/.test(code) ? code.toUpperCase() : "";
}
