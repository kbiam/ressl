import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class MCPClient {
  constructor() {
    this.client = null;
    this.transport = null;
    this.isConnected = false;
    this.pendingRequests = new Map();
  }

  async connect(workspaceDir) {
    if (this.isConnected) {
      console.log("MCP Client already connected");
      return;
    }

    try {
      const serverPath = path.resolve(__dirname, "../../mcp-server/src/index.js");
      console.log("Connecting to MCP server:", serverPath);
      console.log("Workspace directory:", workspaceDir);

      // Create transport
      this.transport = new StdioClientTransport({
        command: "node",
        args: [serverPath],
        env: {
          ...process.env,
          WORKSPACE_DIR: workspaceDir,
        },
      });

      // Intercept messages before they reach the client
      const originalOnMessage = this.transport.onmessage;
      this.transport.onmessage = (message) => {
        // If this is a response to one of our direct requests, handle it
        if (message.id && this.pendingRequests.has(message.id)) {
          const { resolve, reject } = this.pendingRequests.get(message.id);
          this.pendingRequests.delete(message.id);

          if (message.error) {
            reject(new Error(message.error.message || "Request failed"));
          } else {
            resolve(message.result);
          }
          return;
        }

        // Otherwise, pass to the original handler
        if (originalOnMessage) {
          originalOnMessage.call(this.transport, message);
        }
      };

      // Create and connect client
      this.client = new Client(
        {
          name: "mcp-filesystem-client",
          version: "1.0.0",
        },
        {
          capabilities: {},
        }
      );

      await this.client.connect(this.transport);
      this.isConnected = true;

      console.log("MCP Client connected successfully");
    } catch (error) {
      console.error("Failed to connect MCP client:", error);
      throw error;
    }
  }

  async listTools() {
    if (!this.isConnected) {
      throw new Error("MCP Client not connected");
    }

    // Use direct request for list tools to avoid schema issues
    return this.directRequest("tools/list", {});
  }

  async callTool(toolName, args) {
    if (!this.isConnected) {
      throw new Error("MCP Client not connected");
    }

    try {
      return await this.directRequest("tools/call", {
        name: toolName,
        arguments: args,
      });
    } catch (error) {
      console.error(`Error calling tool ${toolName}:`, error);
      throw error;
    }
  }

  // Direct request method that bypasses schema validation
  directRequest(method, params) {
    return new Promise((resolve, reject) => {
      const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error("Request timeout"));
      }, 30000);

      this.pendingRequests.set(requestId, {
        resolve: (result) => {
          clearTimeout(timeout);
          resolve(result);
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });

      // Send the request directly through transport
      this.transport.send({
        jsonrpc: "2.0",
        id: requestId,
        method: method,
        params: params,
      });
    });
  }

  async disconnect() {
    if (this.client) {
      await this.client.close();
    }

    if (this.transport) {
      await this.transport.close();
    }

    this.pendingRequests.clear();
    this.isConnected = false;
    console.log("MCP Client disconnected");
  }
}

export default MCPClient;