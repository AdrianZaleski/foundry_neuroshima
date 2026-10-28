export function gmOnlyMessageData(privateRoll) {
  if (!privateRoll) return {};
  const recipients = foundry.documents.ChatMessage.getWhisperRecipients("GM");
  return { whisper: recipients.map(user => user.id) };
}
