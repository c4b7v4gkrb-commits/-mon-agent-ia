// Nouvelle version
export class AgentState {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS missions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);

    const url = new URL(request.url);

    if (url.pathname === "/api/missions" && request.method === "POST") {
      const body = await request.json();

      if (!body.title || typeof body.title !== "string") {
        return Response.json({ error: "Titre manquant" }, { status: 400 });
      }

      const mission = {
        id: crypto.randomUUID(),
        title: body.title,
        status: "pending",
        created_at: new Date().toISOString()
      };

      this.ctx.storage.sql.exec(
        "INSERT INTO missions (id, title, status, created_at) VALUES (?, ?, ?, ?)",
        mission.id,
        mission.title,
        mission.status,
        mission.created_at
      );

      return Response.json(mission, { status: 201 });
    }

    if (url.pathname === "/api/missions" && request.method === "GET") {
      const missions = this.ctx.storage.sql.exec(
        "SELECT * FROM missions ORDER BY created_at DESC LIMIT 50"
      ).toArray();

      return Response.json(missions);
    }

    return Response.json({ error: "Route inconnue" }, { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        status: "online",
        name: "mon-agent-ia"
      });
    }

    if (!env.AGENT_API_TOKEN) {
      return Response.json({ error: "Serveur non configuré" }, { status: 503 });
    }

    if (request.headers.get("Authorization") !== `Bearer ${env.AGENT_API_TOKEN}`) {
      return Response.json({ error: "Accès refusé" }, { status: 401 });
    }

    const id = env.AGENT_STATE.idFromName("main");
    const agent = env.AGENT_STATE.get(id);

    return agent.fetch(request);
  }
};
