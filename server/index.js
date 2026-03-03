import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import OpenAI from "openai";
import db from "./db.js";

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.post("/api/chat", async (req, res) => {
  try {
    const { messages } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Mensajes inválidos" });
    }

    const safeMessages = messages
      .filter(m => m && typeof m.content === "string" && typeof m.role === "string")
      .slice(-20)
      .map(m => ({ role: m.role, content: m.content }));

    // 💾 Guardar mensajes del usuario
    safeMessages
      .filter(m => m.role === "user")
      .forEach(m => {
        db.prepare(
          "INSERT INTO messages (role, content) VALUES (?, ?)"
        ).run(m.role, m.content);
      });

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      input: [
        { role: "system", content: "Eres un agente amable y claro. Responde en español latino" },
        ...safeMessages,
      ],
    });

    console.log("OPENAI RESPONSE:", JSON.stringify(response, null, 2));

    let reply = "Sin respuesta del modelo";

if (response.output_text) {
  reply = response.output_text;
} else if (Array.isArray(response.output)) {
  for (const item of response.output) {
    if (Array.isArray(item.content)) {
      const textBlock = item.content.find(c => c.type === "output_text");
      if (textBlock?.text) {
        reply = textBlock.text;
        break;
      }
    }
  }
}

    // 💾 Guardar respuesta del bot
    db.prepare(
      "INSERT INTO messages (role, content) VALUES (?, ?)"
    ).run("assistant", reply);

    return res.json({ reply });
  } catch (error) {
    console.error("Error:", error);
    return res.status(500).json({ error: "Error interno" });
  }
});

app.listen(PORT, () =>
  console.log(`Backend corriendo en http://localhost:${PORT}`)
);