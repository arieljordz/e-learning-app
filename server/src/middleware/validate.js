/**
 * Validate request parts against Zod schemas. Parsed (and coerced) values
 * are placed on req.validated so controllers never read raw input.
 *
 * Usage: router.post('/', validate({ body: createSchema }), controller.create)
 *
 * @param {{ body?: import('zod').ZodType, params?: import('zod').ZodType, query?: import('zod').ZodType }} schemas
 */
export function validate(schemas) {
  return (req, res, next) => {
    req.validated = {};
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) {
        // Throws ZodError, which the central error handler formats as 400.
        req.validated[part] = schemas[part].parse(req[part] ?? {});
      }
    }
    next();
  };
}
