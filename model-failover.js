// Automatic model failover for OpenCode V2.
// Primary mechanism: session "retry" hook -> switch session model (committed to DB) + force short retry.
// Safety net: session.execution.failed event -> switch to a non-cooldown model + resume via synthetic message.
// Config file: ~/.config/opencode/model-failover.json (editable live, watched by mtime).

import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const CONFIG_HOME = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config")
const STATE_HOME = process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state")
const CONFIG_PATH = path.join(CONFIG_HOME, "opencode", "model-failover.json")
const STATUS_PATH = path.join(STATE_HOME, "opencode", "model-failover-status.json")

const DEFAULT_CHAIN = [
  { providerID: "opencode", id: "big-pickle" },
  { providerID: "opencode", id: "nemotron-3.5-lightning-free" },
  { providerID: "opencode", id: "deepseek-v4.1-flash-free" },
  { providerID: "opencode", id: "muse-ember-1.1-free", variant: "minimal" },
  { providerID: "opencode", id: "hy4-flash-free", variant: "none" },
  { providerID: "opencode", id: "mimo-v2.6-flash-free" },
  { providerID: "opencode", id: "flint-v1.1-free" },
  { providerID: "opencode", id: "iceman-free" },
  { providerID: "nvidia", id: "qwen/qwen4-35b-a3b", variant: "none" },
  { providerID: "nvidia", id: "nvidia/nemotron-3.5-lightning-30b-a3b", variant: "none" },
  { providerID: "nvidia", id: "thinkingmachines/inkling-2-mini", variant: "low" },
]

const DEFAULTS = {
  enabled: true,
  chain: DEFAULT_CHAIN,
  onRateLimit: true,
  onQuota: true,
  onOverload: true,
  onTimeout: false,
  retryDelayMs: 1200,
  rateLimitCooldownMs: 120000,
  quotaCooldownMs: 900000,
  overloadCooldownMs: 60000,
  providerQuotaCooldownMs: 1200000,
  sessionFailedTtlMs: 600000,
  maxResumesPerWindow: 8,
  resumeWindowMs: 300000,
}

const QUOTA_TYPES = new Set([
  "provider.quota",
  "provider.free-limit",
  "provider.budget-limit",
  "provider.model-budget-limit",
  "provider.go-limit",
  "provider.go-active",
  "provider.chatgpt-limit",
  "provider.chatgpt-workspace-limit",
])

const PROVIDER_WIDE_QUOTA_TYPES = new Set(["provider.free-limit", "provider.budget-limit"])

const EXCLUDED_TYPES = new Set([
  "aborted",
  "permission.rejected",
  "provider.content-filter",
  "provider.no-route",
  "compaction.failed",
])

function modelKey(ref) {
  if (!ref || !ref.providerID || !ref.id) return ""
  return `${ref.providerID}/${ref.id}`
}

function formatModel(ref) {
  if (!ref) return "?"
  const variant = ref.variant && ref.variant !== "default" ? `#${ref.variant}` : ""
  return `${ref.providerID}/${ref.id}${variant}`
}

function parseChainEntry(entry) {
  if (typeof entry === "string") {
    const s = entry.trim()
    const slash = s.indexOf("/")
    if (slash <= 0 || slash === s.length - 1) return null
    const providerID = s.slice(0, slash).trim()
    const rest = s.slice(slash + 1).trim()
    const hash = rest.indexOf("#")
    const id = (hash >= 0 ? rest.slice(0, hash) : rest).trim()
    const variant = hash >= 0 ? rest.slice(hash + 1).trim() || undefined : undefined
    return providerID && id ? { providerID, id, ...(variant ? { variant } : {}) } : null
  }
  if (entry && typeof entry === "object" && entry.providerID && entry.id) {
    const ref = { providerID: String(entry.providerID), id: String(entry.id) }
    if (entry.variant) ref.variant = String(entry.variant)
    return ref
  }
  return null
}

function chainEntries(cfg) {
  const raw = Array.isArray(cfg.chain) ? cfg.chain : []
  const out = []
  const seen = new Set()
  for (const item of raw) {
    const parsed = parseChainEntry(item)
    if (!parsed) continue
    const k = modelKey(parsed)
    if (seen.has(k)) continue
    seen.add(k)
    out.push(parsed)
  }
  return out
}

