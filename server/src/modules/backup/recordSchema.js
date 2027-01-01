import mongoose from 'mongoose';

const { Binary, Decimal128, Double, Int32, Long, ObjectId } = mongoose.mongo.BSON;

/** Checks the stored type, without the conversions Mongoose would quietly apply. */
const TYPE_CHECKS = {
  ObjectId: (value) => value instanceof ObjectId,
  String: (value) => typeof value === 'string',
  Number: (value) => value instanceof Int32 || value instanceof Double || value instanceof Long,
  Boolean: (value) => typeof value === 'boolean',
  Date: (value) => value instanceof Date && !Number.isNaN(value.getTime()),
  Decimal128: (value) => value instanceof Decimal128,
  Buffer: (value) => value instanceof Binary,
  Mixed: () => true,
};

export const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

/** Options may be written as `max: 5` or `max: [5, 'message']`. */
const setting = (option) => (Array.isArray(option) ? option[0] : option);

const checkObject = (schema, value, path) =>
  isPlainObject(value) ? findProblem(schema, value, `${path}.`) : path;

function checkValue(type, value, path) {
  if (type.instance === 'Array') {
    if (!Array.isArray(value)) return path;
    for (const item of value) {
      const problem = type.schema
        ? checkObject(type.schema, item, path)
        : checkValue(type.embeddedSchemaType, item, path);
      if (problem) return problem;
    }
    return null;
  }
  if (type.schema) return checkObject(type.schema, value, path);

  const check = TYPE_CHECKS[type.instance];
  // A new kind of field must be added above, not accepted unchecked.
  if (!check) throw new Error(`Backup checks don't know the type ${type.instance} (${path})`);
  if (!check(value)) return path;

  const { enum: allowed, min, max, maxlength } = type.options;
  const isNumber = type.instance === 'Number';
  const invalid =
    (Array.isArray(allowed) && !allowed.includes(value)) ||
    (isNumber && min !== undefined && !(Number(value) >= setting(min))) ||
    (isNumber && max !== undefined && !(Number(value) <= setting(max))) ||
    (maxlength !== undefined && value.length > setting(maxlength));
  return invalid ? path : null;
}

/** Follow a path such as quizSnapshot.title. Undefined when a step is missing. */
function getValue(record, path) {
  let value = record;
  for (const step of path.split('.')) {
    if (!isPlainObject(value) || !Object.hasOwn(value, step)) return undefined;
    value = value[step];
  }
  return value;
}

/**
 * Compare a record with its Mongoose schema.
 * @returns {string | null} the first field that is wrong, or null. Never its value.
 */
export function findProblem(schema, record, prefix = '') {
  for (const [path, type] of Object.entries(schema.paths)) {
    const value = getValue(record, path);
    if (value === undefined || value === null) {
      const required = setting(type.options.required);
      if (typeof required === 'function' ? required.call(record) : required) return prefix + path;
    } else {
      const problem = checkValue(type, value, prefix + path);
      if (problem) return problem;
    }
  }
  return null;
}

const toStored = (value) => {
  if (Array.isArray(value)) return value.map(toStored);
  if (typeof value !== 'number') return value;
  return Number.isInteger(value) && Math.abs(value) < 2 ** 31
    ? new Int32(value)
    : new Double(value);
};

/** For backups from an older version: give missing fields their default. Changes `record`. */
export function fillDefaults(schema, record) {
  for (const [path, type] of Object.entries(schema.paths)) {
    const value = getValue(record, path);
    if (value === undefined) {
      const { default: initial } = type.options;
      if (initial === undefined || typeof initial === 'function') continue;
      const steps = path.split('.');
      const last = steps.pop();
      const parent = steps.length > 0 ? getValue(record, steps.join('.')) : record;
      if (isPlainObject(parent)) parent[last] = toStored(initial);
    } else if (type.schema) {
      for (const item of [value].flat()) if (isPlainObject(item)) fillDefaults(type.schema, item);
    }
  }
}
