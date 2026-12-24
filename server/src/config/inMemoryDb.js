import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

let inMemoryActive = false;

const collections = {
  users: [],
  matches: [],
  balls: [],
  predictions: [],
  chatmessages: [],
};

export function setInMemoryMode(enabled) {
  inMemoryActive = Boolean(enabled);
}

export function isInMemoryMode() {
  return inMemoryActive;
}

function generateObjectId() {
  return crypto.randomBytes(12).toString('hex');
}

function normalizeId(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object' && typeof value.toString === 'function') {
    return value.toString();
  }
  return String(value);
}

function cloneValue(value) {
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (Array.isArray(value)) {
    return value.map(cloneValue);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = cloneValue(v);
    }
    return out;
  }
  return value;
}

function matchesFilter(doc, filter = {}) {
  for (const [key, expected] of Object.entries(filter)) {
    const actual = doc[key];

    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      if ('$in' in expected && Array.isArray(expected.$in)) {
        const expectedStrings = expected.$in.map((v) => normalizeId(v));
        if (!expectedStrings.includes(normalizeId(actual))) {
          return false;
        }
        continue;
      }
      if ('$gt' in expected) {
        if (!(actual > expected.$gt)) {
          return false;
        }
        continue;
      }
      if ('$gte' in expected) {
        if (!(actual >= expected.$gte)) {
          return false;
        }
        continue;
      }
      if ('$lt' in expected) {
        if (!(actual < expected.$lt)) {
          return false;
        }
        continue;
      }
      if ('$lte' in expected) {
        if (!(actual <= expected.$lte)) {
          return false;
        }
        continue;
      }
    }

    if (key === '_id' || key === 'userId') {
      if (normalizeId(actual) !== normalizeId(expected)) {
        return false;
      }
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

function applySort(docs, sortSpec) {
  if (!sortSpec || typeof sortSpec !== 'object') {
    return docs;
  }
  const entries = Object.entries(sortSpec);
  return [...docs].sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = a[field] instanceof Date ? a[field].getTime() : a[field];
      const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
      if (av === bv) continue;
      if (av === undefined || av === null) return dir >= 0 ? -1 : 1;
      if (bv === undefined || bv === null) return dir >= 0 ? 1 : -1;
      const cmp = av < bv ? -1 : 1;
      return dir >= 0 ? cmp : -cmp;
    }
    return 0;
  });
}

function applySelect(rawDoc, selectSpec, hiddenFields = []) {
  const result = cloneValue(rawDoc);

  if (!selectSpec || typeof selectSpec !== 'string') {
    for (const field of hiddenFields) {
      delete result[field];
    }
    return result;
  }

  const tokens = selectSpec.trim().split(/\s+/).filter(Boolean);
  const inclusions = tokens.filter((t) => !t.startsWith('-') && !t.startsWith('+'));
  const exclusions = tokens.filter((t) => t.startsWith('-')).map((t) => t.slice(1));
  const forcedInclusions = new Set(tokens.filter((t) => t.startsWith('+')).map((t) => t.slice(1)));

  if (inclusions.length > 0) {
    const projected = {};
    if (!exclusions.includes('_id') && result._id !== undefined) {
      projected._id = result._id;
    }
    for (const field of inclusions) {
      if (field in result) {
        projected[field] = result[field];
      }
    }
    for (const field of forcedInclusions) {
      if (field in result) {
        projected[field] = result[field];
      }
    }
    return projected;
  }

  for (const field of hiddenFields) {
    if (!forcedInclusions.has(field)) {
      delete result[field];
    }
  }
  for (const field of exclusions) {
    delete result[field];
  }
  return result;
}

function duplicateError(fields) {
  const err = new Error(`E11000 duplicate key error on [${fields.join(', ')}]`);
  err.code = 11000;
  return err;
}

function checkUniqueIndexes(store, candidate, uniqueIndexes, ignoreId = null) {
  for (const fields of uniqueIndexes) {
    const conflict = store.find((existing) => {
      if (ignoreId && normalizeId(existing._id) === normalizeId(ignoreId)) {
        return false;
      }
      return fields.every((field) => {
        const a = field === 'userId' || field === '_id' ? normalizeId(existing[field]) : existing[field];
        const b = field === 'userId' || field === '_id' ? normalizeId(candidate[field]) : candidate[field];
        return a === b;
      });
    });
    if (conflict) {
      throw duplicateError(fields);
    }
  }
}