const CONTINUE_TEXT =
  "The previous model attempt failed due to a provider limit, rate limit, or server error, and OpenCode switched to a fallback model automatically. " +
  "Continue the current task from where it stopped. Do not repeat tool calls that already succeeded or redo completed work. " +
  "Reply to the user in the language they were using."

export default {
  id: "local.model-failover",
  async setup(ctx) {
    let stopped = false
    const registrations = []
    const ac = new AbortController()
    const timers = new Set()

    const later = (fn, ms) => {
      const t = setTimeout(() => {
        timers.delete(t)
        if (!stopped) fn()
      }, ms)
      if (typeof t.unref === "function") t.unref()
      timers.add(t)
      return t
    }

    // In-memory state (persisted best-effort to ctx.storage and mirrored to a JSON file for the skill/CLI)
    const modelCooldowns = new Map() // modelKey -> { until, kind }
    const providerCooldowns = new Map() // providerID -> { until, kind }
    const sessionFailures = new Map() // sessionID -> Map<modelKey, timestamp>
    const sessionResumeTimes = new Map() // sessionID -> timestamp[] of automatic resumes
    const terminalInFlight = new Set()
    const recentSwitches = []
    let modelsCache = { at: 0, map: new Map(), raw: [] }

    let configCache = { mtime: -1, cfg: DEFAULTS }

    function loadConfig() {
      try {
        const st = fs.statSync(CONFIG_PATH)
        if (configCache.mtime === st.mtimeMs) return configCache.cfg
        const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"))
        const merged = { ...DEFAULTS, ...(parsed && typeof parsed === "object" ? parsed : {}) }
        if (!Array.isArray(merged.chain)) merged.chain = DEFAULT_CHAIN
        configCache = { mtime: st.mtimeMs, cfg: merged }
        return merged
      } catch {
        return configCache.cfg || DEFAULTS
      }
    }

    function saveConfig(next) {
      const merged = { ...DEFAULTS, ...next }
      fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
      const tmp = `${CONFIG_PATH}.tmp.${process.pid}`
      fs.writeFileSync(tmp, JSON.stringify(merged, null, 2) + "\n", "utf8")
      fs.renameSync(tmp, CONFIG_PATH)
      configCache = { mtime: fs.statSync(CONFIG_PATH).mtimeMs, cfg: merged }
      persistState()
      return merged
    }

    function activeCooldowns() {
      const now = Date.now()
      const mc = []
      for (const [k, v] of modelCooldowns) {
        if (!v || v.until <= now) modelCooldowns.delete(k)
        else mc.push({ model: k, until: v.until, remainingMs: v.until - now, kind: v.kind })
      }
      const pc = []
      for (const [p, v] of providerCooldowns) {
        if (!v || v.until <= now) providerCooldowns.delete(p)
        else pc.push({ providerID: p, until: v.until, remainingMs: v.until - now, kind: v.kind })
      }
      return { modelCooldowns: mc, providerCooldowns: pc }
    }

    function persistState() {
      const { modelCooldowns: mc, providerCooldowns: pc } = activeCooldowns()
      const payload = {
        version: 1,
        savedAt: Date.now(),
        modelCooldowns: mc.map((x) => [x.model, { until: x.until, kind: x.kind }]),
        providerCooldowns: pc.map((x) => [x.providerID, { until: x.until, kind: x.kind }]),
        recentSwitches: recentSwitches.slice(-20),
      }
      try {
        Promise.resolve(ctx.storage.set("model-failover-state-v1", payload)).catch(() => {})
      } catch {}
      try {
        const cfg = loadConfig()
        const status = {
          updatedAt: new Date().toISOString(),
          enabled: cfg.enabled !== false,
          configPath: CONFIG_PATH,
          chain: chainEntries(cfg).map(formatModel),
          modelCooldowns: mc,
          providerCooldowns: pc,
          recentSwitches: recentSwitches.slice(-20),
        }
        fs.mkdirSync(path.dirname(STATUS_PATH), { recursive: true })
        const tmp = `${STATUS_PATH}.tmp.${process.pid}`
        fs.writeFileSync(tmp, JSON.stringify(status, null, 2) + "\n", "utf8")
        fs.renameSync(tmp, STATUS_PATH)
      } catch {}
    }

    function recordSwitch(fromRef, toRef, kind, sessionID) {
      recentSwitches.push({
        at: new Date().toISOString(),
        sessionID,
        from: formatModel(fromRef),
        to: formatModel(toRef),
        kind,
      })
      if (recentSwitches.length > 50) recentSwitches.splice(0, recentSwitches.length - 50)
      persistState()
    }

    // Restore cooldowns persisted across hot-reloads/restarts
    try {
      const saved = await ctx.storage.get("model-failover-state-v1")
      if (saved && typeof saved === "object") {
        const now = Date.now()
        for (const pair of saved.modelCooldowns || []) {
          if (Array.isArray(pair) && pair[1]?.until > now) modelCooldowns.set(pair[0], pair[1])
        }
        for (const pair of saved.providerCooldowns || []) {
          if (Array.isArray(pair) && pair[1]?.until > now) providerCooldowns.set(pair[0], pair[1])
        }
        if (Array.isArray(saved.recentSwitches)) recentSwitches.push(...saved.recentSwitches.slice(-20))
      }
    } catch {}

    function classifyError(error, cfg) {
      if (!error || typeof error !== "object") return null
      const type = String(error.type || "")
      if (EXCLUDED_TYPES.has(type) || type.startsWith("tool.")) return null
      const status = typeof error.status === "number" ? error.status : undefined
      const msg = String(error.message || "")
      const body = error.response && typeof error.response.body === "string" ? error.response.body : ""
      const hay = `${type} ${msg} ${body}`.toLowerCase()
      if (type === "aborted" || hay.includes("step interrupted")) return null

      const hasQuotaKeyword =
        /insufficient_quota|exceeded your current quota|quota exceeded|free usage limit|usage limit (reached|exceeded)|spend limit|budget limit|insufficient.{0,15}(balance|credit)|out of credits?|credit balance|payment required|billing/.test(
          hay,
        )
      const isContextError =
        /context[_\s-]?length|context overflow|maximum context|prompt is too long|payload too large|too many tokens|media limit/.test(
          hay,
        ) && status !== 429

      // 1) Explicit quota / billing / balance failures
      if (cfg.onQuota !== false && (QUOTA_TYPES.has(type) || status === 402 || hasQuotaKeyword)) {
        if (isContextError && !hasQuotaKeyword) return null
        const providerWide =
          PROVIDER_WIDE_QUOTA_TYPES.has(type) ||
          status === 402 ||
          /insufficient.{0,15}(balance|credit)|out of credits?|credit balance|payment required/.test(hay)
        return {
          kind: "quota",
          providerWide,
          cooldownMs: Number(cfg.quotaCooldownMs) || 900000,
          providerCooldownMs: Number(cfg.providerQuotaCooldownMs) || 1200000,
        }
      }

      // 2) Rate limits (HTTP 429, provider.rate-limit)
      if (
        cfg.onRateLimit !== false &&
        (status === 429 || type === "provider.rate-limit" || /\b429\b|rate[\s_-]?limit|too many requests/.test(hay))
      ) {
        return {
          kind: "rate-limit",
          providerWide: false,
          cooldownMs: Number(cfg.rateLimitCooldownMs) || 120000,
          providerCooldownMs: 0,
        }
      }

      if (isContextError) return null

      // 3) Overload / 5xx
      if (
        cfg.onOverload !== false &&
        ((status !== undefined && status >= 500 && status < 600) ||
          type === "provider.internal" ||
          /overload|service unavailable|bad gateway|gateway timeout|internal server error/.test(hay))
      ) {
        return {
          kind: "overload",
          providerWide: false,
          cooldownMs: Number(cfg.overloadCooldownMs) || 60000,
          providerCooldownMs: 0,
        }
      }

      // 4) Optional timeouts / transport errors
      if (
        cfg.onTimeout === true &&
        (type === "provider.timeout" || type === "provider.transport" || /timed out|timeout/.test(hay))
      ) {
        return {
          kind: "timeout",
          providerWide: false,
          cooldownMs: Number(cfg.overloadCooldownMs) || 60000,
          providerCooldownMs: 0,
        }
      }

      return null
    }

    async function getModels(force = false) {
      if (!force && modelsCache.map.size > 0 && Date.now() - modelsCache.at < 30000) return modelsCache
      try {
        const res = await ctx.model.list()
        const arr = Array.isArray(res) ? res : res && Array.isArray(res.data) ? res.data : []
        const map = new Map()
        for (const m of arr) {
          if (m && m.providerID && m.id) map.set(`${m.providerID}/${m.id}`, m)
        }
        modelsCache = { at: Date.now(), map, raw: arr }
      } catch {}
      return modelsCache
    }

    function isModelUsable(k) {
      if (modelsCache.map.size === 0) return true
      const info = modelsCache.map.get(k)
      if (!info) return false
      if (info.enabled === false || info.status === "deprecated") return false
      if (info.type && info.type !== "chat") return false
      return true
    }

    function variantFor(entry, currentRef) {
      const k = modelKey(entry)
      const info = modelsCache.map.get(k)
      const supports = (v) => {
        if (!v) return false
        if (!info || !Array.isArray(info.variants) || info.variants.length === 0) return true
        return info.variants.some((vv) => vv && vv.id === v)
      }
      if (supports(entry.variant)) return entry.variant
      if (supports(currentRef?.variant)) return currentRef.variant
      return undefined
    }

    function sessionFailedSet(sessionID, cfg) {
      const now = Date.now()
      const ttl = Number(cfg.sessionFailedTtlMs) || 600000
      let m = sessionFailures.get(sessionID)
      if (!m) {
        m = new Map()
        sessionFailures.set(sessionID, m)
      }
      for (const [k, ts] of m) if (now - ts > ttl) m.delete(k)
      return m
    }

    function pickNext(sessionID, currentRef, cfg) {
      const chain = chainEntries(cfg)
      if (chain.length === 0) return null
      const curKey = modelKey(currentRef)
      const idx = chain.findIndex((e) => modelKey(e) === curKey)
      const ordered = idx >= 0 ? [...chain.slice(idx + 1), ...chain.slice(0, idx)] : chain
      const failed = sessionFailedSet(sessionID, cfg)
      const now = Date.now()

      for (const entry of ordered) {
        const k = modelKey(entry)
        if (!k || k === curKey) continue
        const mc = modelCooldowns.get(k)
        if (mc && mc.until > now) continue
        const pc = providerCooldowns.get(entry.providerID)
        if (pc && pc.until > now) continue
        if (failed.has(k)) continue
        if (!isModelUsable(k)) continue
        const variant = variantFor(entry, currentRef)
        return { providerID: entry.providerID, id: entry.id, ...(variant ? { variant } : {}) }
      }
      return null
    }

    function markFailure(sessionID, fromRef, info, cfg) {
      const now = Date.now()
      modelCooldowns.set(modelKey(fromRef), { until: now + info.cooldownMs, kind: info.kind })
      if (info.providerWide && info.providerCooldownMs > 0) {
        providerCooldowns.set(fromRef.providerID, {
          until: now + info.providerCooldownMs,
          kind: info.kind,
        })
      }
      sessionFailedSet(sessionID, cfg).set(modelKey(fromRef), now)
      persistState()
    }

    async function switchAndRecord(sessionID, fromRef, nextRef, info) {
      await ctx.session.switchModel({ sessionID, model: nextRef })
      recordSwitch(fromRef, nextRef, info.kind, sessionID)
      console.log(
        `[model-failover] ${info.kind}: ${formatModel(fromRef)} -> ${formatModel(nextRef)} (session ${sessionID})`,
      )
    }

    // 1) Real user prompt -> fresh failure memory for that session
    try {
      registrations.push(
        await ctx.session.hook("prompt", (event) => {
          sessionFailures.delete(event.sessionID)
        }),
      )
    } catch (e) {
      console.error("[model-failover] failed to register prompt hook:", e?.message || e)
    }

    // 2) Primary mechanism: in-step retry hook
    registrations.push(
      await ctx.session.hook("retry", async (event) => {
        try {
          if (stopped) return
          const cfg = loadConfig()
          if (cfg.enabled === false) return
          const info = classifyError(event.error, cfg)
          if (!info) return
          markFailure(event.sessionID, event.model, info, cfg)
          await getModels()
          const nextRef = pickNext(event.sessionID, event.model, cfg)
          if (!nextRef) return // leave OpenCode's own retry/backoff untouched if every alternative is cooling down
          await switchAndRecord(event.sessionID, event.model, nextRef, info)
          event.decision = { retry: true, delay: Math.max(0, Number(cfg.retryDelayMs) || 1200) }
        } catch (e) {
          console.error("[model-failover] retry hook failed:", e?.message || e)
        }
      }),
    )

    // 3) Secondary mechanism: terminal execution failure safety net
    async function handleTerminalFailure(sessionID, error) {
      if (stopped || terminalInFlight.has(sessionID)) return
      const cfg = loadConfig()
      if (cfg.enabled === false) return
      const info = classifyError(error, cfg)
      if (!info) return
      terminalInFlight.add(sessionID)
      try {
        const now = Date.now()
        const windowMs = Number(cfg.resumeWindowMs) || 300000
        const maxResumes = Number(cfg.maxResumesPerWindow) || 8
        const prev = (sessionResumeTimes.get(sessionID) || []).filter((t) => now - t < windowMs)
        sessionResumeTimes.set(sessionID, prev)
        if (prev.length >= maxResumes) {
          console.warn(`[model-failover] auto-resume budget reached for session ${sessionID}; not resuming`)
          return
        }
        await getModels()
        const session = await ctx.session.get({ sessionID })
        if (!session || session.time?.archived || session.revert) return
        const currentRef = session.model
        if (!currentRef) return
        markFailure(sessionID, currentRef, info, cfg)
        const nextRef = pickNext(sessionID, currentRef, cfg)
        if (!nextRef) return
        await switchAndRecord(sessionID, currentRef, nextRef, info)
        prev.push(Date.now())
        // Brief pause so the execution's terminal settlement fully settles before admitting continuation
        await new Promise((resolve) => {
          const t = setTimeout(resolve, 350)
          if (typeof t.unref === "function") t.unref()
        })
        if (stopped) return
        await ctx.session.synthetic({
          sessionID,
          text: CONTINUE_TEXT,
          description: `Failover automático: ${formatModel(currentRef)} → ${formatModel(nextRef)}`,
          metadata: { source: "model-failover", from: formatModel(currentRef), to: formatModel(nextRef) },
          delivery: "steer",
          resume: true,
        })
      } catch (e) {
        console.error("[model-failover] terminal failure recovery failed:", e?.message || e)
      } finally {
        terminalInFlight.delete(sessionID)
      }
    }

    const eventLoop = (async () => {
      try {
        for await (const ev of ctx.event.subscribe({
          types: ["session.execution.failed", "session.execution.succeeded"],
          signal: ac.signal,
        })) {
          if (stopped) break
          const data = ev?.data || {}
          const sid = data.sessionID
          if (!sid) continue
          if (ev.type === "session.execution.succeeded") {
            sessionFailures.delete(sid)
          } else if (ev.type === "session.execution.failed") {
            void handleTerminalFailure(sid, data.error)
          }
        }
      } catch (e) {
        if (!stopped && !ac.signal.aborted) console.error("[model-failover] event stream error:", e?.message || e)
      }
    })()

    // 4) /failover command
    async function buildStatusText(sessionID) {
      const cfg = loadConfig()
      await getModels(true)
      const chain = chainEntries(cfg)
      const { modelCooldowns: mc, providerCooldowns: pc } = activeCooldowns()
      const mcMap = new Map(mc.map((x) => [x.model, x]))
      const pcMap = new Map(pc.map((x) => [x.providerID, x]))
      let currentStr = "?"
      try {
        const s = await ctx.session.get({ sessionID })
        if (s?.model) currentStr = formatModel(s.model)
      } catch {}
      const fmtDur = (ms) => {
        const sec = Math.max(1, Math.ceil(ms / 1000))
        return sec >= 60 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : `${sec}s`
      }
      const lines = []
      lines.push(`Failover automático: ${cfg.enabled === false ? "DESACTIVADO" : "ACTIVADO"}`)
      lines.push(`Modelo actual de esta sesión: ${currentStr}`)
      lines.push(
        `Eventos activados por: rate limit 429 (${cfg.onRateLimit !== false ? "sí" : "no"}), cuota/saldo (${cfg.onQuota !== false ? "sí" : "no"}), sobrecarga/5xx (${cfg.onOverload !== false ? "sí" : "no"}), timeouts (${cfg.onTimeout === true ? "sí" : "no"}).`,
      )
      lines.push(`Cadena de rotación (${chain.length} modelos; empieza tras el modelo actual):`)
      chain.forEach((e, i) => {
        const k = modelKey(e)
        const badges = []
        if (pcMap.has(e.providerID))
          badges.push(`proveedor en enfriamiento (${fmtDur(pcMap.get(e.providerID).remainingMs)})`)
        if (mcMap.has(k)) badges.push(`enfriamiento ${fmtDur(mcMap.get(k).remainingMs)} (${mcMap.get(k).kind})`)
        if (!isModelUsable(k)) badges.push("NO DISPONIBLE")
        const tag = badges.length ? `  [${badges.join(", ")}]` : "  [listo]"
        lines.push(`${i + 1}. ${formatModel(e)}${tag}`)
      })
      if (pc.length || mc.length) {
        lines.push("Enfriamientos activos ahora mismo:")
        for (const p of pc) lines.push(`- proveedor ${p.providerID}: ${fmtDur(p.remainingMs)} restantes`)
        for (const m of mc) lines.push(`- ${m.model}: ${fmtDur(m.remainingMs)} restantes`)
      } else {
        lines.push("No hay enfriamientos activos: todos los modelos de la cadena están disponibles.")
      }
      if (recentSwitches.length) {
        lines.push("Últimos cambios automáticos:")
        for (const r of recentSwitches.slice(-5)) lines.push(`- ${r.from} → ${r.to} (${r.kind})`)
      }
      lines.push(
        "Comandos: /failover on | off | reset | add <proveedor/modelo[#variante]> | del <proveedor/modelo> | chain <m1, m2, ...> | clear-cooldowns",
      )
      return lines.join("\n")
    }

    function wrapReport(title, report) {
      return (
        `Internal command result (${title}). Present this information to the user in Spanish clearly and concisely, ` +
        `using clean Markdown (a compact list or table where helpful). Do not call any tools and do not invent data:\n\n${report}`
      )
    }

    try {
      registrations.push(
        await ctx.command.transform((editor) => {
          editor.add({
            name: "failover",
            description:
              "Failover automático de modelos: status | on | off | reset | add | del | chain | clear-cooldowns",
            execute: async ({ sessionID, prompt, delivery }) => {
              const text = (prompt?.text || "").trim()
              const parts = text ? text.split(/\s+/) : []
              const cmd = (parts[0] || "status").toLowerCase()
              const rest = text.slice(parts[0]?.length || 0).trim()
              const cfg = loadConfig()

              const emit = async (title, body) => {
                await ctx.session.synthetic({
                  sessionID,
                  text: wrapReport(title, body),
                  description: `Failover: ${title}`,
                  delivery: delivery || "steer",
                  resume: true,
                })
              }

              if (cmd === "help" || cmd === "ayuda") {
                throw new Error(
                  "Uso: /failover [status] · on · off · reset · add <prov/modelo[#var]> · del <prov/modelo> · chain <m1, m2, ...> · clear-cooldowns",
                )
              }

              if (cmd === "on" || cmd === "activar") {
                saveConfig({ ...cfg, enabled: true })
                await emit("activado", "Failover automático ACTIVADO. Se saltará a otro modelo de la cadena al agotarse el límite o cuota.")
                return
              }
              if (cmd === "off" || cmd === "desactivar") {
                saveConfig({ ...cfg, enabled: false })
                await emit("desactivado", "Failover automático DESACTIVADO. Los modelos ya no cambian solos al agotarse un límite.")
                return
              }
              if (cmd === "reset") {
                saveConfig({ ...DEFAULTS, chain: DEFAULT_CHAIN.map((x) => ({ ...x })) })
                modelCooldowns.clear()
                providerCooldowns.clear()
                persistState()
                await emit("restablecido", "Configuración restablecida a los valores por defecto y enfriamientos limpiados.\n\n" + (await buildStatusText(sessionID)))
                return
              }
              if (cmd === "clear-cooldowns" || cmd === "limpiar") {
                modelCooldowns.clear()
                providerCooldowns.clear()
                sessionFailures.clear()
                recentSwitches.length = 0
                persistState()
                await emit("enfriamientos limpiados", "Todos los enfriamientos temporales y el historial reciente de cambios se han limpiado. Todos los modelos de la cadena vuelven a poder usarse.")
                return
              }
              if (cmd === "add" || cmd === "añadir") {
                if (!rest) throw new Error("Indica al menos un modelo, p. ej.: /failover add nvidia/qwen/qwen4-35b-a3b#none")
                const tokens = rest.split(/[\s,]+/).filter(Boolean)
                const parsed = tokens.map(parseChainEntry)
                if (parsed.some((p) => !p)) throw new Error(`Formato inválido en "${rest}". Usa proveedor/modelo o proveedor/org/modelo#variante.`)
                await getModels(true)
                const nextChain = chainEntries(cfg)
                const added = []
                const skipped = []
                for (const p of parsed) {
                  const k = modelKey(p)
                  if (nextChain.some((e) => modelKey(e) === k)) {
                    skipped.push(`${formatModel(p)} (ya estaba en la cadena)`)
                    continue
                  }
                  if (!isModelUsable(k)) {
                    throw new Error(`Modelo no disponible en este entorno: ${k}. Comprueba el ID con la lista de modelos.`)
                  }
                  nextChain.push(p)
                  added.push(formatModel(p))
                }
                saveConfig({ ...cfg, chain: nextChain })
                await emit(
                  "modelos añadidos",
                  `Añadidos al final de la cadena: ${added.join(", ") || "ninguno nuevo"}.\n` +
                    (skipped.length ? `Omitidos: ${skipped.join(", ")}\n\n` : "\n") +
                    (await buildStatusText(sessionID)),
                )
                return
              }
              if (cmd === "del" || cmd === "remove" || cmd === "quitar") {
                if (!rest) throw new Error("Indica el modelo a quitar, p. ej.: /failover del nvidia/qwen/qwen4-35b-a3b")
                const targets = rest.split(/[\s,]+/).filter(Boolean).map(parseChainEntry)
                if (targets.some((t) => !t)) throw new Error(`Formato inválido: ${rest}`)
                const keys = new Set(targets.map(modelKey))
                const before = chainEntries(cfg)
                const after = before.filter((e) => !keys.has(modelKey(e)))
                if (after.length === before.length) throw new Error(`Ninguno de esos modelos estaba en la cadena: ${rest}`)
                saveConfig({ ...cfg, chain: after })
                await emit("modelos quitados", `Quitados de la cadena. Estado actual:\n\n${await buildStatusText(sessionID)}`)
                return
              }
              if (cmd === "chain" || cmd === "orden") {
                if (!rest) throw new Error("Indica la nueva cadena separada por comas, p. ej.: /failover chain opencode/big-pickle, nvidia/qwen/qwen4-35b-a3b#none")
                const tokens = rest.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean)
                const parsed = tokens.map(parseChainEntry)
                if (parsed.length === 0 || parsed.some((p) => !p))
                  throw new Error("Cadena vacía o con formato inválido. Usa proveedor/modelo separados por comas.")
                await getModels(true)
                for (const p of parsed) {
                  if (!isModelUsable(modelKey(p))) throw new Error(`Modelo no disponible: ${modelKey(p)}`)
                }
                saveConfig({ ...cfg, chain: parsed })
                await emit("nueva cadena", `Cadena actualizada.\n\n${await buildStatusText(sessionID)}`)
                return
              }

              // Default: status
              const report = await buildStatusText(sessionID)
              await emit("estado", report)
            },
          })
        }),
      )
    } catch (e) {
      console.error("[model-failover] failed to register /failover command:", e?.message || e)
    }

    persistState()
    console.log("[model-failover] plugin active (local.model-failover)")

    return async () => {
      stopped = true
      try {
        ac.abort()
      } catch {}
      for (const t of timers) clearTimeout(t)
      timers.clear()
      await Promise.allSettled(registrations.map((r) => Promise.resolve(r?.dispose?.())))
      await Promise.race([
        eventLoop,
        new Promise((resolve) => {
          const t = setTimeout(resolve, 1000)
          if (typeof t.unref === "function") t.unref()
        }),
      ]).catch(() => {})
    }
  },
}
