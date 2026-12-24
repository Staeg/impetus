/** Stands in for the public meeting points, inside the test. It speaks just enough of the Nostr protocol, so nothing leaves this machine. */
export function relay() {
  const subs = new Set(), kept = [];
  const fits = (e, f) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => k[0] !== "#" || e.tags.some((t) => t[0] === k[1] && v.includes(t[1])));
  const say = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch { /* that page has gone */ } };
  return {
    up: true,
    async serve(ctx) {
      await ctx.routeWebSocket(/^wss?:/, (ws) => {
        if (!this.up) { ws.close(); return; }
        ws.onMessage((raw) => {
          const [t, a, ...rest] = JSON.parse(raw);
          if (t === "REQ") { const s = { ws, id: a, filters: rest }; subs.add(s); for (const e of kept) if (rest.some((f) => fits(e, f))) say(ws, ["EVENT", a, e]); say(ws, ["EOSE", a]); }
          else if (t === "CLOSE") { for (const s of subs) if (s.ws === ws && s.id === a) subs.delete(s); }
          else if (t === "EVENT") {
            say(ws, ["OK", a.id, true, ""]);
            if (a.kind < 20000 || a.kind >= 30000) kept.push(a);
            for (const s of subs) if (s.filters.some((f) => fits(a, f))) say(s.ws, ["EVENT", s.id, a]);
          }
        });
        ws.onClose(() => { for (const s of subs) if (s.ws === ws) subs.delete(s); });
      });
    },
  };
}
