import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import fetch from "node-fetch";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("stats.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    country TEXT,
    ip TEXT,
    user_agent TEXT
  );
  CREATE TABLE IF NOT EXISTS clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    button_id TEXT,
    country TEXT
  );
`);

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.post("/api/track/visit", async (req, res) => {
    let ip: any = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || req.socket.remoteAddress;
    if (Array.isArray(ip)) ip = ip[0];
    if (typeof ip === 'string' && ip.includes(',')) ip = ip.split(',')[0].trim();
    
    // Clean up IPv6 prefix if present
    if (typeof ip === 'string' && ip.startsWith('::ffff:')) {
      ip = ip.substring(7);
    }

    const userAgent = req.headers["user-agent"];
    
    let country = "Unknown";
    try {
      // If it's a local IP, don't try to look it up
      if (ip === "::1" || ip === "127.0.0.1" || ip === "localhost") {
        country = "Local (Dev)";
      } else {
        // Use ipwho.is for better reliability and HTTPS support
        const response = await fetch(`https://ipwho.is/${ip}`);
        const data = (await response.json()) as any;
        if (data.success) {
          country = data.country;
        } else {
          // Fallback to ipapi.co if ipwho.is fails
          const fbResponse = await fetch(`https://ipapi.co/${ip}/json/`);
          const fbData = (await fbResponse.json()) as any;
          if (fbData.country_name) {
            country = fbData.country_name;
          }
        }
      }
    } catch (e) {
      console.error("IP lookup failed for IP:", ip, e);
    }

    db.prepare("INSERT INTO visits (country, ip, user_agent) VALUES (?, ?, ?)").run(
      country,
      String(ip),
      String(userAgent)
    );
    res.json({ success: true, country });
  });

  app.post("/api/track/click", (req, res) => {
    const { buttonId, country } = req.body;
    db.prepare("INSERT INTO clicks (button_id, country) VALUES (?, ?)").run(
      buttonId,
      country || "Unknown"
    );
    res.json({ success: true });
  });

  app.get("/api/admin/stats", (req, res) => {
    // Simple secret key for demo purposes
    const secret = req.query.secret;
    const correctSecret = "mzplus_admin_2025";
    
    if (!secret || String(secret).trim() !== correctSecret) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    const stats = {
      total: {
        visits: (db.prepare("SELECT COUNT(*) as count FROM visits").get() as any).count,
        clicks: (db.prepare("SELECT COUNT(*) as count FROM clicks").get() as any).count,
      },
      today: {
        visits: (db.prepare("SELECT COUNT(*) as count FROM visits WHERE date(timestamp) = date('now')").get() as any).count,
        clicks: (db.prepare("SELECT COUNT(*) as count FROM clicks WHERE date(timestamp) = date('now')").get() as any).count,
      },
      yesterday: {
        visits: (db.prepare("SELECT COUNT(*) as count FROM visits WHERE date(timestamp) = date('now', '-1 day')").get() as any).count,
        clicks: (db.prepare("SELECT COUNT(*) as count FROM clicks WHERE date(timestamp) = date('now', '-1 day')").get() as any).count,
      },
      week: {
        visits: (db.prepare("SELECT COUNT(*) as count FROM visits WHERE date(timestamp) >= date('now', '-7 days')").get() as any).count,
        clicks: (db.prepare("SELECT COUNT(*) as count FROM clicks WHERE date(timestamp) >= date('now', '-7 days')").get() as any).count,
      }
    };
    
    const visitsByCountry = db.prepare(`
      SELECT country, COUNT(*) as count 
      FROM visits 
      GROUP BY country 
      ORDER BY count DESC
    `).all();

    const clicksByCountry = db.prepare(`
      SELECT country, COUNT(*) as count 
      FROM clicks 
      GROUP BY country 
      ORDER BY count DESC
    `).all();

    const recentVisits = db.prepare(`
      SELECT timestamp, country 
      FROM visits 
      ORDER BY timestamp DESC 
      LIMIT 15
    `).all();

    res.json({
      ...stats,
      visitsByCountry,
      clicksByCountry,
      recentVisits,
      conversionRate: stats.total.visits > 0 ? ((stats.total.clicks / stats.total.visits) * 100).toFixed(2) : 0
    });
  });

  app.post("/api/ai/analyze", async (req, res) => {
    const { prompt, secret } = req.body;
    const correctSecret = "mzplus_admin_2025";

    if (!secret || String(secret).trim() !== correctSecret) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });
      res.json({ analysis: response.text });
    } catch (e) {
      console.error("AI Analysis failed", e);
      res.status(500).json({ error: "AI Analysis failed" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
