const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");

const source = (p) => fs.readFileSync(path.join(root, "src/js", p), "utf8");

function extract(sourceText, start, end) {
  const a = sourceText.indexOf(start);
  const b = sourceText.indexOf(end, a + start.length);

  assert.ok(a >= 0, "Missing source boundary: " + start);
  assert.ok(b > a, "Missing source boundary: " + end);

  return sourceText.slice(a, b);
}

function makeWorkspace(count = 13) {
  const months = {};

  for (let i = 0; i < count; i++) {
    const date = new Date(2026, 11 + i, 1);

    const key =
      date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");

    months[key] = {
      habits: [],
      notes: {},
    };
  }

  return {
    version: 1,
    months,
  };
}

function harness() {
  const writes = [];
  const storage = new Map();
  let failPersistence = false;
  const c = vm.createContext({
    writes,

    localStorage: {
      setItem(key, value) {
        if (failPersistence) {
          throw Error("quota");
        }

        storage.set(key, value);
      },

      getItem(key) {
        return storage.get(key) ?? null;
      },
    },

    mockQueueLive: async (raw, key, cryptoKey, meta) => {
      writes.push({
        raw,
        key,
        cryptoKey,
        meta,
      });

      if (failPersistence) {
        return false;
      }

      return true;
    },
    Date,
    JSON,
    Object,
    Math,
    Set,
    Array,
  });

  const run = (code) => vm.runInContext(code, c);

  const stateSource = source("core/state-and-habit-metrics.js");

  const calendarSource = source("ui/calendar-and-commands.js");

  c.initialWorkspace = makeWorkspace(25);

  run(`
        let data = initialWorkspace;

        const keys = Object.keys(data.months);

        const months = keys.map(
            k => new Date(k + '-01T12:00:00')
        );

        let current = 24;
        let selectedDate = keys[current] + '-15';
        let reviewDate = keys[current] + '-20';

        const validTasks = () => true;
        const validExpansion = () => true;

        let liveMode = true;

const KEY = 'habit-grid-v1';

const liveKeyName = 'habit-grid-unified-v2';

let liveCryptoKey = 'original-key';

let liveMeta = {
    marker: 'original-metadata'
};

const queueLive = mockQueueLive;
    `);

  run(extract(stateSource, "function validExtras(", "function calendarKeys("));

  run(extract(stateSource, "function calendarKeys(", "function validUnsafe("));

  const validationStart = stateSource.indexOf("function validUnsafe(");

  const startupBoundary = /\btry\s*\{\s*(?:let|const)\s+saved\s*=/;

  const validationSource = stateSource.slice(validationStart);

  const startupMatch = startupBoundary.exec(validationSource);

  assert.ok(validationStart >= 0, "Missing validation function");

  assert.ok(startupMatch, "Missing workspace initialization boundary");

  run(validationSource.slice(0, startupMatch.index));

  run(
    extract(
      calendarSource,
      "function prepareCalendarSelection(",
      "function normalizeCalendar(",
    ),
  );

  function capture() {
    return JSON.parse(
      run(`
            JSON.stringify({
                data,
                keys,
                months,
                current,
                selectedDate,
                reviewDate
            })
        `),
    );
  }

  function prepare(workspace) {
    c.incomingRaw = JSON.stringify(workspace);

    return run(`
            prepareWorkspaceReplacement(incomingRaw)
        `);
  }

  function commit(prepared) {
    c.preparedWorkspace = prepared;

    run(`
            commitWorkspaceReplacement(
                preparedWorkspace
            )
        `);
  }

  return {
    c,
    run,
    capture,
    prepare,
    commit,

    writes,
    storage,

    setFailPersistence(value) {
      failPersistence = value;
    },
  };
}

test("workspace preparation leaves active state unchanged", () => {
  const h = harness();

  const previous = h.capture();

  const prepared = h.prepare(makeWorkspace(13));

  assert.deepEqual(h.capture(), previous);

  assert.equal(prepared.keys.length, 13);
  assert.equal(prepared.months.length, 13);
});

test("invalid workspace version rejected without mutation", () => {
  const h = harness();

  const previous = h.capture();

  const incoming = makeWorkspace();

  incoming.version = 999;

  assert.throws(() => h.prepare(incoming), /Invalid replacement workspace/);

  assert.deepEqual(h.capture(), previous);
});

test("invalid calendar range rejected without mutation", () => {
  const h = harness();

  const previous = h.capture();

  assert.throws(
    () => h.prepare(makeWorkspace(12)),
    /Invalid replacement workspace/,
  );

  assert.deepEqual(h.capture(), previous);
});

test("malformed replacement JSON rejected without mutation", () => {
  const h = harness();

  const previous = h.capture();

  assert.throws(() => {
    h.run(`
            prepareWorkspaceReplacement(
                'not valid JSON'
            )
        `);
  });

  assert.deepEqual(h.capture(), previous);
});

test("null workspace rejected without mutation", () => {
  const h = harness();

  const previous = h.capture();

  assert.throws(() => h.prepare(null), /Invalid replacement workspace/);

  assert.deepEqual(h.capture(), previous);
});

test("replacement preparation normalizes shorter calendar selection", () => {
  const h = harness();

  const previous = h.capture();

  const prepared = h.prepare(makeWorkspace(13));

  assert.equal(prepared.current, 12);

  assert.equal(prepared.selectedDate, "2027-12-01");

  assert.equal(prepared.reviewDate, "2027-12-01");

  assert.deepEqual(h.capture(), previous);
});

test("workspace commitment activates prepared calendar and data", () => {
  const h = harness();

  const incoming = makeWorkspace(13);

  incoming.months["2026-12"].notes.wins = "Synthetic replacement data";

  const prepared = h.prepare(incoming);

  h.commit(prepared);

  const result = h.capture();

  assert.deepEqual(result.data, incoming);

  assert.equal(result.keys.length, 13);
  assert.equal(result.months.length, 13);
  assert.equal(result.current, 12);

  assert.equal(result.selectedDate, "2027-12-01");

  assert.equal(result.reviewDate, "2027-12-01");
});

test("workspace commitment preserves calendar array references", () => {
  const h = harness();

  const originalKeys = h.run("keys");
  const originalMonths = h.run("months");

  const prepared = h.prepare(makeWorkspace(13));

  h.commit(prepared);

  assert.equal(h.run("keys"), originalKeys);

  assert.equal(h.run("months"), originalMonths);

  assert.equal(originalKeys.length, 13);
  assert.equal(originalMonths.length, 13);
});

// TXT-009: Persistence does not commit active state
test("replacement persistence leaves active state unchanged", async () => {
    const h = harness();
    const previous = h.capture();

    h.c.prepared = h.prepare(makeWorkspace(13));

    assert.equal(
        await h.run("persistWorkspaceReplacement(prepared)"),
        true
    );

    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].raw, h.c.prepared.raw);
    assert.deepEqual(h.capture(), previous);
});


