import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import MCPClient from "./mcp-client.js";
import GeminiService from "./gemini.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const UPLOAD_DIR = path.join(__dirname, "../uploads");
await fs.mkdir(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const sessionId = req.body.sessionId || Date.now().toString();
    const uploadPath = path.join(UPLOAD_DIR, sessionId);
    await fs.mkdir(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const relativePath = file.originalname;
    cb(null, relativePath);
  },
});

const upload = multer({ storage });

const sessions = new Map();

const geminiService = new GeminiService(process.env.GEMINI_API_KEY);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/upload", upload.array("files"), async (req, res) => {
  try {
    const sessionId = req.body.sessionId || Date.now().toString();
    const workspaceDir = path.join(UPLOAD_DIR, sessionId);

    // Create directory structure from uploaded files
    for (const file of req.files) {
      const filePath = path.join(workspaceDir, file.originalname);
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });
      await fs.rename(file.path, filePath);
    }

    // Initialize MCP client for this session
    const mcpClient = new MCPClient();
    console.log("workspace", workspaceDir, mcpClient)
    await mcpClient.connect(workspaceDir);

    sessions.set(sessionId, {
      mcpClient,
      workspaceDir,
      conversationHistory: [],
    });

    res.json({
      success: true,
      sessionId,
      message: `Uploaded ${req.files.length} files`,
    });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/prompt", async (req, res) => {
  try {
    const { sessionId,  } = req.body;
    const message = req.body.prompt
    if (!sessions.has(sessionId)) {
      return res.status(400).json({ error: "Invalid session" });
    }

    const session = sessions.get(sessionId);

    // Get available tools from MCP
    const toolsResponse = await session.mcpClient.listTools();
    console.log("Available tools:", toolsResponse);

    // Process with Gemini - pass the entire response or just the tools array
    console.log("result ", message)

    const result = await geminiService.processWithTools(
      message,
      toolsResponse, 
      session.mcpClient,
      session.conversationHistory
    );

    session.conversationHistory = result.conversationHistory;

    res.json({
      response: result.response,
      conversationHistory: result.conversationHistory,
    });
  } catch (error) {
    console.error("Prompt processing error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/files/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;

    if (!sessions.has(sessionId)) {
      return res.status(400).json({ error: "Invalid session" });
    }

    const session = sessions.get(sessionId);
    
    const result = await session.mcpClient.callTool("list_files", {
      dirpath: "",
    });

    console.log("Result:", result);

    const filesData = JSON.parse(result.content[0].text);
    res.json(filesData);
  } catch (error) {
    console.error("List files error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/file/:sessionId/*", async (req, res) => {
  try {
    const { sessionId } = req.params;
    const filepath = req.params[0];

    if (!sessions.has(sessionId)) {
      return res.status(400).json({ error: "Invalid session" });
    }

    const session = sessions.get(sessionId);
    const result = await session.mcpClient.callTool("read_file", { filepath });

    res.json({
      success: true,
      content: result.content[0].text,
    });
  } catch (error) {
    console.error("Read file error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.delete("/api/session/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;

    if (sessions.has(sessionId)) {
      const session = sessions.get(sessionId);
      await session.mcpClient.disconnect();
      sessions.delete(sessionId);

      await fs.rm(session.workspaceDir, { recursive: true, force: true });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Cleanup error:", error);
    res.status(500).json({ error: error.message });
  }
});

process.on("SIGINT", async () => {
  console.log("\nShutting down gracefully...");
  
  for (const [sessionId, session] of sessions.entries()) {
    await session.mcpClient.disconnect();
  }
  
  process.exit(0);
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
  console.log(`Using Gemini AI`);
});