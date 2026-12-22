/**
 * Send a success response in the shared envelope:
 * { success: true, data, message }
 */
export function sendSuccess(res, { data = null, message = 'OK', statusCode = 200 } = {}) {
  return res.status(statusCode).json({ success: true, data, message });
}

/** Build an error envelope: { success: false, error: { code, message, details } } */
export function buildErrorBody(code, message, details = []) {
  return { success: false, error: { code, message, details } };
}

/** Who is acting and from where; passed to services for ownership checks and auditing. */
export function actorContext(req) {
  return { actor: req.user, ip: req.ip };
}