function wrapDoc(store, record, { hiddenFields = [], uniqueIndexes = [], includeIdInJson = false, onBeforeSave = null }) {
  const doc = { ...cloneValue(record) };

  Object.defineProperty(doc, 'toJSON', {
    enumerable: false,
    value() {
      const ret = cloneValue(record);
      if (includeIdInJson && ret._id !== undefined) {
        ret.id = normalizeId(ret._id);
      }
      delete ret._id;
      delete ret.__v;
      for (const field of hiddenFields) {
        delete ret[field];
      }
      return ret;
    },
  });

  Object.defineProperty(doc, 'save', {
    enumerable: false,
    async value() {
      const updated = { ...record, ...doc };
      delete updated.toJSON;
      delete updated.save;
      if (onBeforeSave) {
        onBeforeSave(updated);
      }
      checkUniqueIndexes(store, updated, uniqueIndexes, record._id);
      updated.updatedAt = new Date();
      Object.assign(record, cloneValue(updated));
      Object.assign(doc, cloneValue(record));
      return doc;
    },
  });

  return doc;
}

function applyUpdateOperators(target, update = {}) {
  if (update.$set && typeof update.$set === 'object') {
    for (const [k, v] of Object.entries(update.$set)) {
      target[k] = cloneValue(v);
    }
  }
  if (update.$inc && typeof update.$inc === 'object') {
    for (const [k, v] of Object.entries(update.$inc)) {
      target[k] = (Number(target[k]) || 0) + Number(v);
    }
  }
  for (const [k, v] of Object.entries(update)) {
    if (!k.startsWith('$')) {
      target[k] = cloneValue(v);
    }
  }
  target.updatedAt = new Date();
}

function createQueryChain(executor) {
  const state = {
    sortSpec: null,
    selectSpec: null,
    limitCount: null,
    leanMode: false,
  };

  const query = {
    sort(spec) {
      state.sortSpec = spec;
      return query;
    },
    select(spec) {
      state.selectSpec = spec;
      return query;
    },
    limit(count) {
      state.limitCount = Number.isFinite(Number(count)) && Number(count) >= 0 ? Number(count) : null;
      return query;
    },
    lean() {
      state.leanMode = true;
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve()
        .then(() => executor(state))
        .then(onFulfilled, onRejected);
    },
    catch(onRejected) {
      return query.then(undefined, onRejected);
    },
  };

  return query;
}

function runLeaderboardAggregation(pipeline = []) {
  const matchStage = pipeline.find((s) => s.$match)?.$match || {};
  const rows = collections.predictions.filter((p) => matchesFilter(p, matchStage));

  const grouped = new Map();
  for (const row of rows) {
    const uid = normalizeId(row.userId);
    if (!grouped.has(uid)) {
      grouped.set(uid, {
        userId: uid,
        points: 0,
        predictions: 0,
        correct: 0,
      });
    }
    const entry = grouped.get(uid);
    const pts = Number(row.pointsAwarded) || 0;
    entry.points += pts;
    entry.predictions += 1;
    if (pts === 10) {
      entry.correct += 1;
    }
  }

  const results = Array.from(grouped.values()).map((entry) => {
    const user = collections.users.find((u) => normalizeId(u._id) === entry.userId);
    return {
      userId: entry.userId,
      name: user?.name || 'Fan',
      points: entry.points,
      correct: entry.correct,
      predictions: entry.predictions,
    };
  });

  results.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.correct !== a.correct) return b.correct - a.correct;
    if (b.predictions !== a.predictions) return b.predictions - a.predictions;
    return a.name.localeCompare(b.name);
  });

  return results;
}

