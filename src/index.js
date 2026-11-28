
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
      let body;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: "JSON invalide" }, { status: 400 });
      }

      if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
        return Response.json({ error: "Titre manquant" }, { status: 400 });
      }

      const mission = {
        id: crypto.randomUUID(),
        title: body.title.trim(),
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

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mon agent IA</title>
<style>
body{font-family:system-ui;max-width:600px;margin:40px auto;padding:0 18px;background:#111;color:#eee}
input,button{box-sizing:border-box;width:100%;padding:13px;margin:7px 0;border-radius:8px;border:1px solid #555;font-size:16px}
input{background:#222;color:white}
button{background:#eee;color:#111;font-weight:bold}
li{margin:12px 0;padding:12px;background:#222;border-radius:8px;overflow-wrap:anywhere}
small{color:#aaa}
</style>
</head>
<body>
<h1>Mon agent IA</h1>
<p>Interface de gestion des missions</p>
<label>Clé secrète</label>
<input id="token" type="password" placeholder="AGENT_API_TOKEN">
<label>Nouvelle mission</label>
<input id="title" placeholder="Exemple : organiser mon planning">
<button onclick="addMission()">Créer la mission</button>
<button onclick="loadMissions()">Actualiser les missions</button>
<p id="message"></p>
<ul id="missions"></ul>
<script>
function headers(){
  return {
    "Authorization":"Bearer "+document.getElementById("token").value,
    "Content-Type":"application/json"
  };
}
async function addMission(){
  const title=document.getElementById("title").value.trim();
  const message=document.getElementById("message");
  if(!title){message.textContent="Écris un titre.";return;}
  try{
    const r=await fetch("/api/missions",{
      method:"POST",
      headers:headers(),
      body:JSON.stringify({title})
    });
    const data=await r.json();
    if(!r.ok){message.textContent=data.error||"Erreur";return;}
    message.textContent="Mission enregistrée.";
    document.getElementById("title").value="";
    loadMissions();
  }catch(e){message.textContent="Erreur de connexion.";}
}
async function loadMissions(){
  const message=document.getElementById("message");
  try{
    const r=await fetch("/api/missions",{headers:headers()});
    const data=await r.json();
    if(!r.ok){message.textContent=data.error||"Erreur";return;}
    document.getElementById("missions").innerHTML="";
    data.forEach(m=>{
      const li=document.createElement("li");
      li.textContent=m.title+" — "+m.status;
      document.getElementById("missions").appendChild(li);
    });
    message.textContent=data.length+" mission(s) trouvée(s).";
  }catch(e){message.textContent="Erreur de connexion.";}
}
</script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        status: "online",
        name: "mon-agent-ia"
      });
    }

    // Diagnostic temporaire : ne révèle jamais la valeur du secret.
    if (url.pathname === "/diagnostic") {
      return Response.json({
        worker: "mon-agent-ia",
        tokenConfigured: Boolean(env.AGENT_API_TOKEN),
        availableBindings: Object.keys(env)
      });
    }

    if (url.pathname === "/app" && request.method === "GET") {
      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8" }
      });
    }

    if (!env.AGENT_API_TOKEN) {
      console.error("AGENT_API_TOKEN absent de l'environnement du Worker");
      return Response.json({
        error: "Secret absent de l'environnement du Worker"
      }, { status: 503 });
    }

    if (
      request.headers.get("Authorization") !==
      `Bearer ${env.AGENT_API_TOKEN}`
    ) {
      return Response.json({ error: "Accès refusé" }, { status: 401 });
    }

    const id = env.AGENT_STATE.idFromName("main");
    const agent = env.AGENT_STATE.get(id);

    return agent.fetch(request);
  }
};
