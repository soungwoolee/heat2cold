// 사우나 3행시 모음 · 이모지 반응 · 댓글
import { getStore } from "@netlify/blobs";

const EMOJIS = ["🔥", "🧊", "😂", "👏", "🥵"];
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET,POST,OPTIONS" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
const clean = (s, n) => String(s ?? "").replace(/[<>]/g, "").trim().slice(0, n);

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const store = getStore({ name: "poems", consistency: "strong" });
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.get("tally") === "h2c-ep01-1120") {
      const vs = getStore({ name: "votes", consistency: "strong" });
      const { blobs: vb } = await vs.list();
      const all = (await Promise.all(vb.map((b) => vs.get(b.key, { type: "json" })))).filter(Boolean);
      const count = {};
      all.forEach((v) => { count[v.id] = (count[v.id] || 0) + 1; });
      return json({ voters: all.length, count, votes: all });
    }
    const { blobs } = await store.list();
    const items = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
    items.sort((a, b) => (a.at < b.at ? 1 : -1));
    // 작성자 아이디는 밖으로 내보내지 않는다
    return json(items.map(({ by, ...rest }) => rest));
  }
  const body = await req.json().catch(() => ({}));
  if (body.action === "add") {
    const lines = [clean(body.p1, 60), clean(body.p2, 60), clean(body.p3, 60)];
    if (!lines.some(Boolean)) return json({ ok: false }, 400);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await store.setJSON(id, { id, by: clean(body.by, 24) || "익명", lines, reactions: {}, comments: [], at: new Date().toISOString() });
    return json({ ok: true, id });
  }
  if (body.action === "vote") {
    const key = clean(body.key, 40).replace(/[^a-z0-9]/gi, "");
    const vid = clean(body.id, 40);
    if (key.length < 8 || !vid || !(await store.get(vid, { type: "json" }))) return json({ ok: false }, 400);
    const vs = getStore({ name: "votes", consistency: "strong" });
    await vs.setJSON(key, { key, id: vid, at: new Date().toISOString() });
    return json({ ok: true });
  }
  const id = clean(body.id, 40);
  const item = id && (await store.get(id, { type: "json" }));
  if (!item) return json({ ok: false }, 404);
  if (body.action === "react") {
    if (!EMOJIS.includes(body.emoji)) return json({ ok: false }, 400);
    item.reactions[body.emoji] = (item.reactions[body.emoji] || 0) + 1;
  } else if (body.action === "comment") {
    const text = clean(body.text, 120);
    if (!text) return json({ ok: false }, 400);
    item.comments.push({ nick: clean(body.nick, 12) || "익명", text, at: new Date().toISOString() });
    item.comments = item.comments.slice(-200);
  } else return json({ ok: false }, 400);
  await store.setJSON(item.id, item);
  return json(item);
};

export const config = { path: "/api/poems" };
