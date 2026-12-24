function mb(name, fallback) {
  const value = Number(process.env[name]);
  return (Number.isFinite(value) && value > 0 ? value : fallback) * 1024 * 1024;
}

module.exports = {
  limits: {
    avatar: mb('MAX_AVATAR_MB', 3),
    document: mb('MAX_DOCUMENT_MB', 25),
    attachment: mb('MAX_ATTACHMENT_MB', 10),
    meetingFile: mb('MAX_MEETING_FILE_MB', 8)
  }
};
