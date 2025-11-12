#!/usr/bin/env node


import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


const SERVER_NAME = "filesystem-operations-server";
const SERVER_VERSION = "1.0.0";


let WORKSPACE_DIR = process.env.WORKSPACE_DIR || path.join(process.cwd(), "workspace");

class FilesystemServer {
  constructor() {
    this.server = new Server(
      {
        name: SERVER_NAME,
        version: SERVER_VERSION,
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupHandlers();
    this.setupErrorHandling();
  }

  setupErrorHandling() {
    this.server.onerror = (error) => {
      console.error("[MCP Error]", error);
    };

    process.on("SIGINT", async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  setupHandlers() {
    
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [
        {
          name: "create_file",
          description: "Create a new file with specified content in the workspace directory",
          inputSchema: {
            type: "object",
            properties: {
              filepath: {
                type: "string",
                description: "Relative path for the new file (e.g., 'folder/file.txt')",
              },
              content: {
                type: "string",
                description: "Content to write to the file",
              },
            },
            required: ["filepath", "content"],
          },
        },
        {
          name: "read_file",
          description: "Read the contents of a file from the workspace directory",
          inputSchema: {
            type: "object",
            properties: {
              filepath: {
                type: "string",
                description: "Relative path of the file to read",
              },
            },
            required: ["filepath"],
          },
        },
        {
          name: "edit_file",
          description: "Edit an existing file by replacing its content",
          inputSchema: {
            type: "object",
            properties: {
              filepath: {
                type: "string",
                description: "Relative path of the file to edit",
              },
              content: {
                type: "string",
                description: "New content for the file",
              },
            },
            required: ["filepath", "content"],
          },
        },
        {
          name: "delete_file",
          description: "Delete a file from the workspace directory",
          inputSchema: {
            type: "object",
            properties: {
              filepath: {
                type: "string",
                description: "Relative path of the file to delete",
              },
            },
            required: ["filepath"],
          },
        },
        {
          name: "list_files",
          description: "List all files and directories in the workspace or a subdirectory",
          inputSchema: {
            type: "object",
            properties: {
              dirpath: {
                type: "string",
                description: "Relative directory path to list (empty for root workspace)",
                default: "",
              },
            },
          },
        },
        {
          name: "set_workspace",
          description: "Set the workspace directory for all file operations",
          inputSchema: {
            type: "object",
            properties: {
              directory: {
                type: "string",
                description: "Absolute path to the workspace directory",
              },
            },
            required: ["directory"],
          },
        },
      ],
    }));

    
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      try {
        const { name, arguments: args } = request.params;

        switch (name) {
          case "set_workspace":
            return await this.setWorkspace(args.directory);

          case "create_file":
            return await this.createFile(args.filepath, args.content);

          case "read_file":
            return await this.readFile(args.filepath);

          case "edit_file":
            return await this.editFile(args.filepath, args.content);

          case "delete_file":
            return await this.deleteFile(args.filepath);

          case "list_files":
            return await this.listFiles(args.dirpath || "");

          default:
            throw new Error(`Unknown tool: ${name}`);
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error.message}`,
            },
          ],
          isError: true,
        };
      }
    });
  }

  
  validatePath(relativePath) {
    const resolvedPath = path.resolve(WORKSPACE_DIR, relativePath);
    
    
    if (!resolvedPath.startsWith(path.resolve(WORKSPACE_DIR))) {
      throw new Error("Access denied: Path outside workspace directory");
    }

    return resolvedPath;
  }

  async setWorkspace(directory) {
    try {
      const resolvedDir = path.resolve(directory);
      
      
      await fs.access(resolvedDir);
      const stats = await fs.stat(resolvedDir);
      
      if (!stats.isDirectory()) {
        throw new Error("Path is not a directory");
      }

      WORKSPACE_DIR = resolvedDir;

      return {
        content: [
          {
            type: "text",
            text: `Workspace set to: ${WORKSPACE_DIR}`,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to set workspace: ${error.message}`);
    }
  }

  async createFile(filepath, content) {
    const fullPath = this.validatePath(filepath);

    
    const dir = path.dirname(fullPath);
    await fs.mkdir(dir, { recursive: true });

    
    try {
      await fs.access(fullPath);
      throw new Error("File already exists");
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }

    await fs.writeFile(fullPath, content, "utf-8");

    return {
      content: [
        {
          type: "text",
          text: `File created successfully: ${filepath}`,
        },
      ],
    };
  }

  async readFile(filepath) {
    const fullPath = this.validatePath(filepath);
    const content = await fs.readFile(fullPath, "utf-8");

    return {
      content: [
        {
          type: "text",
          text: content,
        },
      ],
    };
  }

  async editFile(filepath, content) {
    const fullPath = this.validatePath(filepath);

    
    await fs.access(fullPath);

    await fs.writeFile(fullPath, content, "utf-8");

    return {
      content: [
        {
          type: "text",
          text: `File edited successfully: ${filepath}`,
        },
      ],
    };
  }

  async deleteFile(filepath) {
    const fullPath = this.validatePath(filepath);

    await fs.unlink(fullPath);

    return {
      content: [
        {
          type: "text",
          text: `File deleted successfully: ${filepath}`,
        },
      ],
    };
  }

  async listFiles(dirpath) {
    const fullPath = this.validatePath(dirpath);

    const entries = await fs.readdir(fullPath, { withFileTypes: true });
    
    const fileList = await Promise.all(
      entries.map(async (entry) => {
        const fullEntryPath = path.join(fullPath, entry.name);
        const stats = await fs.stat(fullEntryPath);
        const relativePath = path.relative(WORKSPACE_DIR, fullEntryPath);

        return {
          name: entry.name,
          path: relativePath,
          type: entry.isDirectory() ? "directory" : "file",
          size: stats.size,
          modified: stats.mtime.toISOString(),
        };
      })
    );

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              workspace: WORKSPACE_DIR,
              directory: dirpath || "/",
              files: fileList,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  async run() {
    
    await fs.mkdir(WORKSPACE_DIR, { recursive: true });
    
    console.error(`MCP Filesystem Server starting...`);
    console.error(`Workspace: ${WORKSPACE_DIR}`);
    
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    
    console.error("Server running on stdio");
  }
}


const server = new FilesystemServer();
server.run().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});