// TXT-010: Failed persistence preserves original state
test("failed replacement persistence leaves original state intact", async () => {
    const h = harness();
    const previous = h.capture();

    h.c.prepared = h.prepare(makeWorkspace(13));

    h.setFailPersistence(true);

    await assert.rejects(
        h.run("persistWorkspaceReplacement(prepared)"),
        /Replacement workspace persistence failed/
    );

    assert.deepEqual(h.capture(), previous);
    assert.equal(h.run("liveCryptoKey"), "original-key");
});


// TXT-011: Staged encryption credentials
test("replacement persistence supports staged encryption credentials", async () => {
    const h = harness();

    h.c.prepared = h.prepare(makeWorkspace(13));

    await h.run(`
        persistWorkspaceReplacement(
            prepared,
            'incoming-key',
            {
                marker: 'incoming-metadata'
            }
        )
    `);

    assert.equal(h.writes[0].cryptoKey, "incoming-key");
    assert.equal(h.writes[0].meta.marker, "incoming-metadata");

    assert.equal(h.run("liveCryptoKey"), "original-key");
    assert.equal(h.run("liveMeta.marker"), "original-metadata");
});


// TXT-012: Persistence followed by commitment
test("successful persistence permits prepared workspace commitment", async () => {
    const h = harness();
    const incoming = makeWorkspace(13);

    incoming.months["2026-12"].notes.wins =
        "Transactional replacement";

    const prepared = h.prepare(incoming);

    h.c.prepared = prepared;

    const saved = await h.run(
        "persistWorkspaceReplacement(prepared)"
    );

    assert.equal(saved, true);

    h.commit(prepared);

    const result = h.capture();

    assert.deepEqual(result.data, incoming);
    assert.equal(result.keys.length, 13);
    assert.equal(result.current, 12);
    assert.equal(h.writes.length, 1);
});