function createInMemoryModel(collectionName, options = {}) {
  const {
    defaults = () => ({}),
    hiddenFields = [],
    uniqueIndexes = [],
    includeIdInJson = false,
    onBeforeSave = null,
  } = options;

  const store = collections[collectionName];

  return {
    find(filter = {}) {
      return createQueryChain(({ sortSpec, selectSpec, limitCount, leanMode }) => {
        let docs = store.filter((doc) => matchesFilter(doc, filter));
        if (sortSpec) docs = applySort(docs, sortSpec);
        if (limitCount !== null && limitCount !== undefined) {
          docs = docs.slice(0, limitCount);
        }
        return docs.map((record) => {
          const projected = applySelect(record, selectSpec, hiddenFields);
          if (leanMode) return projected;
          return wrapDoc(store, record, { hiddenFields, uniqueIndexes, includeIdInJson, onBeforeSave });
        });
      });
    },

    findOne(filter = {}) {
      return createQueryChain(({ sortSpec, selectSpec, leanMode }) => {
        let docs = store.filter((doc) => matchesFilter(doc, filter));
        if (sortSpec) docs = applySort(docs, sortSpec);
        const record = docs[0];
        if (!record) return null;
        if (leanMode) {
          return applySelect(record, selectSpec, hiddenFields);
        }
        const doc = wrapDoc(store, record, { hiddenFields, uniqueIndexes, includeIdInJson, onBeforeSave });
        if (selectSpec && selectSpec.includes('+passwordHash') && record.passwordHash !== undefined) {
          doc.passwordHash = record.passwordHash;
        }
        return doc;
      });
    },

    findById(id) {
      return this.findOne({ _id: id });
    },

    async exists(filter = {}) {
      const found = store.find((doc) => matchesFilter(doc, filter));
      return found ? { _id: found._id } : null;
    },

    async create(input) {
      const now = new Date();
      const record = {
        _id: generateObjectId(),
        ...defaults(),
        ...cloneValue(input),
        createdAt: input?.createdAt ? new Date(input.createdAt) : now,
        updatedAt: now,
      };
      if (record.userId !== undefined) {
        record.userId = normalizeId(record.userId);
      }
      if (typeof record.email === 'string') {
        record.email = record.email.trim().toLowerCase();
      }
      if (onBeforeSave) {
        onBeforeSave(record);
      }
      checkUniqueIndexes(store, record, uniqueIndexes);
      store.push(record);
      return wrapDoc(store, record, { hiddenFields, uniqueIndexes, includeIdInJson, onBeforeSave });
    },

    async findOneAndUpdate(filter, update, opts = {}) {
      const record = store.find((doc) => matchesFilter(doc, filter));
      if (!record) return null;
      const before = cloneValue(record);
      applyUpdateOperators(record, update);
      if (onBeforeSave) {
        onBeforeSave(record);
      }
      checkUniqueIndexes(store, record, uniqueIndexes, record._id);
      const returnAfter = opts.returnDocument === 'after' || opts.new === true;
      return wrapDoc(store, returnAfter ? record : before, {
        hiddenFields,
        uniqueIndexes,
        includeIdInJson,
        onBeforeSave,
      });
    },

    async updateOne(filter, update) {
      const record = store.find((doc) => matchesFilter(doc, filter));
      if (!record) return { matchedCount: 0, modifiedCount: 0 };
      applyUpdateOperators(record, update);
      return { matchedCount: 1, modifiedCount: 1 };
    },

    async updateMany(filter, update) {
      let modifiedCount = 0;
      for (const record of store) {
        if (matchesFilter(record, filter)) {
          applyUpdateOperators(record, update);
          modifiedCount += 1;
        }
      }
      return { matchedCount: modifiedCount, modifiedCount };
    },

    async deleteMany(filter = {}) {
      let deletedCount = 0;
      for (let i = store.length - 1; i >= 0; i -= 1) {
        if (matchesFilter(store[i], filter)) {
          store.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },

    async aggregate(pipeline = []) {
      if (collectionName === 'predictions') {
        return runLeaderboardAggregation(pipeline);
      }
      return [];
    },
  };
}

/**
 * Returns a Proxy that delegates to the real Mongoose model when connected to MongoDB,
 * or to the in-memory store when running in AI Studio offline fallback mode.
 */
export function createHybridModel(mongooseModel, collectionName, options = {}) {
  const memoryModel = createInMemoryModel(collectionName, options);

  return new Proxy(mongooseModel, {
    get(target, prop, receiver) {
      if (isInMemoryMode() && prop in memoryModel) {
        return memoryModel[prop];
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export async function seedInMemoryDefaults() {
  const usersStore = collections.users;
  const adminEmail = 'admin@krikbuzz.live';
  const fanEmail = 'fan@krikbuzz.live';

  if (!usersStore.some((u) => u.email === adminEmail)) {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@1234';
    usersStore.push({
      _id: generateObjectId(),
      name: 'Demo Admin',
      email: adminEmail,
      passwordHash: await bcrypt.hash(adminPassword, 10),
      role: 'admin',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  if (!usersStore.some((u) => u.email === fanEmail)) {
    const fanPassword = process.env.SEED_FAN_PASSWORD || 'Fan@1234';
    usersStore.push({
      _id: generateObjectId(),
      name: 'Demo Fan',
      email: fanEmail,
      passwordHash: await bcrypt.hash(fanPassword, 10),
      role: 'fan',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  if (!collections.matches.some((m) => m.matchId === 'demo')) {
    collections.matches.push({
      _id: generateObjectId(),
      matchId: 'demo',
      title: 'IND vs AUS — Live T5 Demo',
      teamA: 'IND',
      teamB: 'AUS',
      teams: ['IND', 'AUS'],
      status: 'live',
      currentInnings: 1,
      currentOver: 1,
      lastSeq: 0,
      loopCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  console.log('[db] In-memory store seeded with demo match ("demo") and demo accounts');
}
