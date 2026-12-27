import os from "node:os";
import { getNodeRecord, setNodeRecord } from "./db.js";
import { classifyPluggedState, estimateUpsMetrics } from "./hardware-actuator.js";

export function downsampleSeries(rows, maxPoints = 96) {
  if (!Array.isArray(rows) || rows.length <= maxPoints) return rows;
  const step = rows.length / maxPoints;
  const out = [];
  for (let i = 0; i < maxPoints; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.min(rows.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    const slice = rows.slice(start, end);
    const last = slice[slice.length - 1];
    const avg = (getter) => {
      const nums = slice
        .map(getter)
        .filter((v) => typeof v === "number" && Number.isFinite(v));
      if (nums.length === 0) return null;
      return nums.reduce((a, b) => a + b, 0) / nums.length;
    };
    const loadAvg = avg((r) => r.loadAvg1m);
    const memAvg = avg((r) => r.memUsedPct);
    const batAvg = avg((r) => r.batteryPct);
    const tempAvg = avg((r) => r.batteryTempC);
    out.push({
      ts: last.ts,
      loadAvg1m: loadAvg !== null ? Number(loadAvg.toFixed(2)) : 0,
      memUsedPct: memAvg !== null ? Math.round(memAvg) : 0,
      batteryPct: batAvg !== null ? Math.round(batAvg) : null,
      batteryTempC: tempAvg !== null ? Number(tempAvg.toFixed(1)) : null,
    });
  }
  return out;
}

export function createTelemetryBroker({
  db,
  getBatteryStatus,
  getActuatorState,
  getDeskStatus,
  maxSseClients = 50,
  maxSsePerIp = 4,
  disableHistorySampler = false,
  appRelease = "phone-cloud@1.0.0",
}) {
  const memTotalGb = Number((os.totalmem() / 1024 ** 3).toFixed(2));
  const sseClients = new Set();
  const sseClientIps = new Map();
  const sseClientPops = new Map();
  const sseCountByIp = new Map();
  const recentLoadRing = [];
  const pendingSamples = [];
  const requestTimestamps = [];
  let historyCache = { "24h": null, "7d": null };

  let latestTelemetry = null;
  let latestTelemetryAt = 0;
  let latestBatteryRaw = null;
  let telemetryPollInFlight = null;
  let telemetryTimer = null;
  let sampleTimer = null;
  let flushTimer = null;

  let lastKnownPlugged = null;
  let powerMode = "ac";
  let upsEstimateHours = null;

  const storedPeak = getNodeRecord(db, "peak_surge", {
    peakRpm: 0,
    peakStreams: 0,
    peakAt: null,
  });
  let peakSurge = {
    peakRpm: Number(storedPeak?.peakRpm || 0),
    peakStreams: Number(storedPeak?.peakStreams || 0),
    peakAt: storedPeak?.peakAt || null,
  };
  let lastPeakPersistAt = 0;

  function recordRequestHit() {
    const now = Date.now();
    requestTimestamps.push(now);
    const cutoff = now - 60_000;
    while (requestTimestamps.length > 0 && requestTimestamps[0] < cutoff) {
      requestTimestamps.shift();
    }
    const currentRpm = requestTimestamps.length;
    const streamsNow = sseClients.size;
    if (currentRpm > peakSurge.peakRpm || streamsNow > peakSurge.peakStreams) {
      peakSurge = {
        peakRpm: Math.max(peakSurge.peakRpm, currentRpm),
        peakStreams: Math.max(peakSurge.peakStreams, streamsNow),
        peakAt: new Date(now).toISOString(),
      };
      if (now - lastPeakPersistAt >= 10_000) {
        lastPeakPersistAt = now;
        setNodeRecord(db, "peak_surge", peakSurge);
      }
    }
  }

  function getCurrentRpm() {
    const cutoff = Date.now() - 60_000;
    while (requestTimestamps.length > 0 && requestTimestamps[0] < cutoff) {
      requestTimestamps.shift();
    }
    return requestTimestamps.length;
  }

  function getPeakSurge() {
    return { ...peakSurge };
  }

  function getActivePops() {
    const counts = new Map();
    for (const pop of sseClientPops.values()) {
      counts.set(pop, (counts.get(pop) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([pop, count]) => ({ pop, count }));
  }

  function stopTelemetryPoller() {
    if (telemetryTimer !== null) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }
  }

  function removeSseClient(res) {
    if (!sseClients.delete(res)) return;
    const ip = sseClientIps.get(res);
    sseClientIps.delete(res);
    sseClientPops.delete(res);
    if (ip !== undefined) {
      const nextCount = (sseCountByIp.get(ip) || 1) - 1;
      if (nextCount <= 0) {
        sseCountByIp.delete(ip);
      } else {
        sseCountByIp.set(ip, nextCount);
      }
    }
    if (sseClients.size === 0) {
      stopTelemetryPoller();
    }
  }

  function broadcastSseEvent(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        removeSseClient(client);
      }
    }
  }

  function writeTelemetryFrame(payload) {
    const frame = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(frame);
      } catch {
        removeSseClient(client);
      }
    }
  }

  function buildTelemetrySnapshot(battery) {
    const totalPings = db
      .prepare("SELECT COUNT(*) AS count FROM pings")
      .get().count;
    const loadAvg1m = Number(os.loadavg()[0].toFixed(2));
    const actuator = getActuatorState();
    const deskStatus = getDeskStatus?.() ?? undefined;
    return {
      device: "Xiaomi Mi 9T (Snapdragon 730)",
      uptimeSec: Math.floor(os.uptime()),
      loadAvg1m,
      memUsedPct: Math.round(
        ((os.totalmem() - os.freemem()) / os.totalmem()) * 100,
      ),
      memTotalGb,
      batteryPct: battery.percentage,
      batteryTempC: battery.temperature,
      batteryStatus: battery.status,
      batteryHealth: battery.health ?? null,
      batteryPlugged: battery.plugged ?? null,
      totalPings,
      cooldownRemainingSec: actuator.cooldownRemainingSec,
      cameraBusy: actuator.cameraBusy,
      cameraPhase: actuator.cameraPhase,
      activeStreams: sseClients.size,
      maxStreams: maxSseClients,
      activePops: getActivePops(),
      activePingPop: actuator.activePingPop,
      recentLoadHistory: [...recentLoadRing],
      deskStatus,
      powerMode,
      upsEstimateHours,
      currentRpm: getCurrentRpm(),
      peakRpm: peakSurge.peakRpm,
      peakStreams: peakSurge.peakStreams,
      peakAt: peakSurge.peakAt,
    };
  }

  function checkPowerTransition(battery) {
    const nextPlugged = classifyPluggedState(battery);
    if (nextPlugged === null) return;
    if (lastKnownPlugged === null) {
      lastKnownPlugged = nextPlugged;
      if (nextPlugged === "unplugged") {
        const metrics = estimateUpsMetrics(battery);
        powerMode = "ups";
        upsEstimateHours = metrics.estHours;
      }
      return;
    }
    if (lastKnownPlugged === nextPlugged) {
      if (nextPlugged === "unplugged") {
        upsEstimateHours = estimateUpsMetrics(battery).estHours;
      }
      return;
    }

    lastKnownPlugged = nextPlugged;
    const at = new Date().toISOString();
    if (nextPlugged === "unplugged") {
      const metrics = estimateUpsMetrics(battery);
      powerMode = "ups";
      upsEstimateHours = metrics.estHours;
      try {
        db.prepare(
          "INSERT INTO boot_events (os_uptime_sec, release, kind) VALUES (?, ?, ?)",
        ).run(Math.floor(os.uptime()), appRelease, "power_failover");
      } catch {
        // Non-fatal
      }
      historyCache = { "24h": null, "7d": null };
      broadcastSseEvent("power_transition", {
        mode: "ups",
        batteryPct: metrics.batteryPct,
        powerDrawMw: metrics.powerDrawMw,
        estHours: metrics.estHours,
        at,
      });
    } else {
      powerMode = "ac";
      upsEstimateHours = null;
      try {
        db.prepare(
          "INSERT INTO boot_events (os_uptime_sec, release, kind) VALUES (?, ?, ?)",
        ).run(Math.floor(os.uptime()), appRelease, "power_restored");
      } catch {
        // Non-fatal
      }
      historyCache = { "24h": null, "7d": null };
      broadcastSseEvent("power_transition", {
        mode: "ac",
        batteryPct:
          typeof battery?.percentage === "number" ? battery.percentage : null,
        powerDrawMw: null,
        estHours: null,
        at,
      });
    }
  }

  function pollAndBroadcastTelemetry({ forceBattery = true } = {}) {
    if (!forceBattery && latestTelemetry) {
      const snapshot = buildTelemetrySnapshot({
        percentage: latestTelemetry.batteryPct,
        temperature: latestTelemetry.batteryTempC,
        status: latestTelemetry.batteryStatus,
        health: latestTelemetry.batteryHealth ?? null,
        plugged: latestTelemetry.batteryPlugged ?? null,
      });
      latestTelemetry = snapshot;
      latestTelemetryAt = Date.now();
      if (sseClients.size > 0) {
        writeTelemetryFrame(snapshot);
      }
      return Promise.resolve(snapshot);
    }

    if (telemetryPollInFlight) return telemetryPollInFlight;

    telemetryPollInFlight = (async () => {
      try {
        const battery = await getBatteryStatus();
        latestBatteryRaw = battery;
        checkPowerTransition(battery);
        const loadNow = Number(os.loadavg()[0].toFixed(2));
        recentLoadRing.push(loadNow);
        if (recentLoadRing.length > 24) {
          recentLoadRing.shift();
        }
        const snapshot = buildTelemetrySnapshot(battery);
        latestTelemetry = snapshot;
        latestTelemetryAt = Date.now();
        if (sseClients.size > 0) {
          writeTelemetryFrame(snapshot);
        }
        return snapshot;
      } finally {
        telemetryPollInFlight = null;
      }
    })();

    return telemetryPollInFlight;
  }

  function startTelemetryPoller() {
    if (telemetryTimer !== null || sseClients.size === 0) return;
    telemetryTimer = setInterval(() => {
      void pollAndBroadcastTelemetry({ forceBattery: true });
    }, 2500);
    telemetryTimer.unref?.();
  }

  function flushTelemetrySamples() {
    if (pendingSamples.length === 0) return 0;
    const batch = pendingSamples.splice(0, pendingSamples.length);
    try {
      db.exec("BEGIN");
      const stmt = db.prepare(
        `INSERT OR REPLACE INTO telemetry_samples (ts, load_1m, mem_pct, bat_pct, bat_temp_c)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const s of batch) {
        stmt.run(s.ts, s.loadAvg1m, s.memUsedPct, s.batteryPct, s.batteryTempC);
      }
      db.exec("COMMIT");
      historyCache = { "24h": null, "7d": null };
      return batch.length;
    } catch (err) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Ignore rollback failure
      }
      console.error("Failed flushing telemetry samples:", err.message);
      return 0;
    }
  }

  function recordTelemetrySample(snapshot) {
    if (!snapshot) return;
    const tsMinute = Math.floor(Date.now() / 60000) * 60000;
    const existingLast = pendingSamples[pendingSamples.length - 1];
    const entry = {
      ts: tsMinute,
      loadAvg1m: snapshot.loadAvg1m,
      memUsedPct: snapshot.memUsedPct,
      batteryPct: snapshot.batteryPct,
      batteryTempC: snapshot.batteryTempC,
    };
    if (existingLast && existingLast.ts === tsMinute) {
      pendingSamples[pendingSamples.length - 1] = entry;
    } else {
      pendingSamples.push(entry);
      if (pendingSamples.length > 60) {
        pendingSamples.shift();
      }
    }
  }

  function getHistoryPayload(windowKey) {
    const cached = historyCache[windowKey];
    if (cached && Date.now() - cached.at < 60_000) {
      return cached.payload;
    }
    const spanMs =
      windowKey === "7d" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const cutoffTs = Date.now() - spanMs;
    const dbRows = db
      .prepare(
        `SELECT ts, load_1m AS loadAvg1m, mem_pct AS memUsedPct, bat_pct AS batteryPct, bat_temp_c AS batteryTempC
         FROM telemetry_samples
         WHERE ts >= ?
         ORDER BY ts ASC`,
      )
      .all(cutoffTs);

    const combined = [...dbRows];
    for (const pending of pendingSamples) {
      if (pending.ts >= cutoffTs) {
        const last = combined[combined.length - 1];
        if (last && last.ts === pending.ts) {
          combined[combined.length - 1] = pending;
        } else {
          combined.push(pending);
        }
      }
    }

    const bootEvents = db
      .prepare(
        `SELECT id, started_at AS startedAt, os_uptime_sec AS osUptimeSec, release, kind
         FROM boot_events
         ORDER BY id DESC
         LIMIT 12`,
      )
      .all();

    const pingTimestamps = db
      .prepare(
        `SELECT created_at AS createdAt
         FROM pings
         WHERE created_at >= datetime('now', ?)
         ORDER BY id DESC
         LIMIT 40`,
      )
      .all(windowKey === "7d" ? "-7 days" : "-24 hours")
      .map((row) => row.createdAt);

    const payload = {
      window: windowKey,
      samples: downsampleSeries(combined, 96),
      bootEvents,
      pingTimestamps,
    };
    historyCache[windowKey] = { at: Date.now(), payload };
    return payload;
  }

  if (!disableHistorySampler) {
    sampleTimer = setInterval(() => {
      if (latestTelemetry && Date.now() - latestTelemetryAt < 90_000) {
        recordTelemetrySample(latestTelemetry);
      } else {
        void pollAndBroadcastTelemetry({ forceBattery: true }).then((snap) => {
          recordTelemetrySample(snap);
        });
      }
    }, 60 * 1000);
    sampleTimer.unref?.();

    flushTimer = setInterval(() => {
      flushTelemetrySamples();
    }, 5 * 60 * 1000);
    flushTimer.unref?.();
  }

  return {
    sseClients,
    sseClientIps,
    sseClientPops,
    sseCountByIp,
    maxSseClients,
    maxSsePerIp,
    getLatestTelemetry: () => latestTelemetry,
    getLatestTelemetryAt: () => latestTelemetryAt,
    getLatestBatteryRaw: () => latestBatteryRaw,
    getActivePops,
    getPeakSurge,
    getCurrentRpm,
    recordRequestHit,
    removeSseClient,
    broadcastSseEvent,
    buildTelemetrySnapshot,
    pollAndBroadcastTelemetry,
    startTelemetryPoller,
    stopTelemetryPoller,
    flushTelemetrySamples,
    recordTelemetrySample,
    getHistoryPayload,
    close: () => {
      stopTelemetryPoller();
      if (sampleTimer !== null) {
        clearInterval(sampleTimer);
        sampleTimer = null;
      }
      if (flushTimer !== null) {
        clearInterval(flushTimer);
        flushTimer = null;
      }
      flushTelemetrySamples();
      setNodeRecord(db, "peak_surge", peakSurge);
    },
  };
}
