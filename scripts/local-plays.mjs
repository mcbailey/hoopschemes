// Dev server only. Stores playbooks in .local-plays/db.json so a laptop and a phone on the same dev server see the
// same data. Firebase replaces this once the design is approved.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export function localPlays() {
  return {
    name: "local-plays",
    apply: "serve",
    configureServer(server) {
      const dir = path.join(server.config.root, ".local-plays");
      const file = path.join(dir, "db.json");
      const write = (db) => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(file, JSON.stringify(db));
      };
      const types = () => server.ssrLoadModule("/src/types.ts");
      const seed = async () => {
        const { samplePlays } = await server.ssrLoadModule("/src/samples.ts");
        const db = {
          sample: { id: "sample", owner: "demo", name: "Sample 6th Grade", plays: samplePlays(), updatedAt: new Date().toISOString() },
        };
        write(db);
        return db;
      };
      const read = async () => (existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : seed());

      server.middlewares.use("/__plays", async (req, res) => {
        const send = (status, data) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(data));
        };
        try {
          const url = new URL(req.url, "http://local");
          const id = decodeURIComponent(url.pathname.split("/")[2] ?? "");
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 900_000) return send(413, { error: "That playbook is too large." });
          }
          const db = await read();
          if (req.method === "GET") {
            if (id) return send(200, Object.hasOwn(db, id) ? db[id] : null);
            const owner = url.searchParams.get("owner");
            return send(200, Object.values(db).filter((b) => b.owner === owner));
          }
          if (req.method === "DELETE") {
            delete db[id];
            write(db);
            return send(200, null);
          }
          if (req.method === "PUT") {
            const { LIMITS } = await types();
            const book = JSON.parse(body);
            const isNew = !Object.hasOwn(db, id);
            if (isNew && Object.values(db).filter((b) => b.owner === book.owner).length >= LIMITS.books)
              return send(400, { error: `You can have up to ${LIMITS.books} playbooks. Delete one to make room.` });
            if (book.plays.length > LIMITS.plays)
              return send(400, { error: `A playbook holds up to ${LIMITS.plays} plays. Delete one to make room.` });
            db[id] = { ...book, id, updatedAt: new Date().toISOString() };
            write(db);
            return send(200, db[id]);
          }
          send(404, { error: "Not found" });
        } catch (err) {
          send(500, { error: String(err) });
        }
      });
    },
  };
}
