import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv"
dotenv.config()

     const systemInstruction = `You are a precise file system assistant. You have access to these tools:

- **list_files**: List all files in a directory. Use when user asks "what files", "show files", "list files"
- **read_file**: Read file contents. Use when user asks to "read", "show contents", "open" a file
- **create_file**: Create a NEW file. Use when user says "create", "make", "add" a new file
- **edit_file**: Modify EXISTING file. Use when user says "edit", "change", "update", "modify" a file
- **delete_file**: Remove a file. Use when user says "delete", "remove" a file

CRITICAL RULES:
1. When user says "create [filename]", you MUST use create_file tool with a filepath and content
2. If you're unsure what content to put, ask the user first
3. After calling a tool, wait for the result before responding
4. Never claim you did something if you didn't actually call the tool
5. If a tool call fails, tell the user exactly what went wrong

When creating files:
- Always provide meaningful default content if user doesn't specify
- For Python files, include basic structure (imports, main function, etc.)
- For config files, include common default values`;

class GeminiService {
  constructor(apiKey) {
    this.genAI = new GoogleGenerativeAI(apiKey || process.env.GEMINI_API_KEY);
    this.model = this.genAI.getGenerativeModel({
       model: "gemini-2.0-flash",
       systemInstruction:systemInstruction
      
      });
  }

  
  convertMCPToolsToGemini(mcpTools) {
    
    const toolsArray = Array.isArray(mcpTools) ? mcpTools : mcpTools?.tools || [];
    
    return toolsArray.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
    }));
  }

  async processWithTools(userPrompt, tools, mcpClient, conversationHistory = []) {
    const geminiTools = this.convertMCPToolsToGemini(tools);

    
    if (!geminiTools || geminiTools.length === 0) {
      console.warn("No tools available for Gemini");
      
      return this.processWithoutTools(userPrompt, conversationHistory);
    }

 

    
    const history = conversationHistory.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content) }],
    }));

    const chat = this.model.startChat({
      history: history,
      tools: [{ functionDeclarations: geminiTools }],
    });
    console.log("userprompt",userPrompt)
    let result = await chat.sendMessage(userPrompt.toString());
    let response = result.response;
    
    const maxIterations = 10;
    let iteration = 0;

    
    while (response.candidates?.[0]?.content?.parts?.some(part => part.functionCall) && iteration < maxIterations) {
      iteration++;
      
      const functionCall = response.candidates[0].content.parts.find(
        part => part.functionCall
      )?.functionCall;

      if (!functionCall) break;

      console.log(`Gemini calling function: ${functionCall.name}`);
      console.log(`Arguments:`, JSON.stringify(functionCall.args, null, 2));

      
      let functionResponse;
      try {
        const mcpResponse = await mcpClient.callTool(
          functionCall.name,
          functionCall.args
        );

        
        const textContent = mcpResponse.content
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join("\n");

        functionResponse = {
          name: functionCall.name,
          response: {
            success: !mcpResponse.isError,
            result: textContent,
          },
        };
      } catch (error) {
        functionResponse = {
          name: functionCall.name,
          response: {
            success: false,
            error: error.message,
          },
        };
      }

      console.log(`Function result:`, JSON.stringify(functionResponse.response, null, 2));

      
      result = await chat.sendMessage([
        {
          functionResponse: functionResponse,
        },
      ]);

      response = result.response;
    }

    
    const textContent = response.candidates?.[0]?.content?.parts
      ?.filter(part => part.text)
      ?.map(part => part.text)
      ?.join("\n") || "No response generated";

    
    const updatedHistory = [
      ...conversationHistory,
      { role: "user", content: userPrompt },
      { role: "assistant", content: textContent },
    ];

    return {
      response: textContent,
      fullResponse: response,
      conversationHistory: updatedHistory,
    };
  }

  
  async processWithoutTools(userPrompt, conversationHistory = []) {
    const history = conversationHistory.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content) }],
    }));

    const chat = this.model.startChat({ history });
    const result = await chat.sendMessage(userPrompt);
    const textContent = result.response.text();

    const updatedHistory = [
      ...conversationHistory,
      { role: "user", content: userPrompt },
      { role: "assistant", content: textContent },
    ];

    return {
      response: textContent,
      fullResponse: result.response,
      conversationHistory: updatedHistory,
    };
  }
}

export default GeminiService;